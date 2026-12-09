import type {
  CharacterDTO,
  MonsterNpcDTO,
  PlayerDTO,
  UserDTO,
  VttGridType,
  VttSceneDTO,
  VttSceneInput,
  VttTokenDTO,
  VttTokenType,
  VttToolMode
} from '../../shared/types';
import {
  VttAreaShape,
  VttAreaToolConfig,
  VttCanvasBoard,
  VttDrawToolConfig,
  VttFogToolConfig
} from '../components/VttCanvasBoard.js';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

export interface TabletopRenderContext {
  currentUser: UserDTO;
  activeCampaignId: number | null;
  activeCampaignName: string;
  characters: CharacterDTO[];
  players: PlayerDTO[];
}

interface SceneFormState {
  mode: 'create' | 'edit';
  sceneId: number | null;
  name: string;
  mapImagePath: string | null;
  mapWidth: number;
  mapHeight: number;
  gridType: VttGridType;
  gridSizePx: number;
  gridColor: string;
  gridOpacity: number;
  snapToGrid: boolean;
  cellDistanceFt: number;
  fogEnabled: boolean;
}

/**
 * View principal do Tabletop Integrado (estilo Owlbear Rodeo).
 * Integra cenas/mapas, dock flutuante de ferramentas, gaveta retrátil de tokens
 * e sincronização com Personagens e Bestiário da campanha ativa.
 */
export class TabletopView {
  private readonly root = DomHelper.byId<HTMLElement>('view-tabletop');
  private readonly api: ApiClient;

  private context: TabletopRenderContext | null = null;
  private scenes: VttSceneDTO[] = [];
  private activeScene: VttSceneDTO | null = null;
  private tokens: VttTokenDTO[] = [];
  private monsters: MonsterNpcDTO[] = [];
  private ownedPlayerIds = new Set<number>();

  private board: VttCanvasBoard | null = null;
  private activeTool: VttToolMode = 'SELECT';
  private selectedTokenId: number | null = null;
  private drawerCollapsed = false;
  private drawerTab: 'catalog' | 'custom' = 'catalog';
  private zoomPercent = 100;

  private areaConfig: VttAreaToolConfig = {
    shape: 'CIRCLE',
    sizeFt: 20,
    color: '#C5A15A'
  };
  private drawConfig: VttDrawToolConfig = {
    color: '#C5A15A',
    strokeWidth: 4
  };
  private fogConfig: VttFogToolConfig = {
    shape: 'BRUSH',
    brushRadius: 64
  };

  private customTokenName = '';
  private customTokenSize = 1;
  private customTokenColor = '#C5A15A';
  private customTokenImagePath: string | null = null;

  private sceneModal: SceneFormState | null = null;
  private subbarEl: HTMLElement | null = null;
  private drawerBodyEl: HTMLElement | null = null;
  private zoomBtnEl: HTMLButtonElement | null = null;
  private snapBtnEl: HTMLButtonElement | null = null;
  private fogBtnEl: HTMLButtonElement | null = null;
  private dockButtons = new Map<VttToolMode, HTMLButtonElement>();
  private isViewActive = false;

  private readonly handleShortcutKeyDown = (event: KeyboardEvent): void => {
    if (!this.isViewActive || !this.context || this.sceneModal) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || this.isTypingTarget(event.target)) {
      return;
    }

    const key = event.key.toLowerCase();
    const isDm = this.context.currentUser.role === 'DM';
    const shortcutMap: Record<string, VttToolMode | undefined> = {
      v: 'SELECT',
      h: 'PAN',
      r: 'RULER',
      a: 'AREA',
      d: 'DRAW',
      p: 'PING',
      f: isDm ? 'FOG_REVEAL' : undefined
    };

