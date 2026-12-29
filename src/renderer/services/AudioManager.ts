import type { Howl as HowlInstance, HowlerGlobal } from 'howler';
import type { AudioChannel } from '../../shared/types';

export interface ChannelTrackState {
  trackId: number | string | null;
  title: string;
  sourceUrl: string;
  playing: boolean;
  paused: boolean;
}

export interface AudioPlaybackState {
  masterVolume: number;
  muted: boolean;
  volumes: Record<AudioChannel, number>;
  bgm: ChannelTrackState;
  ambience: ChannelTrackState;
  activeSfxCount: number;
  lastError: string | null;
}

export type AudioStateListener = (state: AudioPlaybackState) => void;

interface ActiveChannelSlot {
  trackId: number | string;
  title: string;
  sourceUrl: string;
  baseVolume: number;
  howl: HowlInstance;
  fadeTimerId: number | null;
  loading: boolean;
}

interface ActiveSfxSlot {
  howl: HowlInstance;
  baseVolume: number;
}

const DEFAULT_CHANNEL_VOLUMES: Record<AudioChannel, number> = {
  bgm: 0.7,
  ambience: 0.5,
  sfx: 0.8
};

/**
 * Gerenciador Singleton de áudio multi-canal no Renderer utilizando Howler.js.
 * Suporta reprodução simultânea e independente de BGM (crossfade + loop),
 * Ambiente (camada contínua em loop) e SFX (disparo pontual com unload automático).
 */
export class AudioManager {
  private static instance: AudioManager | null = null;

  private masterVolume = 1;
  private muted = false;
  private readonly channelVolumes: Record<AudioChannel, number> = { ...DEFAULT_CHANNEL_VOLUMES };

  private bgmSlot: ActiveChannelSlot | null = null;
  private ambienceSlot: ActiveChannelSlot | null = null;
  private readonly activeSfx = new Set<ActiveSfxSlot>();
  private readonly retiringSlots = new Set<ActiveChannelSlot>();
  private readonly listeners = new Set<AudioStateListener>();
  private lastError: string | null = null;

  private constructor() {
    this.applyGlobalHowlerSettings();
  }

  public static getInstance(): AudioManager {
    if (!AudioManager.instance) {
      AudioManager.instance = new AudioManager();
    }
    return AudioManager.instance;
  }

  public onStateChange(listener: AudioStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): AudioPlaybackState {
    return {
      masterVolume: this.masterVolume,
      muted: this.muted,
      volumes: { ...this.channelVolumes },
      bgm: this.buildChannelState(this.bgmSlot),
      ambience: this.buildChannelState(this.ambienceSlot),
      activeSfxCount: this.activeSfx.size,
      lastError: this.lastError
    };
  }

  /**
   * Normaliza caminhos locais do Windows/POSIX para URLs `file:///` válidas,
   * preservando URLs `http://` e `https://` intactas.
   */
  public normalizeSourceUrl(rawSource: string): string {
    const trimmed = rawSource.trim();
    if (!trimmed) {
      throw new Error('Fonte de áudio vazia.');
    }

    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }

    if (/^file:\/\//i.test(trimmed)) {
      return trimmed;
    }

    const forwardSlashed = trimmed.replace(/\\/g, '/');

    let fileUrl: string;
    if (forwardSlashed.startsWith('//')) {
      fileUrl = `file:${forwardSlashed}`;
    } else if (/^[a-zA-Z]:\//.test(forwardSlashed)) {
      fileUrl = `file:///${forwardSlashed}`;
    } else if (forwardSlashed.startsWith('/')) {
      fileUrl = `file://${forwardSlashed}`;
    } else {
      fileUrl = `file:///${forwardSlashed}`;
    }

    return encodeURI(fileUrl).replace(/#/g, '%23').replace(/\?/g, '%3F');
  }

  public playBgm(
    id: number | string,
    src: string,
    volume?: number,
    fadeMs = 1500,
    title = 'Trilha BGM'
  ): void {
    this.playLoopingChannel('bgm', id, src, volume, fadeMs, title);
  }

  public playAmbience(
    id: number | string,
    src: string,
    volume?: number,
    fadeMs = 800,
    title = 'Ambiente'
  ): void {
    this.playLoopingChannel('ambience', id, src, volume, fadeMs, title);
  }

  public playSfx(src: string, volume?: number): void {
    const normalizedSrc = this.normalizeSourceUrl(src);
    const HowlCtor = this.getHowlConstructor();
    const baseVolume = this.clampVolume(volume ?? 1);
    const effectiveVolume = this.clampVolume(baseVolume * this.channelVolumes.sfx);

    this.lastError = null;

    let slotRef: ActiveSfxSlot | null = null;
    const cleanup = (): void => {
      if (slotRef) {
        this.activeSfx.delete(slotRef);
        slotRef = null;
      }
      try {
        howl.unload();
      } catch {
        // Ignora erro caso já tenha sido descarregado
      }
      this.notifyStateChange();
    };

    const howl = new HowlCtor({
      src: [normalizedSrc],
      html5: true,
      loop: false,
      volume: effectiveVolume,
      onend: cleanup,
      onstop: cleanup,
      onloaderror: (_soundId, err) => {
        this.lastError = this.formatLoadError('SFX', err);
        cleanup();
      },
      onplayerror: (_soundId, err) => {
        this.lastError = this.formatLoadError('SFX', err);
        cleanup();
      }
    });

    slotRef = { howl, baseVolume };
    this.activeSfx.add(slotRef);
    howl.play();
    this.notifyStateChange();
  }

