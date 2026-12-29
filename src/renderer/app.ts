import type {
  CampaignDTO,
  CampaignPlayerDTO,
  CharacterDTO,
  NotificationLogDTO,
  PlayerDTO,
  SessionDTO,
  UserDTO
} from '../shared/types';
import { QuickInfoPanel } from './components/QuickInfoPanel.js';
import { ApiClient } from './services/ApiClient.js';
import { AudioManager, AudioPlaybackState } from './services/AudioManager.js';
import { DomHelper } from './utils/DomHelper.js';
import { ApisView } from './views/ApisView.js';
import { AuthView } from './views/AuthView.js';
import { CharacterView } from './views/CharacterView.js';
import { InventoryView } from './views/InventoryView.js';
import { JournalView } from './views/JournalView.js';
import { MonsterView } from './views/MonsterView.js';
import { OverviewView } from './views/OverviewView.js';
import { PlayersView } from './views/PlayersView.js';
import { SessionView } from './views/SessionView.js';
import { LayoutPreferences, SettingsView } from './views/SettingsView.js';
import { TabletopView } from './views/TabletopView.js';
import { ToolsView } from './views/ToolsView.js';

type NavViewKey =
  | 'overview'
  | 'players'
  | 'characters'
  | 'journal'
  | 'sessions'
  | 'tabletop'
  | 'monsters'
  | 'inventory'
  | 'tools'
  | 'apis'
  | 'settings';

const VIEW_LABELS: Record<NavViewKey, string> = {
  overview: 'Visão Geral',
  players: 'Jogadores',
  characters: 'Personagens',
  journal: 'Diário',
  sessions: 'Sessões',
  tabletop: 'Mesa / VTT',
  monsters: 'Monstros/NPCs',
  inventory: 'Inventário',
  tools: 'Ferramentas',
  apis: 'APIs',
  settings: 'Configurações'
};

/**
 * Orquestrador principal da interface Desktop VTT (Renderer Process).
 */
class AppController {
  private readonly api = new ApiClient();
  private readonly audioManager = AudioManager.getInstance();
  private readonly authShell = DomHelper.byId<HTMLElement>('auth-shell');
  private readonly appShell = DomHelper.byId<HTMLElement>('app-shell');
  private readonly workspace = DomHelper.byId<HTMLElement>('vtt-workspace');
  private readonly mainArea = DomHelper.byId<HTMLElement>('vtt-main-area');
  private readonly toggleLeftBtn = DomHelper.byId<HTMLButtonElement>('toggle-left-panel-btn');
  private readonly toggleRightBtn = DomHelper.byId<HTMLButtonElement>('toggle-right-panel-btn');
  private readonly closeRightBtn = DomHelper.byId<HTMLButtonElement>('close-right-panel-btn');

  private readonly topbarCampaignName = DomHelper.byId<HTMLElement>('topbar-campaign-name');
  private readonly topbarViewTitle = DomHelper.byId<HTMLElement>('topbar-view-title');
  private readonly topbarCampaignStatus = DomHelper.byId<HTMLElement>('topbar-campaign-status');
  private readonly topbarRolePill = DomHelper.byId<HTMLElement>('topbar-role-pill');

  private readonly sidebarCampaignTitle = DomHelper.byId<HTMLElement>('sidebar-campaign-title');
  private readonly sidebarCampaignMeta = DomHelper.byId<HTMLElement>('sidebar-campaign-meta');
  private readonly campaignSelect = DomHelper.byId<HTMLSelectElement>('global-campaign-select');
  private readonly sidebarNewCampaignBtn = DomHelper.byId<HTMLButtonElement>('sidebar-new-campaign-btn');
  private readonly userNameLabel = DomHelper.byId<HTMLElement>('current-user-name');
  private readonly userRoleBadge = DomHelper.byId<HTMLElement>('current-user-role');
  private readonly logoutBtn = DomHelper.byId<HTMLButtonElement>('logout-btn');
  private readonly navContainer = DomHelper.byId<HTMLElement>('main-nav');