    const nextTool = shortcutMap[key];
    if (nextTool) {
      event.preventDefault();
      this.selectTool(nextTool);
    }
  };

  constructor(api: ApiClient) {
    this.api = api;
    window.addEventListener('keydown', this.handleShortcutKeyDown);
  }

  public setActive(active: boolean): void {
    this.isViewActive = active;
    if (!active) {
      this.disposeBoard();
    }
  }

  public disposeBoard(): void {
    if (this.board) {
      this.board.destroy();
      this.board = null;
    }
    this.dockButtons.clear();
    this.subbarEl = null;
    this.drawerBodyEl = null;
    this.zoomBtnEl = null;
    this.snapBtnEl = null;
    this.fogBtnEl = null;
  }

  public async render(context: TabletopRenderContext): Promise<void> {
    this.context = context;
    this.isViewActive = true;
    this.updateOwnedPlayerIds(context);

    if (!context.activeCampaignId) {
      this.disposeBoard();
      this.scenes = [];
      this.activeScene = null;
      this.tokens = [];
      this.monsters = [];
      this.renderNoCampaignState();
      return;
    }

    this.disposeBoard();
    DomHelper.clear(this.root);
    this.root.appendChild(
      DomHelper.createElement('div', {
        className: 'p-4 text-center vtt-muted small',
        text: 'Carregando mesa virtual...'
      })
    );

    try {
      const [scenes, monsters] = await Promise.all([
        this.api.listVttScenes(context.activeCampaignId),
        this.api.listMonstersByCampaign(context.activeCampaignId).catch(() => [] as MonsterNpcDTO[])
      ]);

      this.scenes = scenes;
      this.monsters = monsters;
      this.activeScene = scenes.find((scene) => scene.isActive) ?? scenes[0] ?? null;
      this.tokens = this.activeScene ? await this.api.listVttTokens(this.activeScene.id) : [];

      if (
        this.selectedTokenId !== null &&
        !this.tokens.some((token) => token.id === this.selectedTokenId)
      ) {
        this.selectedTokenId = null;
      }

      if (
        context.currentUser.role !== 'DM' &&
        (this.activeTool === 'FOG_REVEAL' || this.activeTool === 'FOG_HIDE')
      ) {
        this.activeTool = 'SELECT';
      }

      this.buildShell();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Erro ao carregar dados do Tabletop VTT.';
      DomHelper.clear(this.root);
      this.root.appendChild(
        DomHelper.createElement('div', {
          className: 'alert vtt-alert-danger m-3',
          text: message
        })
      );
    }
  }

  private updateOwnedPlayerIds(context: TabletopRenderContext): void {
    this.ownedPlayerIds.clear();
    const userId = context.currentUser.id;
    const email = context.currentUser.email.trim().toLowerCase();
    for (const player of context.players) {
      if (player.userId === userId || (email !== '' && player.email.trim().toLowerCase() === email)) {
        this.ownedPlayerIds.add(player.id);
      }
    }
  }

  private renderNoCampaignState(): void {
    DomHelper.clear(this.root);
    const wrapper = DomHelper.createElement('div', {
      className: 'p-4'
    });
    const card = DomHelper.createElement('div', {
      className: 'vtt-card p-4 text-center'
    });
    card.append(
      DomHelper.icon('bi-map fs-2 text-gold mb-2'),
      DomHelper.createElement('h5', { className: 'mb-1', text: 'Mesa / VTT Integrada' }),
      DomHelper.createElement('p', {
        className: 'vtt-muted small mb-0',
        text: 'Selecione ou crie uma campanha na barra lateral para abrir o tabuleiro tático.'
      })
    );
    wrapper.appendChild(card);
    this.root.appendChild(wrapper);
  }

  private buildShell(): void {
    if (!this.context) {
      return;
    }

    this.disposeBoard();
    DomHelper.clear(this.root);

    const shell = DomHelper.createElement('div', { className: 'vtt-tabletop-shell' });
    shell.appendChild(this.buildTopBar());

    const stageWrap = DomHelper.createElement('div', { className: 'vtt-tabletop-stage-wrap' });
    const canvasHost = DomHelper.createElement('div', { className: 'vtt-tabletop-canvas' });

    if (this.activeScene) {
      this.board = new VttCanvasBoard({
        container: canvasHost,
        userRole: this.context.currentUser.role,
        callbacks: {
          onTokenSelected: (tokenId) => {
            this.selectedTokenId = tokenId;
            this.refreshDrawerBody();
          },
          onTokenMoved: (tokenId, x, y) => {
            void this.persistTokenMove(tokenId, x, y);
          },
          onTokenTransformed: (tokenId, x, y, rotation, sizeCells) => {
            void this.persistTokenTransform(tokenId, x, y, rotation, sizeCells);
          },
          onDrawingsChanged: (drawingsJson) => {
            void this.persistScenePatch({ drawingsJson });
          },
          onFogChanged: (fogDataJson) => {
            void this.persistScenePatch({ fogDataJson });
          },
          onZoomChanged: (percent) => {
            this.zoomPercent = percent;
            if (this.zoomBtnEl) {
              this.zoomBtnEl.textContent = `${percent}%`;
            }
          },
          canEditToken: (token) => this.canManipulateToken(token)
        }
      });

      this.board.setAreaConfig(this.areaConfig);
      this.board.setDrawConfig(this.drawConfig);
      this.board.setFogBrushConfig(this.fogConfig);
      this.board.setScene(this.activeScene, this.tokens);
      this.board.setToolMode(this.activeTool);
      if (this.selectedTokenId !== null) {
        this.board.selectToken(this.selectedTokenId);
      }

      canvasHost.appendChild(this.buildFloatingDock());
      const subbar = DomHelper.createElement('div', { className: 'vtt-tabletop-subbar d-none' });
      this.subbarEl = subbar;
      canvasHost.appendChild(subbar);
      this.refreshToolSubbar();
    } else {
      canvasHost.appendChild(this.buildEmptySceneOverlay());
    }

    stageWrap.appendChild(canvasHost);
    stageWrap.appendChild(this.buildTokensDrawer());
    shell.appendChild(stageWrap);

    if (this.sceneModal) {
      shell.appendChild(this.buildSceneModal(this.sceneModal));
    }

    this.root.appendChild(shell);
  }

  private buildTopBar(): HTMLElement {
    const isDm = this.context?.currentUser.role === 'DM';
    const bar = DomHelper.createElement('div', { className: 'vtt-tabletop-topbar' });

    const leftGroup = DomHelper.createElement('div', { className: 'vtt-tabletop-toolbar-group' });
    const sceneSelect = DomHelper.createElement('select', {
      className: 'form-select form-select-sm',
      attrs: { 'aria-label': 'Cena ativa do Tabletop', style: 'width: auto; min-width: 170px;' }
    });

    if (this.scenes.length === 0) {
      sceneSelect.appendChild(
        DomHelper.createElement('option', { text: 'Nenhuma cena cadastrada', attrs: { value: '' } })
      );
      sceneSelect.disabled = true;
    } else {
      for (const scene of this.scenes) {
        const option = DomHelper.createElement('option', {
          text: scene.isActive ? `${scene.name} (Ativa)` : scene.name,
          attrs: { value: String(scene.id) }
        });
        if (this.activeScene?.id === scene.id) {
          option.selected = true;
        }
        sceneSelect.appendChild(option);
      }
      sceneSelect.disabled = !isDm;
      sceneSelect.addEventListener('change', () => {
        const nextId = Number(sceneSelect.value);
        if (Number.isInteger(nextId) && nextId > 0) {
          void this.switchActiveScene(nextId);
        }
      });
    }
    leftGroup.appendChild(sceneSelect);

    if (isDm) {
      const newSceneBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button', title: 'Criar nova cena/mapa' },
        children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Nova Cena']
      });
      newSceneBtn.addEventListener('click', () => this.openCreateSceneModal());
      leftGroup.appendChild(newSceneBtn);

      if (this.activeScene) {
        const editSceneBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-outline btn-sm',
          attrs: { type: 'button', title: 'Configurar mapa e cena atual' },
          children: [DomHelper.icon('bi-sliders')]
        });
        editSceneBtn.addEventListener('click', () => this.openEditSceneModal());

        const delSceneBtn = DomHelper.createElement('button', {
          className: 'btn btn-vtt-danger-outline btn-sm',
          attrs: { type: 'button', title: 'Excluir cena atual' },
          children: [DomHelper.icon('bi-trash')]
        });
        delSceneBtn.addEventListener('click', () => void this.handleDeleteActiveScene());

        leftGroup.append(editSceneBtn, delSceneBtn);
      }
    }

    const midGroup = DomHelper.createElement('div', { className: 'vtt-tabletop-toolbar-group' });
    if (this.activeScene && isDm) {
      const scene = this.activeScene;
      const gridTypeSelect = DomHelper.createElement('select', {
        className: 'form-select form-select-sm',
        attrs: { 'aria-label': 'Tipo de grade', style: 'width: auto;' }
      });
      for (const [val, label] of [
        ['SQUARE', 'Grade: Quadrada'],
        ['HEX', 'Grade: Hexagonal'],
        ['NONE', 'Sem Grade']
      ] as const) {
        const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
        if (scene.gridType === val) {
          opt.selected = true;
        }
        gridTypeSelect.appendChild(opt);
      }
      gridTypeSelect.addEventListener('change', () => {
        void this.persistScenePatch({ gridType: gridTypeSelect.value as VttGridType });
      });

      const gridPxInput = DomHelper.createElement('input', {
        className: 'form-control form-control-sm',
        attrs: {
          type: 'number',
          min: '16',
          max: '256',
          step: '4',
          value: String(scene.gridSizePx),
          title: 'Tamanho da célula (px)',
          style: 'width: 72px;'
        }
      });
      gridPxInput.addEventListener('change', () => {
        const parsed = Math.max(16, Math.min(256, Math.round(Number(gridPxInput.value) || 64)));
        gridPxInput.value = String(parsed);
        void this.persistScenePatch({ gridSizePx: parsed });
      });

      const snapBtn = DomHelper.createElement('button', {
        className: `btn btn-sm ${scene.snapToGrid ? 'btn-vtt-gold-outline' : 'btn-vtt-outline'}`,
        attrs: { type: 'button', title: 'Alinhar tokens à grade (Snap)' },
        children: [DomHelper.icon('bi-magnet', 'me-1'), 'Snap']
      });
      snapBtn.addEventListener('click', () => {
        void this.persistScenePatch({ snapToGrid: !this.activeScene?.snapToGrid });
      });
      this.snapBtnEl = snapBtn;

      const fogBtn = DomHelper.createElement('button', {
        className: `btn btn-sm ${scene.fogEnabled ? 'btn-vtt-gold-outline' : 'btn-vtt-outline'}`,
        attrs: { type: 'button', title: 'Ativar ou desativar Névoa de Guerra' },
        children: [DomHelper.icon('bi-cloud-fog2-fill', 'me-1'), 'Névoa']
      });
      fogBtn.addEventListener('click', () => {
        void this.persistScenePatch({ fogEnabled: !this.activeScene?.fogEnabled });
      });
      this.fogBtnEl = fogBtn;

      midGroup.append(gridTypeSelect, gridPxInput, snapBtn, fogBtn);
    }

    const rightGroup = DomHelper.createElement('div', { className: 'vtt-tabletop-toolbar-group' });
    if (this.activeScene) {
      const zoomOutBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button', title: 'Reduzir zoom' },
        children: [DomHelper.icon('bi-zoom-out')]
      });
      zoomOutBtn.addEventListener('click', () => this.board?.zoomOut());

      const zoomPctBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        text: `${this.zoomPercent}%`,
        attrs: { type: 'button', title: 'Restaurar zoom 100%' }
      });
      zoomPctBtn.addEventListener('click', () => this.board?.setZoom(1));
      this.zoomBtnEl = zoomPctBtn;

      const zoomInBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button', title: 'Aumentar zoom' },
        children: [DomHelper.icon('bi-zoom-in')]
      });
      zoomInBtn.addEventListener('click', () => this.board?.zoomIn());

      const fitBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        attrs: { type: 'button', title: 'Enquadrar mapa na tela' },
        children: [DomHelper.icon('bi-fullscreen', 'me-1'), 'Enquadrar']
      });
      fitBtn.addEventListener('click', () => this.board?.resetCamera());

      rightGroup.append(zoomOutBtn, zoomPctBtn, zoomInBtn, fitBtn);
    }

    const drawerToggleBtn = DomHelper.createElement('button', {
      className: `btn btn-sm ${this.drawerCollapsed ? 'btn-vtt-outline' : 'btn-vtt-gold-outline'}`,
      attrs: { type: 'button', title: 'Mostrar ou recolher gaveta de tokens' },
      children: [DomHelper.icon('bi-people-fill', 'me-1'), 'Tokens']
    });
    drawerToggleBtn.addEventListener('click', () => {
      this.drawerCollapsed = !this.drawerCollapsed;
      this.buildShell();
    });
    rightGroup.appendChild(drawerToggleBtn);

    bar.append(leftGroup, midGroup, rightGroup);
    return bar;
  }

  private buildFloatingDock(): HTMLElement {
    const isDm = this.context?.currentUser.role === 'DM';
    const dock = DomHelper.createElement('div', {
      className: 'vtt-tabletop-dock',
      attrs: { role: 'toolbar', 'aria-label': 'Ferramentas da mesa VTT' }
    });
    this.dockButtons.clear();

    const tools: Array<{ mode: VttToolMode; icon: string; title: string; dmOnly?: boolean }> = [
      { mode: 'SELECT', icon: 'bi-cursor-fill', title: 'Selecionar / Mover Tokens (V)' },
      { mode: 'PAN', icon: 'bi-arrows-move', title: 'Mover Câmera / Pan (H)' },
      { mode: 'RULER', icon: 'bi-rulers', title: 'Régua de Distância (R)' },
      { mode: 'AREA', icon: 'bi-bullseye', title: 'Área de Magia (A)' },
      { mode: 'DRAW', icon: 'bi-brush-fill', title: 'Desenho Livre (D)' },
      {
        mode: 'FOG_REVEAL',
        icon: 'bi-cloud-fog2',
        title: 'Névoa de Guerra (F)',
        dmOnly: true
      },
      { mode: 'PING', icon: 'bi-broadcast', title: 'Ping no Mapa (P)' }
    ];

    for (const tool of tools) {
      if (tool.dmOnly && !isDm) {
        continue;
      }
      const isFogActive =
        tool.mode === 'FOG_REVEAL' &&
        (this.activeTool === 'FOG_REVEAL' || this.activeTool === 'FOG_HIDE');
      const isActive = isFogActive || this.activeTool === tool.mode;

      const btn = DomHelper.createElement('button', {
        className: `vtt-dock-btn${isActive ? ' active' : ''}`,
        attrs: { type: 'button', title: tool.title, 'aria-label': tool.title },
        children: [DomHelper.icon(tool.icon)]
      });
      btn.addEventListener('click', () => this.selectTool(tool.mode));
      this.dockButtons.set(tool.mode, btn);
      dock.appendChild(btn);
    }

    return dock;
  }

  private selectTool(mode: VttToolMode): void {
    this.activeTool = mode;
    this.board?.setToolMode(mode);

    for (const [btnMode, btn] of this.dockButtons.entries()) {
      const isFog =
        btnMode === 'FOG_REVEAL' && (mode === 'FOG_REVEAL' || mode === 'FOG_HIDE');
      btn.classList.toggle('active', isFog || btnMode === mode);
    }

    this.refreshToolSubbar();
  }

  private refreshToolSubbar(): void {
    if (!this.subbarEl) {
      return;
    }
    const subbar = this.subbarEl;
    DomHelper.clear(subbar);

    const isDm = this.context?.currentUser.role === 'DM';

    if (this.activeTool === 'AREA') {
      subbar.classList.remove('d-none');
      const shapeSelect = DomHelper.createElement('select', {
        className: 'form-select form-select-sm',
        attrs: { style: 'width: auto;' }
      });
      for (const [val, label] of [
        ['CIRCLE', 'Círculo'],
        ['CONE', 'Cone'],
        ['LINE', 'Linha'],
        ['CUBE', 'Cubo']
      ] as const) {
        const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
        if (this.areaConfig.shape === val) {
          opt.selected = true;
        }
        shapeSelect.appendChild(opt);
      }
      shapeSelect.addEventListener('change', () => {
        this.areaConfig.shape = shapeSelect.value as VttAreaShape;
        this.board?.setAreaConfig(this.areaConfig);
      });

      const ftInput = DomHelper.createElement('input', {
        className: 'form-control form-control-sm',
        attrs: {
          type: 'number',
          min: '5',
          max: '300',
          step: '5',
          value: String(this.areaConfig.sizeFt),
          title: 'Alcance padrão (ft)',
          style: 'width: 68px;'
        }
      });
      ftInput.addEventListener('change', () => {
        this.areaConfig.sizeFt = Math.max(5, Math.min(300, Math.round(Number(ftInput.value) || 20)));
        this.board?.setAreaConfig(this.areaConfig);
      });

      const colorInput = DomHelper.createElement('input', {
        className: 'form-control form-control-color form-control-sm',
        attrs: { type: 'color', value: this.areaConfig.color, title: 'Cor da área' }
      });
      colorInput.addEventListener('input', () => {
        this.areaConfig.color = colorInput.value;
        this.board?.setAreaConfig(this.areaConfig);
      });

      subbar.append(
        DomHelper.createElement('span', { className: 'xsmall vtt-muted', text: 'Área:' }),
        shapeSelect,
        ftInput,
        DomHelper.createElement('span', { className: 'xsmall vtt-muted', text: 'ft' }),
        colorInput
      );
      this.appendDrawingActionButtons(subbar, isDm);
      return;
    }

    if (this.activeTool === 'DRAW') {
      subbar.classList.remove('d-none');
      const colorInput = DomHelper.createElement('input', {
        className: 'form-control form-control-color form-control-sm',
        attrs: { type: 'color', value: this.drawConfig.color, title: 'Cor do traço' }
      });
      colorInput.addEventListener('input', () => {
        this.drawConfig.color = colorInput.value;
        this.board?.setDrawConfig(this.drawConfig);
      });

      const widthSelect = DomHelper.createElement('select', {
        className: 'form-select form-select-sm',
        attrs: { style: 'width: auto;' }
      });
      for (const width of [2, 4, 8, 14]) {
        const opt = DomHelper.createElement('option', {
          text: `${width}px`,
          attrs: { value: String(width) }
        });
        if (this.drawConfig.strokeWidth === width) {
          opt.selected = true;
        }
        widthSelect.appendChild(opt);
      }
      widthSelect.addEventListener('change', () => {
        this.drawConfig.strokeWidth = Number(widthSelect.value) || 4;
        this.board?.setDrawConfig(this.drawConfig);
      });

      subbar.append(
        DomHelper.createElement('span', { className: 'xsmall vtt-muted', text: 'Traço:' }),
        colorInput,
        widthSelect
      );
      this.appendDrawingActionButtons(subbar, isDm);
      return;
    }

    if ((this.activeTool === 'FOG_REVEAL' || this.activeTool === 'FOG_HIDE') && isDm) {
      subbar.classList.remove('d-none');
      if (!this.activeScene?.fogEnabled) {
        subbar.appendChild(
          DomHelper.createElement('span', {
            className: 'xsmall text-warning',
            text: 'Ative "Névoa" na barra superior para editar a máscara.'
          })
        );
        return;
      }

      const revealBtn = DomHelper.createElement('button', {
        className: `btn btn-sm ${this.activeTool === 'FOG_REVEAL' ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
        text: 'Revelar',
        attrs: { type: 'button' }
      });
      revealBtn.addEventListener('click', () => this.selectTool('FOG_REVEAL'));

      const hideBtn = DomHelper.createElement('button', {
        className: `btn btn-sm ${this.activeTool === 'FOG_HIDE' ? 'btn-vtt-danger' : 'btn-vtt-outline'}`,
        text: 'Ocultar',
        attrs: { type: 'button' }
      });
      hideBtn.addEventListener('click', () => this.selectTool('FOG_HIDE'));

      const shapeSelect = DomHelper.createElement('select', {
        className: 'form-select form-select-sm',
        attrs: { style: 'width: auto;' }
      });
      for (const [val, label] of [
        ['BRUSH', 'Pincel'],
        ['RECT', 'Retângulo']
      ] as const) {
        const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
        if (this.fogConfig.shape === val) {
          opt.selected = true;
        }
        shapeSelect.appendChild(opt);
      }
      shapeSelect.addEventListener('change', () => {
        this.fogConfig.shape = shapeSelect.value as 'BRUSH' | 'RECT';
        this.board?.setFogBrushConfig(this.fogConfig);
      });

      const radiusInput = DomHelper.createElement('input', {
        className: 'form-control form-control-sm',
        attrs: {
          type: 'number',
          min: '16',
          max: '256',
          step: '8',
          value: String(this.fogConfig.brushRadius),
          title: 'Raio do pincel de névoa (px)',
          style: 'width: 68px;'
        }
      });
      radiusInput.addEventListener('change', () => {
        this.fogConfig.brushRadius = Math.max(
          16,
          Math.min(256, Math.round(Number(radiusInput.value) || 64))
        );
        this.board?.setFogBrushConfig(this.fogConfig);
      });

      const revealAllBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-outline btn-sm',
        text: 'Revelar Tudo',
        attrs: { type: 'button' }
      });
      revealAllBtn.addEventListener('click', () => this.board?.revealAllFog());

      const resetFogBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm',
        text: 'Cobrir Tudo',
        attrs: { type: 'button' }
      });
      resetFogBtn.addEventListener('click', () => this.board?.resetFog());

      subbar.append(revealBtn, hideBtn, shapeSelect, radiusInput, revealAllBtn, resetFogBtn);
      return;
    }

    subbar.classList.add('d-none');
  }

  private appendDrawingActionButtons(subbar: HTMLElement, isDm: boolean): void {
    if (!isDm) {
      return;
    }
    const undoBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button', title: 'Desfazer último traço/área' },
      children: [DomHelper.icon('bi-arrow-counterclockwise')]
    });
    undoBtn.addEventListener('click', () => this.board?.undoLastDrawing());

    const clearBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-danger-outline btn-sm',
      attrs: { type: 'button', title: 'Limpar desenhos da cena' },
      children: [DomHelper.icon('bi-eraser-fill')]
    });
    clearBtn.addEventListener('click', () => this.board?.clearDrawings());

    subbar.append(undoBtn, clearBtn);
  }

  private buildEmptySceneOverlay(): HTMLElement {
    const isDm = this.context?.currentUser.role === 'DM';
    const overlay = DomHelper.createElement('div', { className: 'vtt-tabletop-empty' });
    const card = DomHelper.createElement('div', {
      className: 'vtt-card p-4 text-center',
      attrs: { style: 'max-width: 440px;' }
    });

    card.append(
      DomHelper.icon('bi-map fs-1 text-gold mb-2'),
      DomHelper.createElement('h5', { className: 'mb-2', text: 'Nenhuma cena ativa nesta campanha' }),
      DomHelper.createElement('p', {
        className: 'vtt-muted small mb-3',
        text: isDm
          ? 'Crie sua primeira cena importando um mapa local (PNG, JPG, WEBP) ou iniciando um tabuleiro em grade.'
          : 'Aguarde o Mestre da Mesa (DM) criar e ativar uma cena para a sessão.'
      })
    );

    if (isDm) {
      const btn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold btn-sm',
        attrs: { type: 'button' },
        children: [DomHelper.icon('bi-plus-lg', 'me-1'), 'Criar Primeira Cena']
      });
      btn.addEventListener('click', () => this.openCreateSceneModal());
      card.appendChild(btn);
    }

    overlay.appendChild(card);
    return overlay;
  }

  private buildTokensDrawer(): HTMLElement {
    const drawer = DomHelper.createElement('aside', {
      className: `vtt-tabletop-drawer${this.drawerCollapsed ? ' is-collapsed' : ''}`,
      attrs: { 'aria-label': 'Gaveta de tokens e inspetor' }
    });

    const header = DomHelper.createElement('div', { className: 'vtt-tabletop-drawer-header' });
    header.appendChild(
      DomHelper.createElement('div', {
        className: 'd-flex align-items-center gap-2',
        children: [
          DomHelper.icon('bi-layers-fill', 'text-gold'),
          DomHelper.createElement('span', { className: 'fw-semibold small', text: 'Tokens & Cena' })
        ]
      })
    );

    const closeBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-icon btn-sm',
      attrs: { type: 'button', title: 'Recolher gaveta' },
      children: [DomHelper.icon('bi-chevron-right')]
    });
    closeBtn.addEventListener('click', () => {
      this.drawerCollapsed = true;
      this.buildShell();
    });
    header.appendChild(closeBtn);

    const body = DomHelper.createElement('div', { className: 'vtt-tabletop-drawer-body' });
    this.drawerBodyEl = body;
    this.populateDrawerBody(body);

    drawer.append(header, body);
    return drawer;
  }

  private refreshDrawerBody(): void {
    if (!this.drawerBodyEl) {
      return;
    }
    this.populateDrawerBody(this.drawerBodyEl);
  }

  private populateDrawerBody(container: HTMLElement): void {
    DomHelper.clear(container);
    if (!this.context) {
      return;
    }

    const isDm = this.context.currentUser.role === 'DM';
    const selectedToken = this.tokens.find((t) => t.id === this.selectedTokenId) ?? null;

    if (selectedToken) {
      container.appendChild(this.buildSelectedTokenInspector(selectedToken, isDm));
    }

    const tabs = DomHelper.createElement('div', { className: 'btn-group btn-group-sm w-100' });
    const catalogBtn = DomHelper.createElement('button', {
      className: `btn ${this.drawerTab === 'catalog' ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
      text: 'Acervo',
      attrs: { type: 'button' }
    });
    catalogBtn.addEventListener('click', () => {
      this.drawerTab = 'catalog';
      this.populateDrawerBody(container);
    });

    const customBtn = DomHelper.createElement('button', {
      className: `btn ${this.drawerTab === 'custom' ? 'btn-vtt-gold' : 'btn-vtt-outline'}`,
      text: 'Marcadores',
      attrs: { type: 'button' }
    });
    customBtn.addEventListener('click', () => {
      this.drawerTab = 'custom';
      this.populateDrawerBody(container);
    });

    tabs.append(catalogBtn, customBtn);
    container.appendChild(tabs);

    if (this.drawerTab === 'catalog') {
      container.appendChild(this.buildCatalogTab(isDm));
    } else {
      container.appendChild(this.buildCustomMarkerTab(isDm));
    }
  }

  private buildSelectedTokenInspector(token: VttTokenDTO, isDm: boolean): HTMLElement {
    const box = DomHelper.createElement('div', { className: 'vtt-quick-section' });
    box.appendChild(
      DomHelper.createElement('div', {
        className: 'vtt-quick-title',
        children: [
          DomHelper.createElement('span', { text: 'Token Selecionado' }),
          DomHelper.createElement('span', { className: 'vtt-badge vtt-badge-neutral', text: token.tokenType })
        ]
      })
    );

    if (!isDm) {
      const canMove = this.canManipulateToken(token);
      box.append(
        DomHelper.createElement('div', { className: 'fw-semibold small mb-1', text: token.name }),
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text:
            token.hpMax !== null && token.hpCurrent !== null
              ? `PV: ${token.hpCurrent} / ${token.hpMax} • Tamanho ${token.sizeCells}x${token.sizeCells}`
              : `Tamanho ${token.sizeCells}x${token.sizeCells}`
        }),
        DomHelper.createElement('div', {
          className: 'xsmall mt-1 text-gold',
          text: canMove
            ? 'Você pode arrastar e rotacionar este token no mapa.'
            : 'Visualização somente leitura.'
        })
      );
      return box;
    }

    const nameInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm mb-2',
      attrs: { type: 'text', value: token.name, maxlength: '120', placeholder: 'Nome do token' }
    });
    nameInput.addEventListener('change', () => {
      const clean = nameInput.value.trim();
      if (clean.length > 0) {
        void this.persistTokenUpdate(token.id, { name: clean });
      }
    });

    const row = DomHelper.createElement('div', { className: 'd-flex align-items-center gap-2 mb-2' });
    const sizeSelect = DomHelper.createElement('select', {
      className: 'form-select form-select-sm',
      attrs: { title: 'Tamanho em células' }
    });
    for (const s of [1, 2, 3, 4]) {
      const opt = DomHelper.createElement('option', {
        text: `${s}x${s}`,
        attrs: { value: String(s) }
      });
      if (token.sizeCells === s) {
        opt.selected = true;
      }
      sizeSelect.appendChild(opt);
    }
    sizeSelect.addEventListener('change', () => {
      void this.persistTokenUpdate(token.id, { sizeCells: Number(sizeSelect.value) || 1 });
    });

    const colorInput = DomHelper.createElement('input', {
      className: 'form-control form-control-color form-control-sm',
      attrs: { type: 'color', value: token.ringColor, title: 'Cor do aro' }
    });
    colorInput.addEventListener('change', () => {
      void this.persistTokenUpdate(token.id, { ringColor: colorInput.value });
    });

    row.append(sizeSelect, colorInput);

    box.append(nameInput, row);

    if (token.hpMax !== null && token.hpMax > 0) {
      const currentHp = token.hpCurrent ?? token.hpMax;
      const hpRow = DomHelper.createElement('div', {
        className: 'd-flex align-items-center justify-content-between gap-1 mb-2'
      });
      const minusBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-danger-outline btn-sm',
        text: '-1 PV',
        attrs: { type: 'button' }
      });
      minusBtn.addEventListener('click', () => {
        void this.persistTokenUpdate(token.id, { hpCurrent: Math.max(0, currentHp - 1) });
      });

      const hpBadge = DomHelper.createElement('span', {
        className: 'small fw-semibold',
        text: `${currentHp}/${token.hpMax}`
      });

      const plusBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm',
        text: '+1 PV',
        attrs: { type: 'button' }
      });
      plusBtn.addEventListener('click', () => {
        void this.persistTokenUpdate(token.id, { hpCurrent: Math.min(token.hpMax!, currentHp + 1) });
      });

      hpRow.append(minusBtn, hpBadge, plusBtn);
      box.appendChild(hpRow);
    }

    const hiddenLabel = DomHelper.createElement('label', {
      className: 'form-check-label d-flex align-items-center gap-2 small mb-2'
    });
    const hiddenCheck = DomHelper.createElement('input', {
      className: 'form-check-input mt-0',
      attrs: { type: 'checkbox' }
    });
    hiddenCheck.checked = token.isHidden;
    hiddenCheck.addEventListener('change', () => {
      void this.persistTokenUpdate(token.id, { isHidden: hiddenCheck.checked });
    });
    hiddenLabel.append(hiddenCheck, 'Oculto dos jogadores');

    const deleteBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-danger-outline btn-sm w-100',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-trash', 'me-1'), 'Remover da Cena']
    });
    deleteBtn.addEventListener('click', () => void this.handleDeleteToken(token.id));

    box.append(hiddenLabel, deleteBtn);
    return box;
  }

  private buildCatalogTab(isDm: boolean): HTMLElement {
    const wrap = DomHelper.createElement('div', { className: 'd-flex flex-column gap-2' });
    const chars = this.context?.characters ?? [];

    wrap.appendChild(
      DomHelper.createElement('div', {
        className: 'xsmall fw-semibold text-uppercase text-gold mt-1',
        text: `Personagens (${chars.length})`
      })
    );

    if (chars.length === 0) {
      wrap.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Nenhum personagem nesta campanha.'
        })
      );
    } else {
      for (const ch of chars) {
        wrap.appendChild(
          this.buildCatalogItemRow({
            title: ch.name,
            subtitle: `${ch.characterClass} Nv.${ch.level} • PV ${ch.hpCurrent}/${ch.hpMax}`,
            canAdd: isDm && Boolean(this.activeScene),
            onAdd: () =>
              void this.addTokenToActiveScene({
                name: ch.name,
                tokenType: 'CHARACTER',
                referenceId: ch.id,
                ringColor: '#C5A15A',
                hpCurrent: ch.hpCurrent,
                hpMax: ch.hpMax
              })
          })
        );
      }
    }

    wrap.appendChild(
      DomHelper.createElement('div', {
        className: 'xsmall fw-semibold text-uppercase text-gold mt-2',
        text: `Bestiário & NPCs (${this.monsters.length})`
      })
    );

    if (this.monsters.length === 0) {
      wrap.appendChild(
        DomHelper.createElement('div', {
          className: 'xsmall vtt-muted',
          text: 'Nenhum monstro/NPC cadastrado.'
        })
      );
    } else {
      for (const mon of this.monsters) {
        const type: VttTokenType = mon.entityType === 'NPC' ? 'NPC' : 'MONSTER';
        wrap.appendChild(
          this.buildCatalogItemRow({
            title: mon.name,
            subtitle: `${mon.entityType} • ND ${mon.challengeRating} • PV ${mon.hitPoints}`,
            canAdd: isDm && Boolean(this.activeScene),
            onAdd: () =>
              void this.addTokenToActiveScene({
                name: mon.name,
                tokenType: type,
                referenceId: mon.id,
                ringColor: type === 'MONSTER' ? '#A83232' : '#5D8AA8',
                hpCurrent: mon.hitPoints,
                hpMax: mon.hitPoints
              })
          })
        );
      }
    }

    return wrap;
  }

  private buildCatalogItemRow(opts: {
    title: string;
    subtitle: string;
    canAdd: boolean;
    onAdd: () => void;
  }): HTMLElement {
    const row = DomHelper.createElement('div', { className: 'vtt-token-catalog-row' });
    const info = DomHelper.createElement('div', { className: 'min-w-0' });
    info.append(
      DomHelper.createElement('div', { className: 'small fw-semibold text-truncate', text: opts.title }),
      DomHelper.createElement('div', { className: 'xsmall vtt-muted text-truncate', text: opts.subtitle })
    );
    row.appendChild(info);

    if (opts.canAdd) {
      const addBtn = DomHelper.createElement('button', {
        className: 'btn btn-vtt-gold-outline btn-sm flex-shrink-0',
        attrs: { type: 'button', title: `Colocar ${opts.title} no mapa` },
        children: [DomHelper.icon('bi-plus-lg')]
      });
      addBtn.addEventListener('click', opts.onAdd);
      row.appendChild(addBtn);
    }

    return row;
  }

  private buildCustomMarkerTab(isDm: boolean): HTMLElement {
    const wrap = DomHelper.createElement('div', { className: 'd-flex flex-column gap-2' });
    if (!isDm) {
      wrap.appendChild(
        DomHelper.createElement('p', {
          className: 'xsmall vtt-muted mb-0',
          text: 'Apenas o Mestre da Mesa (DM) pode criar marcadores e tokens customizados.'
        })
      );
      return wrap;
    }

    if (!this.activeScene) {
      wrap.appendChild(
        DomHelper.createElement('p', {
          className: 'xsmall vtt-muted mb-0',
          text: 'Crie ou selecione uma cena ativa antes de adicionar marcadores.'
        })
      );
      return wrap;
    }

    const nameInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'text',
        placeholder: 'Nome do marcador (ex.: Baú, Armadilha)',
        value: this.customTokenName,
        maxlength: '120'
      }
    });
    nameInput.addEventListener('input', () => {
      this.customTokenName = nameInput.value;
    });

    const row = DomHelper.createElement('div', { className: 'd-flex align-items-center gap-2' });
    const sizeSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const s of [1, 2, 3, 4]) {
      const opt = DomHelper.createElement('option', {
        text: `Tamanho ${s}x${s}`,
        attrs: { value: String(s) }
      });
      if (this.customTokenSize === s) {
        opt.selected = true;
      }
      sizeSelect.appendChild(opt);
    }
    sizeSelect.addEventListener('change', () => {
      this.customTokenSize = Number(sizeSelect.value) || 1;
    });

    const colorInput = DomHelper.createElement('input', {
      className: 'form-control form-control-color form-control-sm',
      attrs: { type: 'color', value: this.customTokenColor, title: 'Cor do marcador' }
    });
    colorInput.addEventListener('input', () => {
      this.customTokenColor = colorInput.value;
    });
    row.append(sizeSelect, colorInput);

    const uploadBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      attrs: { type: 'button' },
      children: [
        DomHelper.icon('bi-image', 'me-1'),
        this.customTokenImagePath ? 'Imagem selecionada' : 'Importar Imagem (Opcional)'
      ]
    });
    uploadBtn.addEventListener('click', () => void this.handleImportTokenImage());

    const createBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-plus-circle', 'me-1'), 'Colocar no Mapa']
    });
    createBtn.addEventListener('click', () => {
      const cleanName = this.customTokenName.trim();
      if (!cleanName) {
        DomHelper.showToast('Informe um nome para o marcador.', 'warning');
        return;
      }
      void this.addTokenToActiveScene({
        name: cleanName,
        tokenType: 'PROP',
        referenceId: null,
        imagePath: this.customTokenImagePath,
        sizeCells: this.customTokenSize,
        ringColor: this.customTokenColor
      }).then((created) => {
        if (created) {
          this.customTokenName = '';
          this.customTokenImagePath = null;
          this.refreshDrawerBody();
        }
      });
    });

    wrap.append(nameInput, row, uploadBtn, createBtn);
    return wrap;
  }

  private buildSceneModal(state: SceneFormState): HTMLElement {
    const backdrop = DomHelper.createElement('div', { className: 'vtt-scene-modal-backdrop' });
    const modal = DomHelper.createElement('div', { className: 'vtt-scene-modal' });

    const header = DomHelper.createElement('div', {
      className: 'd-flex align-items-center justify-content-between mb-3',
      children: [
        DomHelper.createElement('h6', {
          className: 'mb-0 text-gold',
          text: state.mode === 'create' ? 'Nova Cena / Mapa VTT' : 'Configurar Cena VTT'
        })
      ]
    });
    const closeBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-icon btn-sm',
      attrs: { type: 'button', 'aria-label': 'Fechar' },
      children: [DomHelper.icon('bi-x-lg')]
    });
    closeBtn.addEventListener('click', () => {
      this.sceneModal = null;
      this.buildShell();
    });
    header.appendChild(closeBtn);

    const form = DomHelper.createElement('form', { className: 'd-flex flex-column gap-2' });

    const nameInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: {
        type: 'text',
        required: 'true',
        maxlength: '120',
        placeholder: 'Ex.: Taverna do Javali',
        value: state.name
      }
    });

    const mapRow = DomHelper.createElement('div', { className: 'd-flex align-items-center gap-2' });
    const mapLabel = DomHelper.createElement('div', {
      className: 'form-control form-control-sm text-truncate vtt-muted',
      text: state.mapImagePath ? state.mapImagePath : 'Sem imagem (fundo escuro padrão)'
    });
    const importMapBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm flex-shrink-0',
      attrs: { type: 'button' },
      children: [DomHelper.icon('bi-upload', 'me-1'), 'Importar Mapa']
    });
    importMapBtn.addEventListener('click', () => {
      void (async () => {
        try {
          const imported = await this.api.importVttImageAsset('maps');
          if (imported && this.sceneModal) {
            this.sceneModal.mapImagePath = imported.storedPath;
            mapLabel.textContent = imported.fileName;
          }
        } catch (error) {
          DomHelper.showToast(
            error instanceof Error ? error.message : 'Falha ao importar mapa.',
            'danger'
          );
        }
      })();
    });
    mapRow.append(mapLabel, importMapBtn);

    const dimsRow = DomHelper.createElement('div', { className: 'row g-2' });
    const widthInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '200', max: '16384', value: String(state.mapWidth) }
    });
    const heightInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '200', max: '16384', value: String(state.mapHeight) }
    });
    dimsRow.append(
      DomHelper.createElement('div', {
        className: 'col-6',
        children: [
          DomHelper.createElement('label', { className: 'form-label xsmall mb-1', text: 'Largura (px)' }),
          widthInput
        ]
      }),
      DomHelper.createElement('div', {
        className: 'col-6',
        children: [
          DomHelper.createElement('label', { className: 'form-label xsmall mb-1', text: 'Altura (px)' }),
          heightInput
        ]
      })
    );

    const gridRow = DomHelper.createElement('div', { className: 'row g-2' });
    const gridTypeSelect = DomHelper.createElement('select', { className: 'form-select form-select-sm' });
    for (const [val, label] of [
      ['SQUARE', 'Quadrada'],
      ['HEX', 'Hexagonal'],
      ['NONE', 'Sem Grade']
    ] as const) {
      const opt = DomHelper.createElement('option', { text: label, attrs: { value: val } });
      if (state.gridType === val) {
        opt.selected = true;
      }
      gridTypeSelect.appendChild(opt);
    }

    const gridSizeInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '16', max: '512', value: String(state.gridSizePx) }
    });
    const distFtInput = DomHelper.createElement('input', {
      className: 'form-control form-control-sm',
      attrs: { type: 'number', min: '1', max: '100', value: String(state.cellDistanceFt) }
    });
    gridRow.append(
      DomHelper.createElement('div', {
        className: 'col-4',
        children: [
          DomHelper.createElement('label', { className: 'form-label xsmall mb-1', text: 'Grade' }),
          gridTypeSelect
        ]
      }),
      DomHelper.createElement('div', {
        className: 'col-4',
        children: [
          DomHelper.createElement('label', { className: 'form-label xsmall mb-1', text: 'Célula (px)' }),
          gridSizeInput
        ]
      }),
      DomHelper.createElement('div', {
        className: 'col-4',
        children: [
          DomHelper.createElement('label', { className: 'form-label xsmall mb-1', text: 'Escala (ft)' }),
          distFtInput
        ]
      })
    );

    const footer = DomHelper.createElement('div', {
      className: 'd-flex justify-content-end gap-2 mt-3'
    });
    const cancelBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-outline btn-sm',
      text: 'Cancelar',
      attrs: { type: 'button' }
    });
    cancelBtn.addEventListener('click', () => {
      this.sceneModal = null;
      this.buildShell();
    });
    const saveBtn = DomHelper.createElement('button', {
      className: 'btn btn-vtt-gold btn-sm',
      text: state.mode === 'create' ? 'Criar Cena' : 'Salvar Alterações',
      attrs: { type: 'submit' }
    });
    footer.append(cancelBtn, saveBtn);

    form.append(
      DomHelper.createElement('label', { className: 'form-label xsmall mb-0', text: 'Nome da Cena' }),
      nameInput,
      DomHelper.createElement('label', { className: 'form-label xsmall mb-0 mt-1', text: 'Imagem do Mapa' }),
      mapRow,
      dimsRow,
      gridRow,
      footer
    );

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!this.context?.activeCampaignId || !this.sceneModal) {
        return;
      }

      const payload: VttSceneInput = {
        campaignId: this.context.activeCampaignId,
        name: nameInput.value.trim(),
        mapImagePath: this.sceneModal.mapImagePath,
        mapWidth: Math.max(200, Math.min(16384, Math.round(Number(widthInput.value) || 1920))),
        mapHeight: Math.max(200, Math.min(16384, Math.round(Number(heightInput.value) || 1080))),
        gridType: gridTypeSelect.value as VttGridType,
        gridSizePx: Math.max(16, Math.min(512, Math.round(Number(gridSizeInput.value) || 64))),
        cellDistanceFt: Math.max(1, Math.min(100, Math.round(Number(distFtInput.value) || 5))),
        gridColor: this.sceneModal.gridColor,
        gridOpacity: this.sceneModal.gridOpacity,
        snapToGrid: this.sceneModal.snapToGrid,
        fogEnabled: this.sceneModal.fogEnabled,
        isActive: true
      };

      void this.submitSceneModal(this.sceneModal.mode, this.sceneModal.sceneId, payload);
    });

    modal.append(header, form);
    backdrop.appendChild(modal);
    return backdrop;
  }

  private openCreateSceneModal(): void {
    this.sceneModal = {
      mode: 'create',
      sceneId: null,
      name: '',
      mapImagePath: null,
      mapWidth: 1920,
      mapHeight: 1080,
      gridType: 'SQUARE',
      gridSizePx: 64,
      gridColor: '#C5A15A',
      gridOpacity: 0.35,
      snapToGrid: true,
      cellDistanceFt: 5,
      fogEnabled: false
    };
    this.buildShell();
  }

  private openEditSceneModal(): void {
    if (!this.activeScene) {
      return;
    }
    this.sceneModal = {
      mode: 'edit',
      sceneId: this.activeScene.id,
      name: this.activeScene.name,
      mapImagePath: this.activeScene.mapImagePath,
      mapWidth: this.activeScene.mapWidth,
      mapHeight: this.activeScene.mapHeight,
      gridType: this.activeScene.gridType,
      gridSizePx: this.activeScene.gridSizePx,
      gridColor: this.activeScene.gridColor,
      gridOpacity: this.activeScene.gridOpacity,
      snapToGrid: this.activeScene.snapToGrid,
      cellDistanceFt: this.activeScene.cellDistanceFt,
      fogEnabled: this.activeScene.fogEnabled
    };
    this.buildShell();
  }

  private async submitSceneModal(
    mode: 'create' | 'edit',
    sceneId: number | null,
    payload: VttSceneInput
  ): Promise<void> {
    try {
      if (mode === 'create') {
        await this.api.createVttScene(payload);
        DomHelper.showToast('Cena criada e ativada!', 'success');
      } else if (sceneId !== null) {
        const { campaignId: _ignored, ...updatePayload } = payload;
        await this.api.updateVttScene(sceneId, updatePayload);
        DomHelper.showToast('Cena atualizada!', 'success');
      }
      this.sceneModal = null;
      if (this.context) {
        await this.render(this.context);
      }
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Falha ao salvar cena VTT.',
        'danger'
      );
    }
  }

  private async switchActiveScene(sceneId: number): Promise<void> {
    if (!this.context?.activeCampaignId) {
      return;
    }
    try {
      await this.api.setActiveVttScene(this.context.activeCampaignId, sceneId);
      await this.render(this.context);
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Falha ao alternar cena ativa.',
        'danger'
      );
    }
  }

  private async handleDeleteActiveScene(): Promise<void> {
    if (!this.activeScene || !this.context) {
      return;
    }
    try {
      await this.api.deleteVttScene(this.activeScene.id);
      DomHelper.showToast('Cena excluída.', 'info');
      await this.render(this.context);
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Falha ao excluir cena.',
        'danger'
      );
    }
  }

  private async handleImportTokenImage(): Promise<void> {
    try {
      const imported = await this.api.importVttImageAsset('tokens');
      if (imported) {
        this.customTokenImagePath = imported.storedPath;
        this.refreshDrawerBody();
      }
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Falha ao importar imagem de token.',
        'danger'
      );
    }
  }

  private async addTokenToActiveScene(input: {
    name: string;
    tokenType: VttTokenType;
    referenceId: number | null;
    imagePath?: string | null;
    sizeCells?: number;
    ringColor: string;
    hpCurrent?: number | null;
    hpMax?: number | null;
  }): Promise<boolean> {
    if (!this.activeScene) {
      return false;
    }

    const gridSize = Math.max(16, this.activeScene.gridSizePx);
    const sizeCells = input.sizeCells ?? 1;
    const offsetIndex = this.tokens.length % 6;
    const baseX = (offsetIndex + 1.5) * gridSize;
    const baseY = 1.5 * gridSize;

    try {
      const created = await this.api.createVttToken({
        sceneId: this.activeScene.id,
        name: input.name,
        tokenType: input.tokenType,
        referenceId: input.referenceId,
        imagePath: input.imagePath ?? null,
        x: sizeCells % 2 === 1 ? baseX : (offsetIndex + 2) * gridSize,
        y: sizeCells % 2 === 1 ? baseY : 2 * gridSize,
        sizeCells,
        ringColor: input.ringColor,
        hpCurrent: input.hpCurrent ?? null,
        hpMax: input.hpMax ?? null
      });
      this.tokens.push(created);
      this.selectedTokenId = created.id;
      this.board?.setTokens(this.tokens);
      this.board?.selectToken(created.id);
      this.refreshDrawerBody();
      return true;
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Falha ao adicionar token na cena.',
        'danger'
      );
      return false;
    }
  }

  private async persistScenePatch(patch: Partial<VttSceneDTO>): Promise<void> {
    if (!this.activeScene || this.context?.currentUser.role !== 'DM') {
      return;
    }
    try {
      const updated = await this.api.updateVttScene(this.activeScene.id, patch);
      this.activeScene = updated;
      const idx = this.scenes.findIndex((s) => s.id === updated.id);
      if (idx >= 0) {
        this.scenes[idx] = updated;
      }
      if (this.snapBtnEl) {
        this.snapBtnEl.className = `btn btn-sm ${
          updated.snapToGrid ? 'btn-vtt-gold-outline' : 'btn-vtt-outline'
        }`;
      }
      if (this.fogBtnEl) {
        this.fogBtnEl.className = `btn btn-sm ${
          updated.fogEnabled ? 'btn-vtt-gold-outline' : 'btn-vtt-outline'
        }`;
      }
      this.board?.updateSceneConfig(updated);
      this.refreshToolSubbar();
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Falha ao atualizar cena.',
        'danger'
      );
    }
  }

  private async persistTokenMove(tokenId: number, x: number, y: number): Promise<void> {
    await this.persistTokenUpdate(tokenId, { x, y });
  }

  private async persistTokenTransform(
    tokenId: number,
    x: number,
    y: number,
    rotation: number,
    sizeCells: number
  ): Promise<void> {
    const isDm = this.context?.currentUser.role === 'DM';
    if (isDm) {
      await this.persistTokenUpdate(tokenId, { x, y, rotation, sizeCells });
      return;
    }
    await this.persistTokenUpdate(tokenId, { x, y, rotation });
  }

  private async persistTokenUpdate(
    tokenId: number,
    patch: {
      name?: string;
      x?: number;
      y?: number;
      rotation?: number;
      sizeCells?: number;
      ringColor?: string;
      isHidden?: boolean;
      hpCurrent?: number | null;
    }
  ): Promise<void> {
    try {
      const updated = await this.api.updateVttToken(tokenId, patch);
      const idx = this.tokens.findIndex((t) => t.id === updated.id);
      if (idx >= 0) {
        this.tokens[idx] = updated;
      }
      this.board?.setTokens(this.tokens);
      this.refreshDrawerBody();
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Falha ao atualizar token.',
        'danger'
      );
      if (this.activeScene) {
        this.tokens = await this.api.listVttTokens(this.activeScene.id).catch(() => this.tokens);
        this.board?.setTokens(this.tokens);
      }
    }
  }

  private async handleDeleteToken(tokenId: number): Promise<void> {
    try {
      await this.api.deleteVttToken(tokenId);
      this.tokens = this.tokens.filter((t) => t.id !== tokenId);
      if (this.selectedTokenId === tokenId) {
        this.selectedTokenId = null;
      }
      this.board?.setTokens(this.tokens);
      this.board?.selectToken(null);
      this.refreshDrawerBody();
    } catch (error) {
      DomHelper.showToast(
        error instanceof Error ? error.message : 'Falha ao remover token.',
        'danger'
      );
    }
  }

  private canManipulateToken(token: VttTokenDTO): boolean {
    if (!this.context) {
      return false;
    }
    if (this.context.currentUser.role === 'DM') {
      return true;
    }
    if (token.isHidden || token.tokenType !== 'CHARACTER' || token.referenceId === null) {
      return false;
    }
    const char = this.context.characters.find((c) => c.id === token.referenceId);
    if (!char) {
      return false;
    }
    return this.ownedPlayerIds.has(char.playerId);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
  }
}