  public pauseChannel(channel: 'bgm' | 'ambience'): void {
    const slot = channel === 'bgm' ? this.bgmSlot : this.ambienceSlot;
    if (!slot || !slot.howl.playing()) {
      return;
    }
    slot.howl.pause();
    this.notifyStateChange();
  }

  public resumeChannel(channel: 'bgm' | 'ambience'): void {
    const slot = channel === 'bgm' ? this.bgmSlot : this.ambienceSlot;
    if (!slot || slot.howl.playing()) {
      return;
    }
    slot.howl.play();
    this.notifyStateChange();
  }

  public togglePlayPause(channel: 'bgm' | 'ambience' = 'bgm'): boolean {
    const slot = channel === 'bgm' ? this.bgmSlot : this.ambienceSlot;
    if (!slot) {
      return false;
    }
    if (slot.howl.playing()) {
      slot.howl.pause();
      this.notifyStateChange();
      return false;
    }
    slot.howl.play();
    this.notifyStateChange();
    return true;
  }

  public setChannelVolume(channel: AudioChannel, volume: number): void {
    const clamped = this.clampVolume(volume);
    this.channelVolumes[channel] = clamped;

    if (channel === 'bgm' && this.bgmSlot) {
      this.clearSlotFadeTimer(this.bgmSlot);
      this.bgmSlot.howl.volume(this.clampVolume(this.bgmSlot.baseVolume * clamped));
    } else if (channel === 'ambience' && this.ambienceSlot) {
      this.clearSlotFadeTimer(this.ambienceSlot);
      this.ambienceSlot.howl.volume(this.clampVolume(this.ambienceSlot.baseVolume * clamped));
    } else if (channel === 'sfx') {
      for (const sfx of this.activeSfx) {
        sfx.howl.volume(this.clampVolume(sfx.baseVolume * clamped));
      }
    }

    this.notifyStateChange();
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = this.clampVolume(volume);
    this.applyGlobalHowlerSettings();
    this.notifyStateChange();
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.applyGlobalHowlerSettings();
    this.notifyStateChange();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public stopChannel(channel: AudioChannel): void {
    if (channel === 'bgm') {
      this.disposeSlot(this.bgmSlot);
      this.bgmSlot = null;
    } else if (channel === 'ambience') {
      this.disposeSlot(this.ambienceSlot);
      this.ambienceSlot = null;
    } else {
      for (const sfx of Array.from(this.activeSfx)) {
        this.activeSfx.delete(sfx);
        try {
          sfx.howl.stop();
          sfx.howl.unload();
        } catch {
          // Ignora erro de limpeza
        }
      }
    }

    this.notifyStateChange();
  }

  public stopAll(): void {
    this.disposeSlot(this.bgmSlot);
    this.bgmSlot = null;

    this.disposeSlot(this.ambienceSlot);
    this.ambienceSlot = null;

    for (const retiring of Array.from(this.retiringSlots)) {
      this.retiringSlots.delete(retiring);
      this.disposeSlot(retiring);
    }

    for (const sfx of Array.from(this.activeSfx)) {
      this.activeSfx.delete(sfx);
      try {
        sfx.howl.stop();
        sfx.howl.unload();
      } catch {
        // Ignora erro de limpeza
      }
    }

    this.notifyStateChange();
  }

  private playLoopingChannel(
    channel: 'bgm' | 'ambience',
    id: number | string,
    src: string,
    volume: number | undefined,
    fadeMs: number,
    title: string
  ): void {
    const normalizedSrc = this.normalizeSourceUrl(src);
    const HowlCtor = this.getHowlConstructor();
    const baseVolume = this.clampVolume(volume ?? 1);
    const targetVolume = this.clampVolume(baseVolume * this.channelVolumes[channel]);
    const safeFadeMs = Math.max(0, Math.round(fadeMs));

    this.lastError = null;

    const currentSlot = channel === 'bgm' ? this.bgmSlot : this.ambienceSlot;
    if (currentSlot) {
      this.retireSlotWithFade(currentSlot, safeFadeMs);
      if (channel === 'bgm') {
        this.bgmSlot = null;
      } else {
        this.ambienceSlot = null;
      }
    }

    const newSlot: ActiveChannelSlot = {
      trackId: id,
      title,
      sourceUrl: normalizedSrc,
      baseVolume,
      howl: null as unknown as HowlInstance,
      fadeTimerId: null,
      loading: true
    };

    const howl = new HowlCtor({
      src: [normalizedSrc],
      html5: true,
      loop: true,
      volume: safeFadeMs > 0 ? 0 : targetVolume,
      onplay: () => {
        newSlot.loading = false;
        if (safeFadeMs > 0) {
          const latestTarget = this.clampVolume(newSlot.baseVolume * this.channelVolumes[channel]);
          howl.fade(0, latestTarget, safeFadeMs);
        }
        this.notifyStateChange();
      },
      onpause: () => {
        newSlot.loading = false;
        this.notifyStateChange();
      },
      onstop: () => {
        newSlot.loading = false;
        this.notifyStateChange();
      },
      onloaderror: (_soundId, err) => {
        newSlot.loading = false;
        this.lastError = this.formatLoadError(channel.toUpperCase(), err);
        this.clearIfCurrentSlot(channel, newSlot);
      },
      onplayerror: (_soundId, err) => {
        newSlot.loading = false;
        this.lastError = this.formatLoadError(channel.toUpperCase(), err);
        this.clearIfCurrentSlot(channel, newSlot);
      }
    });

    newSlot.howl = howl;
    if (channel === 'bgm') {
      this.bgmSlot = newSlot;
    } else {
      this.ambienceSlot = newSlot;
    }

    howl.play();
    this.notifyStateChange();
  }

  private clearIfCurrentSlot(channel: 'bgm' | 'ambience', slot: ActiveChannelSlot): void {
    if (channel === 'bgm' && this.bgmSlot === slot) {
      this.disposeSlot(this.bgmSlot);
      this.bgmSlot = null;
    } else if (channel === 'ambience' && this.ambienceSlot === slot) {
      this.disposeSlot(this.ambienceSlot);
      this.ambienceSlot = null;
    } else {
      this.disposeSlot(slot);
    }
    this.notifyStateChange();
  }

  private retireSlotWithFade(slot: ActiveChannelSlot, fadeMs: number): void {
    this.clearSlotFadeTimer(slot);

    if (fadeMs <= 0 || !slot.howl.playing()) {
      this.disposeSlot(slot);
      return;
    }

    const currentVolume = Number(slot.howl.volume() ?? 0);
    this.retiringSlots.add(slot);
    slot.howl.fade(currentVolume, 0, fadeMs);

    slot.fadeTimerId = window.setTimeout(() => {
      slot.fadeTimerId = null;
      if (!this.retiringSlots.has(slot)) {
        return;
      }
      this.retiringSlots.delete(slot);
      this.disposeSlot(slot);
    }, fadeMs + 60);
  }

  private disposeSlot(slot: ActiveChannelSlot | null): void {
    if (!slot) {
      return;
    }
    this.clearSlotFadeTimer(slot);
    try {
      slot.howl.stop();
      slot.howl.unload();
    } catch {
      // Ignora erro de limpeza
    }
  }

  private clearSlotFadeTimer(slot: ActiveChannelSlot): void {
    if (slot.fadeTimerId !== null) {
      window.clearTimeout(slot.fadeTimerId);
      slot.fadeTimerId = null;
    }
  }

  private buildChannelState(slot: ActiveChannelSlot | null): ChannelTrackState {
    if (!slot) {
      return {
        trackId: null,
        title: '',
        sourceUrl: '',
        playing: false,
        paused: false
      };
    }

    const playing = slot.howl.playing();
    return {
      trackId: slot.trackId,
      title: slot.title,
      sourceUrl: slot.sourceUrl,
      playing,
      paused: !playing && !slot.loading
    };
  }

  private applyGlobalHowlerSettings(): void {
    const globalHowler = this.getHowlerGlobal();
    if (!globalHowler) {
      return;
    }
    globalHowler.volume(this.masterVolume);
    globalHowler.mute(this.muted);
  }

  private getHowlConstructor(): typeof Howl {
    const ctor = (window as unknown as { Howl?: typeof Howl }).Howl ?? (typeof Howl !== 'undefined' ? Howl : undefined);
    if (!ctor) {
      throw new Error('Biblioteca Howler.js não carregada no Renderer.');
    }
    return ctor;
  }

  private getHowlerGlobal(): HowlerGlobal | undefined {
    return (
      (window as unknown as { Howler?: HowlerGlobal }).Howler ??
      (typeof Howler !== 'undefined' ? Howler : undefined)
    );
  }

  private clampVolume(value: number): number {
    if (!Number.isFinite(value)) {
      return 0.7;
    }
    return Math.max(0, Math.min(1, Number(value.toFixed(2))));
  }

  private formatLoadError(channelLabel: string, error: unknown): string {
    const detail = error !== undefined && error !== null ? String(error) : 'falha desconhecida';
    return `Erro ao reproduzir áudio (${channelLabel}): ${detail}`;
  }

  private notifyStateChange(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Evita que erro em um listener interrompa os demais
      }
    }
  }
}