  private readonly audioBgmLabel = DomHelper.byId<HTMLElement>('audio-bar-bgm-label');
  private readonly audioAmbienceLabel = DomHelper.byId<HTMLElement>('audio-bar-ambience-label');
  private readonly audioPlayBtn = DomHelper.byId<HTMLButtonElement>('audio-bar-play-btn');
  private readonly audioStopBtn = DomHelper.byId<HTMLButtonElement>('audio-bar-stop-btn');
  private readonly audioMuteBtn = DomHelper.byId<HTMLButtonElement>('audio-bar-mute-btn');
  private readonly audioVolMaster = DomHelper.byId<HTMLInputElement>('audio-vol-master');
  private readonly audioVolBgm = DomHelper.byId<HTMLInputElement>('audio-vol-bgm');
  private readonly audioVolAmbience = DomHelper.byId<HTMLInputElement>('audio-vol-ambience');
  private readonly audioVolSfx = DomHelper.byId<HTMLInputElement>('audio-vol-sfx');
  private lastAudioErrorShown: string | null = null;

  private readonly authView: AuthView;
  private readonly quickInfoPanel: QuickInfoPanel;
  private readonly overviewView: OverviewView;
  private readonly playersView: PlayersView;
  private readonly characterView: CharacterView;
  private readonly journalView: JournalView;
  private readonly sessionView: SessionView;
  private readonly tabletopView: TabletopView;
  private readonly monsterView: MonsterView;
  private readonly inventoryView: InventoryView;
  private readonly toolsView: ToolsView;
  private readonly apisView: ApisView;
  private readonly settingsView: SettingsView;

  private currentUser: UserDTO | null = null;
  private campaigns: CampaignDTO[] = [];
  private players: PlayerDTO[] = [];
  private activeCampaignId: number | null = null;

  private linkedPlayers: CampaignPlayerDTO[] = [];
  private campaignCharacters: CharacterDTO[] = [];
  private campaignSessions: SessionDTO[] = [];
  private campaignLogs: NotificationLogDTO[] = [];

  private currentView: NavViewKey = 'overview';
  private layoutPrefs: LayoutPreferences = {
    defaultLeftCollapsed: false,
    defaultRightCollapsed: false
  };
  private leftCollapsed = false;
  private rightCollapsed = false;

  constructor() {
    this.authView = new AuthView(this.api, (user) => {
      void this.enterAuthenticatedState(user);
    });

    const navigate = (viewKey: string): void => {
      if (this.isValidNavView(viewKey)) {
        void this.switchView(viewKey);
      }
    };

    const openCharacterInventory = (characterId: number): void => {
      this.inventoryView.setSelectedCharacterId(characterId);
      void this.switchView('inventory');
    };

    const refreshAll = async (): Promise<void> => {
      await this.reloadCoreData();
      await this.renderCurrentView();
    };

    this.quickInfoPanel = new QuickInfoPanel(navigate);
    this.overviewView = new OverviewView(this.api, {
      onNavigate: navigate,
      onNewCampaign: () => this.openNewCampaignCreator(),
      onOpenCharacterInventory: openCharacterInventory
    });
    this.playersView = new PlayersView(this.api, refreshAll, navigate);
    this.characterView = new CharacterView(
      this.api,
      openCharacterInventory,
      refreshAll,
      (roll) => {
        this.quickInfoPanel.recordExternalRoll(roll);
        const latestSession = this.campaignSessions[0];
        if (latestSession) {
          void this.api
            .appendSessionRoll(latestSession.id, {
              label: roll.label || roll.formula,
              formula: roll.formula,
              total: roll.total,
              rolls: roll.rolls,
              chosenRoll: roll.chosenRoll,
              visibility: roll.visibility ?? 'public',
              rollMode: roll.rollMode,
              isCritical: roll.isNatural20,
              isFumble: roll.isNatural1,
              timestamp: new Date().toISOString()
            })
            .catch(() => {
              // Ignora silenciosamente se sessão/banco estiver indisponível offline
            });
        }
      }
    );
    this.journalView = new JournalView(navigate);
    this.sessionView = new SessionView(this.api, refreshAll);
    this.tabletopView = new TabletopView(this.api);
    this.monsterView = new MonsterView(this.api);
    this.inventoryView = new InventoryView(this.api, refreshAll);
    this.toolsView = new ToolsView(this.api);
    this.apisView = new ApisView(this.api);
    this.settingsView = new SettingsView(this.api, {
      onSelectCampaign: async (campaignId) => {
        this.activeCampaignId = campaignId;
        this.syncCampaignSelector();
        await this.reloadActiveCampaignData();
        this.syncCampaignChrome();
        this.renderQuickInfo();
        await this.renderCurrentView();
      },
      onDataChanged: refreshAll,
      onLayoutPreferencesChanged: (prefs) => {
        this.layoutPrefs = prefs;
        this.saveLayoutPreferences(prefs);
        this.leftCollapsed = prefs.defaultLeftCollapsed;
        this.rightCollapsed = prefs.defaultRightCollapsed;
        this.applyPanelStates();
      }
    });

    this.bindGlobalEvents();
    this.bindAudioBarEvents();
  }

  public async initialize(): Promise<void> {
    try {
      const user = await this.api.getCurrentUser();
      if (user) {
        await this.enterAuthenticatedState(user);
      } else {
        this.showAuthShell();
      }
    } catch {
      this.showAuthShell();
    }
  }

  private isValidNavView(value: string): value is NavViewKey {
    return Object.prototype.hasOwnProperty.call(VIEW_LABELS, value);
  }

  private bindGlobalEvents(): void {
    this.logoutBtn.addEventListener('click', () => void this.handleLogout());

    this.toggleLeftBtn.addEventListener('click', () => {
      this.leftCollapsed = !this.leftCollapsed;
      this.updateSavedPanelState();
      this.applyPanelStates();
    });

    this.toggleRightBtn.addEventListener('click', () => {
      this.rightCollapsed = !this.rightCollapsed;
      this.updateSavedPanelState();
      this.applyPanelStates();
    });

    this.closeRightBtn.addEventListener('click', () => {
      this.rightCollapsed = true;
      this.updateSavedPanelState();
      this.applyPanelStates();
    });

    this.campaignSelect.addEventListener('change', () => {
      const value = Number(this.campaignSelect.value);
      this.activeCampaignId = Number.isInteger(value) && value > 0 ? value : null;
      void (async () => {
        await this.reloadActiveCampaignData();
        this.syncCampaignChrome();
        this.renderQuickInfo();
        await this.renderCurrentView();
      })();
    });

    this.sidebarNewCampaignBtn.addEventListener('click', () => this.openNewCampaignCreator());

    const navButtons = this.navContainer.querySelectorAll<HTMLButtonElement>('button[data-view]');
    navButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.view;
        if (target && this.isValidNavView(target)) {
          if (window.innerWidth <= 991) {
            this.leftCollapsed = true;
            this.applyPanelStates();
          }
          void this.switchView(target);
        }
      });
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth <= 991 && !this.leftCollapsed && !this.rightCollapsed) {
        this.rightCollapsed = true;
        this.applyPanelStates();
      }
    });
  }

  private bindAudioBarEvents(): void {
    this.audioPlayBtn.addEventListener('click', () => {
      const state = this.audioManager.getState();
      if (state.bgm.trackId !== null) {
        this.audioManager.togglePlayPause('bgm');
      } else if (state.ambience.trackId !== null) {
        this.audioManager.togglePlayPause('ambience');
      }
    });

    this.audioStopBtn.addEventListener('click', () => {
      this.audioManager.stopAll();
    });

    this.audioMuteBtn.addEventListener('click', () => {
      this.audioManager.toggleMute();
    });

    this.audioVolMaster.addEventListener('input', () => {
      this.audioManager.setMasterVolume(Number(this.audioVolMaster.value) / 100);
    });
    this.audioVolBgm.addEventListener('input', () => {
      this.audioManager.setChannelVolume('bgm', Number(this.audioVolBgm.value) / 100);
    });
    this.audioVolAmbience.addEventListener('input', () => {
      this.audioManager.setChannelVolume('ambience', Number(this.audioVolAmbience.value) / 100);
    });
    this.audioVolSfx.addEventListener('input', () => {
      this.audioManager.setChannelVolume('sfx', Number(this.audioVolSfx.value) / 100);
    });

    this.audioManager.onStateChange((state) => {
      this.renderAudioBarState(state);
    });
  }

  private renderAudioBarState(state: AudioPlaybackState): void {
    const bgmStatus =
      state.bgm.trackId !== null
        ? `BGM: ${state.bgm.title}${state.bgm.paused ? ' (Pausado)' : ''}`
        : 'BGM: Silêncio';
    this.audioBgmLabel.textContent = bgmStatus;

    const ambParts: string[] = [];
    if (state.ambience.trackId !== null) {
      ambParts.push(`Ambiente: ${state.ambience.title}${state.ambience.paused ? ' (Pausado)' : ''}`);
    } else {
      ambParts.push('Ambiente: Inativo');
    }
    if (state.activeSfxCount > 0) {
      ambParts.push(`${state.activeSfxCount} SFX ativo(s)`);
    }
    this.audioAmbienceLabel.textContent = ambParts.join(' • ');

    const hasLoopTrack = state.bgm.trackId !== null || state.ambience.trackId !== null;
    const isPlayingLoop = state.bgm.playing || state.ambience.playing;
    this.audioPlayBtn.disabled = !hasLoopTrack;
    DomHelper.clear(this.audioPlayBtn);
    this.audioPlayBtn.appendChild(
      DomHelper.icon(isPlayingLoop ? 'bi-pause-fill' : 'bi-play-fill')
    );

    this.audioStopBtn.disabled = !hasLoopTrack && state.activeSfxCount === 0;

    DomHelper.clear(this.audioMuteBtn);
    this.audioMuteBtn.appendChild(
      DomHelper.icon(state.muted ? 'bi-volume-mute-fill' : 'bi-volume-up-fill')
    );
    this.audioMuteBtn.classList.toggle('btn-vtt-danger-outline', state.muted);
    this.audioMuteBtn.classList.toggle('btn-vtt-outline', !state.muted);

    this.audioVolMaster.value = String(Math.round(state.masterVolume * 100));
    this.audioVolBgm.value = String(Math.round(state.volumes.bgm * 100));
    this.audioVolAmbience.value = String(Math.round(state.volumes.ambience * 100));
    this.audioVolSfx.value = String(Math.round(state.volumes.sfx * 100));

    if (state.lastError && state.lastError !== this.lastAudioErrorShown) {
      this.lastAudioErrorShown = state.lastError;
      DomHelper.showToast(state.lastError, 'danger');
    } else if (!state.lastError) {
      this.lastAudioErrorShown = null;
    }
  }

  private openNewCampaignCreator(): void {
    if (this.currentUser?.role !== 'DM') {
      return;
    }
    if (window.innerWidth <= 991) {
      this.leftCollapsed = true;
      this.applyPanelStates();
    }
    this.settingsView.openNewCampaignForm();
    void this.switchView('settings');
  }

  private showAuthShell(): void {
    this.tabletopView.setActive(false);
    this.mainArea.classList.remove('is-tabletop-mode');
    this.currentUser = null;
    this.campaigns = [];
    this.players = [];
    this.activeCampaignId = null;
    this.linkedPlayers = [];
    this.campaignCharacters = [];
    this.campaignSessions = [];
    this.campaignLogs = [];
    this.sidebarNewCampaignBtn.classList.add('d-none');
    this.appShell.classList.add('d-none');
    this.authShell.classList.remove('d-none');
    this.authView.switchMode('login');
  }

  private async enterAuthenticatedState(user: UserDTO): Promise<void> {
    this.currentUser = user;
    this.sidebarNewCampaignBtn.classList.toggle('d-none', user.role !== 'DM');
    this.userNameLabel.textContent = user.username;
    this.userRoleBadge.textContent = user.role;
    this.userRoleBadge.className = `vtt-badge ${
      user.role === 'DM' ? 'vtt-badge-gold' : 'vtt-badge-info'
    }`;

    this.topbarRolePill.textContent = user.role === 'DM' ? 'Mestre (DM)' : 'Jogador (PLAYER)';
    this.topbarRolePill.className = `vtt-badge d-none d-md-inline-flex ${
      user.role === 'DM' ? 'vtt-badge-gold' : 'vtt-badge-info'
    }`;

    this.layoutPrefs = this.loadLayoutPreferences(user.id);
    if (window.innerWidth <= 991) {
      this.leftCollapsed = true;
      this.rightCollapsed = true;
    } else {
      this.leftCollapsed = this.layoutPrefs.defaultLeftCollapsed;
      this.rightCollapsed = this.layoutPrefs.defaultRightCollapsed;
    }
    this.applyPanelStates();

    this.authShell.classList.add('d-none');
    this.appShell.classList.remove('d-none');

    await this.reloadCoreData();
    await this.switchView('overview');
  }

  private loadLayoutPreferences(userId: number): LayoutPreferences {
    const key = `vtt_layout_prefs_u${userId}`;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) {
        return { defaultLeftCollapsed: false, defaultRightCollapsed: false };
      }
      const parsed = JSON.parse(raw) as Partial<LayoutPreferences>;
      return {
        defaultLeftCollapsed: Boolean(parsed.defaultLeftCollapsed),
        defaultRightCollapsed: Boolean(parsed.defaultRightCollapsed)
      };
    } catch {
      return { defaultLeftCollapsed: false, defaultRightCollapsed: false };
    }
  }

  private saveLayoutPreferences(prefs: LayoutPreferences): void {
    if (!this.currentUser) {
      return;
    }
    try {
      window.localStorage.setItem(`vtt_layout_prefs_u${this.currentUser.id}`, JSON.stringify(prefs));
    } catch {
      // Ignora erro de armazenamento local
    }
  }

  private updateSavedPanelState(): void {
    if (window.innerWidth > 991) {
      this.layoutPrefs = {
        defaultLeftCollapsed: this.leftCollapsed,
        defaultRightCollapsed: this.rightCollapsed
      };
      this.saveLayoutPreferences(this.layoutPrefs);
      if (this.currentView === 'settings') {
        void this.renderCurrentView();
      }
    }
  }

  private applyPanelStates(): void {
    this.workspace.classList.toggle('left-collapsed', this.leftCollapsed);
    this.workspace.classList.toggle('right-collapsed', this.rightCollapsed);
    this.toggleLeftBtn.setAttribute('aria-expanded', String(!this.leftCollapsed));
    this.toggleRightBtn.setAttribute('aria-expanded', String(!this.rightCollapsed));
  }

  private async reloadCoreData(): Promise<void> {
    if (!this.currentUser) {
      return;
    }

    const [campaigns, players] = await Promise.all([
      this.api.listCampaigns(),
      this.api.listPlayers()
    ]);

    this.campaigns = campaigns;
    this.players = players;

    if (
      this.activeCampaignId === null ||
      !this.campaigns.some((c) => c.id === this.activeCampaignId)
    ) {
      this.activeCampaignId = this.campaigns[0]?.id ?? null;
    }

    this.syncCampaignSelector();
    await this.reloadActiveCampaignData();
    this.syncCampaignChrome();
    this.renderQuickInfo();
  }

  private async reloadActiveCampaignData(): Promise<void> {
    if (!this.activeCampaignId) {
      this.linkedPlayers = [];
      this.campaignCharacters = [];
      this.campaignSessions = [];
      this.campaignLogs = [];
      return;
    }

    const campId = this.activeCampaignId;
    const [linkedPlayers, characters, sessions, logs] = await Promise.all([
      this.api.listCampaignPlayers(campId).catch(() => [] as CampaignPlayerDTO[]),
      this.api.listCharactersByCampaign(campId).catch(() => [] as CharacterDTO[]),
      this.api.listSessionsByCampaign(campId).catch(() => [] as SessionDTO[]),
      this.api.listWhatsAppLogs(campId).catch(() => [] as NotificationLogDTO[])
    ]);

    this.linkedPlayers = linkedPlayers;
    this.campaignCharacters = characters;
    this.campaignSessions = sessions;
    this.campaignLogs = logs;
  }

  private syncCampaignSelector(): void {
    DomHelper.clear(this.campaignSelect);
    if (this.campaigns.length === 0) {
      this.campaignSelect.appendChild(
        DomHelper.createElement('option', {
          text: 'Sem campanhas disponíveis',
          attrs: { value: '' }
        })
      );
      this.campaignSelect.disabled = true;
      return;
    }

    this.campaignSelect.disabled = false;
    for (const camp of this.campaigns) {
      const opt = DomHelper.createElement('option', {
        text: `${camp.name} (${camp.status})`,
        attrs: { value: String(camp.id) }
      });
      if (camp.id === this.activeCampaignId) {
        opt.selected = true;
      }
      this.campaignSelect.appendChild(opt);
    }
  }

  private syncCampaignChrome(): void {
    const active = this.campaigns.find((c) => c.id === this.activeCampaignId) ?? null;

    if (!active) {
      this.topbarCampaignName.textContent = 'Nenhuma campanha ativa';
      this.topbarCampaignStatus.textContent = 'SEM MESA';
      this.topbarCampaignStatus.className = 'vtt-badge vtt-badge-neutral d-none d-sm-inline-flex';
      this.sidebarCampaignTitle.textContent = 'Selecione uma Mesa';
      this.sidebarCampaignMeta.textContent = 'Sem campanha selecionada';
    } else {
      this.topbarCampaignName.textContent = active.name;
      this.topbarCampaignStatus.textContent = active.status;
      this.topbarCampaignStatus.className = `${DomHelper.getStatusBadgeClass(
        active.status
      )} d-none d-sm-inline-flex`;
      this.sidebarCampaignTitle.textContent = active.name;
      this.sidebarCampaignMeta.textContent = `${active.systemVersion} • ${this.linkedPlayers.length} jogador(es)`;
    }

    this.topbarViewTitle.textContent = VIEW_LABELS[this.currentView];
  }

  private renderQuickInfo(): void {
    if (!this.currentUser) {
      return;
    }
    const activeCampaign =
      this.campaigns.find((c) => c.id === this.activeCampaignId) ?? null;

    this.quickInfoPanel.render({
      currentUser: this.currentUser,
      activeCampaign,
      linkedPlayers: this.linkedPlayers,
      characters: this.campaignCharacters,
      sessions: this.campaignSessions,
      logs: this.campaignLogs
    });
  }

  private async switchView(view: NavViewKey): Promise<void> {
    this.currentView = view;

    const navButtons = this.navContainer.querySelectorAll<HTMLButtonElement>('button[data-view]');
    navButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    const viewIds: Record<NavViewKey, string> = {
      overview: 'view-overview',
      players: 'view-players',
      characters: 'view-characters',
      journal: 'view-journal',
      sessions: 'view-sessions',
      tabletop: 'view-tabletop',
      monsters: 'view-monsters',
      inventory: 'view-inventory',
      tools: 'view-tools',
      apis: 'view-apis',
      settings: 'view-settings'
    };

    if (view !== 'tabletop') {
      this.tabletopView.setActive(false);
    }
    this.mainArea.classList.toggle('is-tabletop-mode', view === 'tabletop');

    for (const [key, id] of Object.entries(viewIds)) {
      DomHelper.byId<HTMLElement>(id).classList.toggle('d-none', key !== view);
    }

    this.syncCampaignChrome();
    await this.renderCurrentView();
  }

  private async renderCurrentView(): Promise<void> {
    if (!this.currentUser) {
      return;
    }

    const activeCampaign =
      this.campaigns.find((c) => c.id === this.activeCampaignId) ?? null;
    const activeCampaignName = activeCampaign?.name ?? '';

    switch (this.currentView) {
      case 'overview':
        await this.overviewView.render({
          currentUser: this.currentUser,
          campaigns: this.campaigns,
          activeCampaign,
          linkedPlayers: this.linkedPlayers,
          characters: this.campaignCharacters,
          sessions: this.campaignSessions,
          logs: this.campaignLogs
        });
        break;

      case 'players':
        await this.playersView.render({
          currentUser: this.currentUser,
          activeCampaign,
          players: this.players,
          linkedPlayers: this.linkedPlayers,
          characters: this.campaignCharacters
        });
        break;

      case 'characters':
        await this.characterView.render({
          currentUser: this.currentUser,
          activeCampaignId: this.activeCampaignId,
          activeCampaignName,
          activeCampaignSystemLabel: activeCampaign?.systemVersion ?? 'D&D 5e',
          players: this.players
        });
        break;

      case 'journal':
        this.journalView.render({
          currentUser: this.currentUser,
          activeCampaign,
          sessions: this.campaignSessions,
          characters: this.campaignCharacters
        });
        break;

      case 'sessions':
        await this.sessionView.render({
          currentUser: this.currentUser,
          activeCampaignId: this.activeCampaignId,
          activeCampaignName,
          activeCampaignNextSession: activeCampaign?.nextSessionAt ?? null
        });
        break;

      case 'tabletop':
        await this.tabletopView.render({
          currentUser: this.currentUser,
          activeCampaignId: this.activeCampaignId,
          activeCampaignName,
          characters: this.campaignCharacters,
          players: this.players
        });
        break;

      case 'monsters':
        await this.monsterView.render({
          currentUser: this.currentUser,
          activeCampaignId: this.activeCampaignId,
          activeCampaignName
        });
        break;

      case 'inventory':
        await this.inventoryView.render({
          currentUser: this.currentUser,
          activeCampaignId: this.activeCampaignId,
          activeCampaignName,
          characters: this.campaignCharacters,
          players: this.players
        });
        break;

      case 'tools':
        await this.toolsView.render(this.currentUser);
        break;

      case 'apis':
        await this.apisView.render({
          currentUser: this.currentUser,
          activeCampaign,
          logs: this.campaignLogs
        });
        break;

      case 'settings':
        await this.settingsView.render({
          currentUser: this.currentUser,
          campaigns: this.campaigns,
          activeCampaignId: this.activeCampaignId,
          layoutPreferences: this.layoutPrefs
        });
        break;
    }
  }

  private async handleLogout(): Promise<void> {
    this.audioManager.stopAll();
    try {
      await this.api.logout();
      DomHelper.showToast('Sessão encerrada.', 'info');
    } finally {
      this.showAuthShell();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const controller = new AppController();
  void controller.initialize();
});
