import type KonvaNS from 'konva';
import type { UserRole, VttSceneDTO, VttTokenDTO, VttToolMode } from '../../shared/types';

export type VttAreaShape = 'CIRCLE' | 'CONE' | 'LINE' | 'CUBE';
export type VttFogShape = 'BRUSH' | 'RECT';

export interface VttAreaToolConfig {
  shape: VttAreaShape;
  sizeFt: number;
  color: string;
}

export interface VttDrawToolConfig {
  color: string;
  strokeWidth: number;
}

export interface VttFogToolConfig {
  shape: VttFogShape;
  brushRadius: number;
}

export interface VttBoardCallbacks {
  onTokenSelected?: (tokenId: number | null) => void;
  onTokenMoved?: (tokenId: number, x: number, y: number) => void;
  onTokenTransformed?: (tokenId: number, x: number, y: number, rotation: number, sizeCells: number) => void;
  onDrawingsChanged?: (drawingsJson: string | null) => void;
  onFogChanged?: (fogDataJson: string | null) => void;
  onZoomChanged?: (zoomPercent: number) => void;
  canEditToken?: (token: VttTokenDTO) => boolean;
}

export interface VttCanvasBoardOptions {
  container: HTMLElement;
  userRole: UserRole;
  callbacks?: VttBoardCallbacks;
}

type StoredDrawingItem =
  | {
      kind: 'STROKE';
      points: number[];
      color: string;
      strokeWidth: number;
    }
  | {
      kind: 'AREA';
      shape: VttAreaShape;
      x: number;
      y: number;
      angleDeg: number;
      radiusPx: number;
      color: string;
      label: string;
    };

type StoredFogOperation =
  | {
      kind: 'STROKE';
      mode: 'REVEAL' | 'HIDE';
      points: number[];
      radius: number;
    }
  | {
      kind: 'RECT';
      mode: 'REVEAL' | 'HIDE';
      x: number;
      y: number;
      width: number;
      height: number;
    };

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 4;
const ZOOM_STEP_FACTOR = 1.15;

/**
 * Motor gráfico interativo do Tabletop VTT baseado em Konva.js.
 * Gerencia 5 camadas em ordem fixa (map, grid, drawings, tokens, fog),
 * câmera suave (zoom no cursor e pan), snap-to-grid, régua tática, áreas de magia e névoa.
 */
export class VttCanvasBoard {
  private readonly konva: typeof KonvaNS;
  private readonly container: HTMLElement;
  private userRole: UserRole;
  private readonly callbacks: VttBoardCallbacks;

  private readonly stage: KonvaNS.Stage;
  private readonly mapLayer: KonvaNS.Layer;
  private readonly gridLayer: KonvaNS.Layer;
  private readonly drawingsLayer: KonvaNS.Layer;
  private readonly tokensLayer: KonvaNS.Layer;
  private readonly fogLayer: KonvaNS.Layer;
  private readonly transformer: KonvaNS.Transformer;

  private resizeObserver: ResizeObserver | null = null;
  private scene: VttSceneDTO | null = null;
  private tokens: VttTokenDTO[] = [];
  private selectedTokenId: number | null = null;
  private toolMode: VttToolMode = 'SELECT';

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

  private drawings: StoredDrawingItem[] = [];
  private fogOperations: StoredFogOperation[] = [];
  private fogAllRevealed = false;

  private readonly tokenGroups = new Map<number, KonvaNS.Group>();
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private readonly activePingTweens = new Set<KonvaNS.Tween>();

  private spacePressed = false;
  private isPanning = false;
  private panLastClientX = 0;
  private panLastClientY = 0;

  private activePointerAction:
    | { type: 'NONE' }
    | { type: 'RULER'; startX: number; startY: number; group: KonvaNS.Group }
    | { type: 'DRAW'; item: Extract<StoredDrawingItem, { kind: 'STROKE' }>; line: KonvaNS.Line }
    | { type: 'AREA'; originX: number; originY: number; previewGroup: KonvaNS.Group }
    | { type: 'FOG_STROKE'; op: Extract<StoredFogOperation, { kind: 'STROKE' }>; line: KonvaNS.Line }
    | { type: 'FOG_RECT'; mode: 'REVEAL' | 'HIDE'; originX: number; originY: number; rect: KonvaNS.Rect } = {
    type: 'NONE'
  };

  private destroyed = false;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Space' && !this.isTypingInInput(event.target)) {
      this.spacePressed = true;
      this.updateCursor();
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'Space') {
      this.spacePressed = false;
      this.updateCursor();
    }
  };

  private readonly handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private readonly handleMouseDownDom = (event: MouseEvent): void => {
    if (this.destroyed) {
      return;
    }
    const isMiddleOrRight = event.button === 1 || event.button === 2;
    const isSpaceLeftPan = event.button === 0 && (this.spacePressed || this.toolMode === 'PAN');
    if (isMiddleOrRight || isSpaceLeftPan) {
      this.isPanning = true;
      this.panLastClientX = event.clientX;
      this.panLastClientY = event.clientY;
      this.updateCursor();
      if (isMiddleOrRight) {
        event.preventDefault();
      }
    }
  };

  private readonly handleWindowMouseMoveDom = (event: MouseEvent): void => {
    if (!this.isPanning || this.destroyed) {
      return;
    }
    const dx = event.clientX - this.panLastClientX;
    const dy = event.clientY - this.panLastClientY;
    this.panLastClientX = event.clientX;
    this.panLastClientY = event.clientY;

    this.stage.position({
      x: this.stage.x() + dx,
      y: this.stage.y() + dy
    });
    this.stage.batchDraw();
  };

  private readonly handleWindowMouseUpDom = (): void => {
    if (this.isPanning) {
      this.isPanning = false;
      this.updateCursor();
    }
  };

  constructor(options: VttCanvasBoardOptions) {
    this.konva = VttCanvasBoard.getKonvaRuntime();
    this.container = options.container;
    this.userRole = options.userRole;
    this.callbacks = options.callbacks ?? {};

    const initialWidth = Math.max(300, this.container.clientWidth || 800);
    const initialHeight = Math.max(240, this.container.clientHeight || 600);

    this.stage = new this.konva.Stage({
      container: this.container as HTMLDivElement,
      width: initialWidth,
      height: initialHeight
    });

    // Ordem fixa das 5 camadas conforme especificação VTT
    this.mapLayer = new this.konva.Layer({ listening: false });
    this.gridLayer = new this.konva.Layer({ listening: false });
    this.drawingsLayer = new this.konva.Layer({ listening: false });
    this.tokensLayer = new this.konva.Layer();
    this.fogLayer = new this.konva.Layer({ listening: false });

    this.stage.add(this.mapLayer);
    this.stage.add(this.gridLayer);
    this.stage.add(this.drawingsLayer);
    this.stage.add(this.tokensLayer);
    this.stage.add(this.fogLayer);

    this.transformer = new this.konva.Transformer({
      rotateEnabled: true,
      enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
      keepRatio: true,
      borderStroke: '#C5A15A',
      borderStrokeWidth: 1.5,
      anchorStroke: '#C5A15A',
      anchorFill: '#202020',
      anchorSize: 8,
      rotateAnchorOffset: 24,
      boundBoxFunc: (oldBox, newBox) => {
        if (newBox.width < 24 || newBox.height < 24) {
          return oldBox;
        }
        return newBox;
      }
    });
    this.tokensLayer.add(this.transformer);

    this.bindStageEvents();
    this.bindContainerEvents();
    this.updateCursor();
  }

  private static getKonvaRuntime(): typeof KonvaNS {
    const globalKonva = (window as unknown as { Konva?: typeof KonvaNS }).Konva;
    if (!globalKonva) {
      throw new Error('Biblioteca Konva.js não carregada no Renderer.');
    }
    return globalKonva;
  }

  public setUserRole(role: UserRole): void {
    this.userRole = role;
    this.renderTokensLayer();
    this.renderFogLayer();
  }

  public setScene(scene: VttSceneDTO | null, tokens: VttTokenDTO[]): void {
    this.scene = scene ? { ...scene } : null;
    this.tokens = tokens.map((token) => ({ ...token }));
    this.selectedTokenId = null;
    this.transformer.nodes([]);
    this.cancelActivePointerAction();

    this.drawings = this.parseJsonArray<StoredDrawingItem>(this.scene?.drawingsJson ?? null);
    this.parseFogState(this.scene?.fogDataJson ?? null);

    this.renderMapLayer();
    this.renderGridLayer();
    this.renderDrawingsLayer();
    this.renderTokensLayer();
    this.renderFogLayer();

    if (this.scene) {
      this.resetCamera();
    } else {
      this.stage.scale({ x: 1, y: 1 });
      this.stage.position({ x: 0, y: 0 });
      this.notifyZoom();
    }
  }

  public updateSceneConfig(scene: VttSceneDTO): void {
    const mapChanged = this.scene?.mapImagePath !== scene.mapImagePath;
    const dimsChanged =
      this.scene?.mapWidth !== scene.mapWidth || this.scene?.mapHeight !== scene.mapHeight;

    this.scene = { ...scene };
    this.drawings = this.parseJsonArray<StoredDrawingItem>(this.scene.drawingsJson);
    this.parseFogState(this.scene.fogDataJson);

    if (mapChanged || dimsChanged) {
      this.renderMapLayer();
    }
    this.renderGridLayer();
    this.renderDrawingsLayer();
    this.renderTokensLayer();
    this.renderFogLayer();
  }

  public setTokens(tokens: VttTokenDTO[]): void {
    this.tokens = tokens.map((token) => ({ ...token }));
    if (
      this.selectedTokenId !== null &&
      !this.tokens.some((token) => token.id === this.selectedTokenId && this.isTokenVisible(token))
    ) {
      this.selectedTokenId = null;
      this.callbacks.onTokenSelected?.(null);
    }
    this.renderTokensLayer();
  }

  public selectToken(tokenId: number | null): void {
    this.selectedTokenId = tokenId;
    this.syncTransformerSelection();
    this.renderTokensSelectionState();
  }

  public setToolMode(mode: VttToolMode): void {
    this.cancelActivePointerAction();
    this.toolMode = mode;
    const isSelect = mode === 'SELECT';
    for (const [tokenId, group] of this.tokenGroups.entries()) {
      const token = this.tokens.find((t) => t.id === tokenId);
      group.draggable(Boolean(isSelect && token && this.canManipulateToken(token)));
    }
    if (!isSelect) {
      this.transformer.nodes([]);
    } else {
      this.syncTransformerSelection();
    }
    this.updateCursor();
  }

  public setAreaConfig(config: Partial<VttAreaToolConfig>): void {
    this.areaConfig = { ...this.areaConfig, ...config };
  }

  public setDrawConfig(config: Partial<VttDrawToolConfig>): void {
    this.drawConfig = { ...this.drawConfig, ...config };
  }

  public setFogBrushConfig(config: Partial<VttFogToolConfig>): void {
    this.fogConfig = { ...this.fogConfig, ...config };
  }

  public undoLastDrawing(): void {
    if (!this.scene || this.drawings.length === 0) {
      return;
    }
    this.drawings.pop();
    this.renderDrawingsLayer();
    this.emitDrawingsChanged();
  }

  public clearDrawings(): void {
    if (!this.scene) {
      return;
    }
    this.drawings = [];
    this.renderDrawingsLayer();
    this.emitDrawingsChanged();
  }

  public resetFog(): void {
    if (!this.scene || this.userRole !== 'DM') {
      return;
    }
    this.fogAllRevealed = false;
    this.fogOperations = [];
    this.renderFogLayer();
    this.emitFogChanged();
  }

  public revealAllFog(): void {
    if (!this.scene || this.userRole !== 'DM') {
      return;
    }
    this.fogAllRevealed = true;
    this.fogOperations = [];
    this.renderFogLayer();
    this.emitFogChanged();
  }

  public setZoom(scale: number): void {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale));
    const center = {
      x: this.stage.width() / 2,
      y: this.stage.height() / 2
    };
    this.zoomAtPoint(clamped, center);
  }

  public zoomIn(): void {
    this.setZoom(this.stage.scaleX() * ZOOM_STEP_FACTOR);
  }

  public zoomOut(): void {
    this.setZoom(this.stage.scaleX() / ZOOM_STEP_FACTOR);
  }

  public resetCamera(): void {
    if (!this.scene) {
      this.stage.scale({ x: 1, y: 1 });
      this.stage.position({ x: 0, y: 0 });
      this.stage.batchDraw();
      this.notifyZoom();
      return;
    }

    const stageW = Math.max(100, this.stage.width());
    const stageH = Math.max(100, this.stage.height());
    const mapW = Math.max(100, this.scene.mapWidth);
    const mapH = Math.max(100, this.scene.mapHeight);

    const fitScale = Math.max(
      MIN_ZOOM,
      Math.min(1.5, Math.min((stageW - 32) / mapW, (stageH - 32) / mapH))
    );

    const posX = (stageW - mapW * fitScale) / 2;
    const posY = (stageH - mapH * fitScale) / 2;

    this.stage.scale({ x: fitScale, y: fitScale });
    this.stage.position({ x: posX, y: posY });
    this.stage.batchDraw();
    this.notifyZoom();
  }

  public getZoomPercent(): number {
    return Math.round(this.stage.scaleX() * 100);
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;

    this.cancelActivePointerAction();
    for (const tween of this.activePingTweens) {
      tween.destroy();
    }
    this.activePingTweens.clear();

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleWindowMouseMoveDom);
    window.removeEventListener('mouseup', this.handleWindowMouseUpDom);

    this.container.removeEventListener('contextmenu', this.handleContextMenu);
    this.container.removeEventListener('mousedown', this.handleMouseDownDom);

    this.tokenGroups.clear();
    this.imageCache.clear();
    this.stage.destroy();
  }

  private bindContainerEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleWindowMouseMoveDom);
    window.addEventListener('mouseup', this.handleWindowMouseUpDom);

    this.container.addEventListener('contextmenu', this.handleContextMenu);
    this.container.addEventListener('mousedown', this.handleMouseDownDom);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.destroyed) {
          return;
        }
        const width = Math.max(200, this.container.clientWidth);
        const height = Math.max(200, this.container.clientHeight);
        if (width !== this.stage.width() || height !== this.stage.height()) {
          this.stage.width(width);
          this.stage.height(height);
          this.stage.batchDraw();
        }
      });
      this.resizeObserver.observe(this.container);
    }
  }

  private bindStageEvents(): void {
    this.stage.on('wheel', (event) => {
      event.evt.preventDefault();
      const pointer = this.stage.getPointerPosition();
      if (!pointer) {
        return;
      }

      const oldScale = this.stage.scaleX();
      const direction = event.evt.deltaY > 0 ? -1 : 1;
      const targetScale = direction > 0 ? oldScale * ZOOM_STEP_FACTOR : oldScale / ZOOM_STEP_FACTOR;
      this.zoomAtPoint(targetScale, pointer);
    });

    this.stage.on('mousedown', (event) => {
      if (this.destroyed || !this.scene) {
        return;
      }
      if (event.evt.button !== 0 || this.spacePressed || this.toolMode === 'PAN') {
        return;
      }

      const worldPoint = this.getWorldPointerPosition();
      if (!worldPoint) {
        return;
      }

      if (this.toolMode === 'SELECT') {
        if (event.target === this.stage) {
          this.selectedTokenId = null;
          this.transformer.nodes([]);
          this.renderTokensSelectionState();
          this.callbacks.onTokenSelected?.(null);
        }
        return;
      }

      if (this.toolMode === 'PING') {
        this.spawnPingAnimation(worldPoint.x, worldPoint.y);
        return;
      }

      if (this.toolMode === 'RULER') {
        const group = new this.konva.Group();
        this.drawingsLayer.add(group);
        this.activePointerAction = {
          type: 'RULER',
          startX: worldPoint.x,
          startY: worldPoint.y,
          group
        };
        this.updateRulerPreview(group, worldPoint.x, worldPoint.y, worldPoint.x, worldPoint.y);
        return;
      }

      if (this.toolMode === 'DRAW') {
        const item: Extract<StoredDrawingItem, { kind: 'STROKE' }> = {
          kind: 'STROKE',
          points: [Math.round(worldPoint.x), Math.round(worldPoint.y)],
          color: this.drawConfig.color,
          strokeWidth: this.drawConfig.strokeWidth
        };
        const line = new this.konva.Line({
          points: item.points,
          stroke: item.color,
          strokeWidth: item.strokeWidth,
          lineCap: 'round',
          lineJoin: 'round',
          tension: 0.35
        });
        this.drawingsLayer.add(line);
        this.activePointerAction = { type: 'DRAW', item, line };
        this.drawingsLayer.batchDraw();
        return;
      }

      if (this.toolMode === 'AREA') {
        const previewGroup = new this.konva.Group();
        this.drawingsLayer.add(previewGroup);
        this.activePointerAction = {
          type: 'AREA',
          originX: worldPoint.x,
          originY: worldPoint.y,
          previewGroup
        };
        this.updateAreaPreview(previewGroup, worldPoint.x, worldPoint.y, worldPoint.x, worldPoint.y);
        return;
      }

      if (
        (this.toolMode === 'FOG_REVEAL' || this.toolMode === 'FOG_HIDE') &&
        this.userRole === 'DM' &&
        this.scene.fogEnabled
      ) {
        const mode = this.toolMode === 'FOG_REVEAL' ? 'REVEAL' : 'HIDE';
        if (this.fogConfig.shape === 'RECT') {
          const rect = new this.konva.Rect({
            x: worldPoint.x,
            y: worldPoint.y,
            width: 0,
            height: 0,
            fill: mode === 'REVEAL' ? 'rgba(197, 161, 90, 0.25)' : 'rgba(10, 10, 10, 0.75)',
            stroke: '#C5A15A',
            strokeWidth: 1.5,
            dash: [6, 4]
          });
          this.drawingsLayer.add(rect);
          this.activePointerAction = {
            type: 'FOG_RECT',
            mode,
            originX: worldPoint.x,
            originY: worldPoint.y,
            rect
          };
          this.drawingsLayer.batchDraw();
        } else {
          this.fogAllRevealed = false;
          const op: Extract<StoredFogOperation, { kind: 'STROKE' }> = {
            kind: 'STROKE',
            mode,
            points: [Math.round(worldPoint.x), Math.round(worldPoint.y)],
            radius: this.fogConfig.brushRadius
          };
          const line = new this.konva.Line({
            points: op.points,
            stroke: '#0A0A0A',
            strokeWidth: op.radius * 2,
            lineCap: 'round',
            lineJoin: 'round',
            globalCompositeOperation: mode === 'REVEAL' ? 'destination-out' : 'source-over'
          });
          this.fogLayer.add(line);
          this.activePointerAction = { type: 'FOG_STROKE', op, line };
          this.fogLayer.batchDraw();
        }
      }
    });

    this.stage.on('mousemove', () => {
      if (this.destroyed || this.activePointerAction.type === 'NONE') {
        return;
      }
      const worldPoint = this.getWorldPointerPosition();
      if (!worldPoint) {
        return;
      }

      if (this.activePointerAction.type === 'RULER') {
        this.updateRulerPreview(
          this.activePointerAction.group,
          this.activePointerAction.startX,
          this.activePointerAction.startY,
          worldPoint.x,
          worldPoint.y
        );
      } else if (this.activePointerAction.type === 'DRAW') {
        const pts = this.activePointerAction.item.points;
        const lastX = pts[pts.length - 2];
        const lastY = pts[pts.length - 1];
        if (Math.hypot(worldPoint.x - lastX, worldPoint.y - lastY) >= 3) {
          pts.push(Math.round(worldPoint.x), Math.round(worldPoint.y));
          this.activePointerAction.line.points(pts);
          this.drawingsLayer.batchDraw();
        }
      } else if (this.activePointerAction.type === 'AREA') {
        this.updateAreaPreview(
          this.activePointerAction.previewGroup,
          this.activePointerAction.originX,
          this.activePointerAction.originY,
          worldPoint.x,
          worldPoint.y
        );
      } else if (this.activePointerAction.type === 'FOG_STROKE') {
        const pts = this.activePointerAction.op.points;
        const lastX = pts[pts.length - 2];
        const lastY = pts[pts.length - 1];
        if (Math.hypot(worldPoint.x - lastX, worldPoint.y - lastY) >= 4) {
          pts.push(Math.round(worldPoint.x), Math.round(worldPoint.y));
          this.activePointerAction.line.points(pts);
          this.fogLayer.batchDraw();
        }
      } else if (this.activePointerAction.type === 'FOG_RECT') {
        const { originX, originY, rect } = this.activePointerAction;
        rect.setAttrs({
          x: Math.min(originX, worldPoint.x),
          y: Math.min(originY, worldPoint.y),
          width: Math.abs(worldPoint.x - originX),
          height: Math.abs(worldPoint.y - originY)
        });
        this.drawingsLayer.batchDraw();
      }
    });

    this.stage.on('mouseup', () => {
      this.finishActivePointerAction();
    });
  }

  private finishActivePointerAction(): void {
    const action = this.activePointerAction;
    if (action.type === 'NONE') {
      return;
    }
    this.activePointerAction = { type: 'NONE' };

    if (action.type === 'RULER') {
      action.group.destroy();
      this.drawingsLayer.batchDraw();
      return;
    }

    if (action.type === 'DRAW') {
      if (action.item.points.length >= 4) {
        this.drawings.push(action.item);
        this.emitDrawingsChanged();
      } else {
        action.line.destroy();
      }
      this.drawingsLayer.batchDraw();
      return;
    }

    if (action.type === 'AREA') {
      const worldPoint = this.getWorldPointerPosition() ?? {
        x: action.originX,
        y: action.originY
      };
      action.previewGroup.destroy();
      const areaItem = this.buildAreaItem(
        action.originX,
        action.originY,
        worldPoint.x,
        worldPoint.y
      );
      this.drawings.push(areaItem);
      this.renderDrawingsLayer();
      this.emitDrawingsChanged();
      return;
    }

    if (action.type === 'FOG_STROKE') {
      this.fogOperations.push(action.op);
      this.emitFogChanged();
      return;
    }

    if (action.type === 'FOG_RECT') {
      const x = Math.round(action.rect.x());
      const y = Math.round(action.rect.y());
      const width = Math.round(action.rect.width());
      const height = Math.round(action.rect.height());
      action.rect.destroy();
      this.drawingsLayer.batchDraw();

      if (width >= 6 && height >= 6) {
        this.fogAllRevealed = false;
        this.fogOperations.push({
          kind: 'RECT',
          mode: action.mode,
          x,
          y,
          width,
          height
        });
        this.renderFogLayer();
        this.emitFogChanged();
      }
    }
  }

  private cancelActivePointerAction(): void {
    const action = this.activePointerAction;
    this.activePointerAction = { type: 'NONE' };

    if (action.type === 'RULER') {
      action.group.destroy();
      this.drawingsLayer.batchDraw();
    } else if (action.type === 'DRAW') {
      action.line.destroy();
      this.drawingsLayer.batchDraw();
    } else if (action.type === 'AREA') {
      action.previewGroup.destroy();
      this.drawingsLayer.batchDraw();
    } else if (action.type === 'FOG_RECT') {
      action.rect.destroy();
      this.drawingsLayer.batchDraw();
    } else if (action.type === 'FOG_STROKE') {
      action.line.destroy();
      this.fogLayer.batchDraw();
    }
  }

  private renderMapLayer(): void {
    this.mapLayer.destroyChildren();
    if (!this.scene) {
      this.mapLayer.batchDraw();
      return;
    }

    const width = Math.max(100, this.scene.mapWidth);
    const height = Math.max(100, this.scene.mapHeight);

    const frame = new this.konva.Rect({
      x: 0,
      y: 0,
      width,
      height,
      fill: '#181818',
      stroke: '#363636',
      strokeWidth: 2
    });
    this.mapLayer.add(frame);

    if (this.scene.mapImagePath) {
      const safeUrl = this.toSafeImageUrl(this.scene.mapImagePath);
      this.loadImage(safeUrl, (image) => {
        if (this.destroyed || !this.scene || this.scene.mapImagePath === null) {
          return;
        }
        const mapImg = new this.konva.Image({
          x: 0,
          y: 0,
          width,
          height,
          image
        });
        this.mapLayer.add(mapImg);
        mapImg.moveToBottom();
        frame.moveToBottom();
        this.mapLayer.batchDraw();
      });
    }

    this.mapLayer.batchDraw();
  }

  private renderGridLayer(): void {
    this.gridLayer.destroyChildren();
    if (!this.scene || this.scene.gridType === 'NONE') {
      this.gridLayer.batchDraw();
      return;
    }

    const width = Math.max(100, this.scene.mapWidth);
    const height = Math.max(100, this.scene.mapHeight);
    const size = Math.max(16, this.scene.gridSizePx);
    const stroke = this.scene.gridColor || '#C5A15A';
    const opacity = Math.max(0, Math.min(1, this.scene.gridOpacity));

    if (this.scene.gridType === 'SQUARE') {
      for (let x = 0; x <= width; x += size) {
        this.gridLayer.add(
          new this.konva.Line({
            points: [x, 0, x, height],
            stroke,
            strokeWidth: 1,
            opacity
          })
        );
      }
      for (let y = 0; y <= height; y += size) {
        this.gridLayer.add(
          new this.konva.Line({
            points: [0, y, width, y],
            stroke,
            strokeWidth: 1,
            opacity
          })
        );
      }
    } else if (this.scene.gridType === 'HEX') {
      const radius = size / 2;
      const hexW = Math.sqrt(3) * radius;
      const hexH = 2 * radius;
      const rowStep = hexH * 0.75;
      const cols = Math.ceil(width / hexW) + 1;
      const rows = Math.ceil(height / rowStep) + 1;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const cx = col * hexW + (row % 2 === 1 ? hexW / 2 : 0);
          const cy = row * rowStep;
          if (cx - radius > width || cy - radius > height) {
            continue;
          }
          const points: number[] = [];
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 180) * (60 * i - 30);
            points.push(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
          }
          this.gridLayer.add(
            new this.konva.Line({
              points,
              closed: true,
              stroke,
              strokeWidth: 1,
              opacity
            })
          );
        }
      }
    }

    this.gridLayer.batchDraw();
  }

  private renderDrawingsLayer(): void {
    this.drawingsLayer.destroyChildren();
    if (!this.scene) {
      this.drawingsLayer.batchDraw();
      return;
    }

    for (const item of this.drawings) {
      if (item.kind === 'STROKE') {
        this.drawingsLayer.add(
          new this.konva.Line({
            points: item.points,
            stroke: item.color,
            strokeWidth: item.strokeWidth,
            lineCap: 'round',
            lineJoin: 'round',
            tension: 0.35
          })
        );
      } else if (item.kind === 'AREA') {
        const group = this.createAreaShapeGroup(item);
        this.drawingsLayer.add(group);
      }
    }

    this.drawingsLayer.batchDraw();
  }

  private renderTokensLayer(): void {
    this.transformer.nodes([]);
    for (const group of this.tokenGroups.values()) {
      group.destroy();
    }
    this.tokenGroups.clear();

    if (!this.scene) {
      this.tokensLayer.batchDraw();
      return;
    }

    const gridSize = Math.max(16, this.scene.gridSizePx);

    for (const token of this.tokens) {
      if (!this.isTokenVisible(token)) {
        continue;
      }

      const diameter = gridSize * Math.max(1, token.sizeCells);
      const radius = diameter / 2;
      const canDrag = this.toolMode === 'SELECT' && this.canManipulateToken(token);

      const group = new this.konva.Group({
        id: `vtt-token-${token.id}`,
        x: token.x,
        y: token.y,
        rotation: token.rotation,
        draggable: canDrag,
        opacity: token.isHidden ? 0.45 : 1
      });

      const avatarGroup = new this.konva.Group({
        clipFunc: (ctx) => {
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(8, radius - 3), 0, Math.PI * 2, false);
          ctx.closePath();
        }
      });

      const bgCircle = new this.konva.Circle({
        x: 0,
        y: 0,
        radius: Math.max(8, radius - 3),
        fill: '#242424'
      });
      avatarGroup.add(bgCircle);

      const initials = new this.konva.Text({
        x: -radius,
        y: -Math.max(8, radius * 0.28),
        width: diameter,
        align: 'center',
        text: this.extractInitials(token.name),
        fontSize: Math.max(12, Math.round(radius * 0.55)),
        fontStyle: 'bold',
        fill: '#E8E4DC',
        fontFamily: 'Segoe UI, sans-serif'
      });
      avatarGroup.add(initials);

      if (token.imagePath) {
        const safeUrl = this.toSafeImageUrl(token.imagePath);
        this.loadImage(safeUrl, (img) => {
          if (this.destroyed || !this.tokenGroups.has(token.id)) {
            return;
          }
          const imgNode = new this.konva.Image({
            x: -radius,
            y: -radius,
            width: diameter,
            height: diameter,
            image: img
          });
          avatarGroup.add(imgNode);
          initials.visible(false);
          this.tokensLayer.batchDraw();
        });
      }

      group.add(avatarGroup);

      const isSelected = this.selectedTokenId === token.id;
      const ring = new this.konva.Circle({
        name: 'token-ring',
        x: 0,
        y: 0,
        radius: Math.max(8, radius - 2),
        stroke: isSelected ? '#FFFFFF' : token.ringColor || '#C5A15A',
        strokeWidth: isSelected ? 4 : 3
      });
      group.add(ring);

      if (token.hpMax !== null && token.hpMax > 0 && token.hpCurrent !== null) {
        const barWidth = Math.max(36, diameter * 0.85);
        const barHeight = 6;
        const ratio = Math.max(0, Math.min(1, token.hpCurrent / token.hpMax));
        const barY = -radius - 10;

        group.add(
          new this.konva.Rect({
            x: -barWidth / 2,
            y: barY,
            width: barWidth,
            height: barHeight,
            cornerRadius: 3,
            fill: '#141414',
            stroke: '#363636',
            strokeWidth: 1
          })
        );

        group.add(
          new this.konva.Rect({
            x: -barWidth / 2 + 1,
            y: barY + 1,
            width: Math.max(0, (barWidth - 2) * ratio),
            height: barHeight - 2,
            cornerRadius: 2,
            fill: ratio > 0.5 ? '#3FA36C' : ratio > 0.25 ? '#C5A15A' : '#A83232'
          })
        );
      }

      const labelWidth = Math.max(84, diameter + 18);
      const labelGroup = new this.konva.Group({
        x: -labelWidth / 2,
        y: radius + 5
      });

      labelGroup.add(
        new this.konva.Rect({
          width: labelWidth,
          height: 18,
          fill: 'rgba(20, 20, 20, 0.88)',
          stroke: '#363636',
          strokeWidth: 1,
          cornerRadius: 4
        })
      );

      labelGroup.add(
        new this.konva.Text({
          width: labelWidth,
          height: 18,
          padding: 3,
          align: 'center',
          ellipsis: true,
          wrap: 'none',
          text: token.isHidden ? `${token.name} (Oculto)` : token.name,
          fontSize: 11,
          fill: '#E8E4DC',
          fontFamily: 'Segoe UI, sans-serif'
        })
      );

      group.add(labelGroup);

      group.on('mousedown', (event) => {
        if (this.toolMode !== 'SELECT' || event.evt.button !== 0 || this.spacePressed) {
          return;
        }
        event.cancelBubble = true;
        this.selectedTokenId = token.id;
        this.syncTransformerSelection();
        this.renderTokensSelectionState();
        this.callbacks.onTokenSelected?.(token.id);
      });

      group.on('dragend', () => {
        if (!this.scene) {
          return;
        }
        const snapped = this.snapPosition(group.x(), group.y(), token.sizeCells);
        group.position(snapped);
        token.x = snapped.x;
        token.y = snapped.y;
        this.tokensLayer.batchDraw();
        this.callbacks.onTokenMoved?.(token.id, snapped.x, snapped.y);
      });

      group.on('transformend', () => {
        if (!this.scene) {
          return;
        }
        const avgScale = Math.max(0.25, (Math.abs(group.scaleX()) + Math.abs(group.scaleY())) / 2);
        const nextSizeCells = Math.max(1, Math.min(4, Math.round(token.sizeCells * avgScale)));
        const nextRotation = Number((((group.rotation() % 360) + 360) % 360).toFixed(1));
        const snapped = this.snapPosition(group.x(), group.y(), nextSizeCells);

        group.scale({ x: 1, y: 1 });
        token.x = snapped.x;
        token.y = snapped.y;
        token.rotation = nextRotation;
        token.sizeCells = nextSizeCells;

        this.renderTokensLayer();
        this.callbacks.onTokenTransformed?.(
          token.id,
          snapped.x,
          snapped.y,
          nextRotation,
          nextSizeCells
        );
      });

      this.tokenGroups.set(token.id, group);
      this.tokensLayer.add(group);
    }

    this.transformer.moveToTop();
    this.syncTransformerSelection();
    this.tokensLayer.batchDraw();
  }

  private renderTokensSelectionState(): void {
    for (const [tokenId, group] of this.tokenGroups.entries()) {
      const token = this.tokens.find((t) => t.id === tokenId);
      const ring = group.findOne<KonvaNS.Circle>('.token-ring');
      if (ring && token) {
        const isSelected = tokenId === this.selectedTokenId;
        ring.stroke(isSelected ? '#FFFFFF' : token.ringColor || '#C5A15A');
        ring.strokeWidth(isSelected ? 4 : 3);
      }
    }
    this.tokensLayer.batchDraw();
  }

  private syncTransformerSelection(): void {
    if (this.toolMode !== 'SELECT' || this.selectedTokenId === null) {
      this.transformer.nodes([]);
      this.tokensLayer.batchDraw();
      return;
    }

    const token = this.tokens.find((t) => t.id === this.selectedTokenId);
    const group = this.tokenGroups.get(this.selectedTokenId);
    if (!token || !group || !this.canManipulateToken(token)) {
      this.transformer.nodes([]);
      this.tokensLayer.batchDraw();
      return;
    }

    this.transformer.resizeEnabled(this.userRole === 'DM');
    this.transformer.nodes([group]);
    this.transformer.moveToTop();
    this.tokensLayer.batchDraw();
  }

  private renderFogLayer(): void {
    this.fogLayer.destroyChildren();
    if (!this.scene || !this.scene.fogEnabled || this.fogAllRevealed) {
      this.fogLayer.visible(false);
      this.fogLayer.batchDraw();
      return;
    }

    this.fogLayer.visible(true);
    this.fogLayer.opacity(this.userRole === 'DM' ? 0.55 : 0.95);

    const width = Math.max(100, this.scene.mapWidth);
    const height = Math.max(100, this.scene.mapHeight);

    this.fogLayer.add(
      new this.konva.Rect({
        x: 0,
        y: 0,
        width,
        height,
        fill: '#0A0A0A'
      })
    );

    for (const op of this.fogOperations) {
      const composite = op.mode === 'REVEAL' ? 'destination-out' : 'source-over';
      if (op.kind === 'STROKE') {
        this.fogLayer.add(
          new this.konva.Line({
            points: op.points,
            stroke: '#0A0A0A',
            strokeWidth: op.radius * 2,
            lineCap: 'round',
            lineJoin: 'round',
            globalCompositeOperation: composite
          })
        );
      } else if (op.kind === 'RECT') {
        this.fogLayer.add(
          new this.konva.Rect({
            x: op.x,
            y: op.y,
            width: op.width,
            height: op.height,
            fill: '#0A0A0A',
            globalCompositeOperation: composite
          })
        );
      }
    }

    this.fogLayer.batchDraw();
  }

  private updateRulerPreview(
    group: KonvaNS.Group,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): void {
    group.destroyChildren();
    const gridSize = Math.max(16, this.scene?.gridSizePx ?? 64);
    const cellFt = Math.max(1, this.scene?.cellDistanceFt ?? 5);
    const distPx = Math.hypot(x2 - x1, y2 - y1);
    const distFt = Math.round((distPx / gridSize) * cellFt);
    const distMeters = ((distFt / 5) * 1.5).toFixed(1).replace('.', ',');

    group.add(
      new this.konva.Line({
        points: [x1, y1, x2, y2],
        stroke: '#C5A15A',
        strokeWidth: 3,
        dash: [8, 5],
        lineCap: 'round'
      })
    );
    group.add(new this.konva.Circle({ x: x1, y: y1, radius: 5, fill: '#C5A15A' }));
    group.add(new this.konva.Circle({ x: x2, y: y2, radius: 5, fill: '#E8E4DC' }));

    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2 - 22;
    const labelText = `${distFt} ft (${distMeters} m)`;
    const badgeWidth = Math.max(106, labelText.length * 7.2 + 16);

    group.add(
      new this.konva.Rect({
        x: midX - badgeWidth / 2,
        y: midY,
        width: badgeWidth,
        height: 22,
        fill: '#141414',
        stroke: '#C5A15A',
        strokeWidth: 1.5,
        cornerRadius: 6
      })
    );
    group.add(
      new this.konva.Text({
        x: midX - badgeWidth / 2,
        y: midY + 4,
        width: badgeWidth,
        align: 'center',
        text: labelText,
        fontSize: 12,
        fontStyle: 'bold',
        fill: '#E8E4DC',
        fontFamily: 'Segoe UI, sans-serif'
      })
    );

    this.drawingsLayer.batchDraw();
  }

  private updateAreaPreview(
    group: KonvaNS.Group,
    originX: number,
    originY: number,
    cursorX: number,
    cursorY: number
  ): void {
    group.destroyChildren();
    const item = this.buildAreaItem(originX, originY, cursorX, cursorY);
    group.add(this.createAreaShapeGroup(item));
    this.drawingsLayer.batchDraw();
  }

  private buildAreaItem(
    originX: number,
    originY: number,
    endX: number,
    endY: number
  ): Extract<StoredDrawingItem, { kind: 'AREA' }> {
    const gridSize = Math.max(16, this.scene?.gridSizePx ?? 64);
    const cellFt = Math.max(1, this.scene?.cellDistanceFt ?? 5);
    const draggedPx = Math.hypot(endX - originX, endY - originY);
    const configuredPx = (Math.max(5, this.areaConfig.sizeFt) / cellFt) * gridSize;
    const radiusPx = draggedPx >= 12 ? Math.round(draggedPx) : Math.round(configuredPx);
    const computedFt = Math.max(cellFt, Math.round((radiusPx / gridSize) * cellFt));
    const angleDeg = (Math.atan2(endY - originY, endX - originX) * 180) / Math.PI;

    return {
      kind: 'AREA',
      shape: this.areaConfig.shape,
      x: Math.round(originX),
      y: Math.round(originY),
      angleDeg: Number.isFinite(angleDeg) ? Number(angleDeg.toFixed(1)) : 0,
      radiusPx,
      color: this.areaConfig.color || '#C5A15A',
      label: `${computedFt} ft`
    };
  }

  private createAreaShapeGroup(item: Extract<StoredDrawingItem, { kind: 'AREA' }>): KonvaNS.Group {
    const group = new this.konva.Group({
      x: item.x,
      y: item.y
    });
    const fill = this.hexToRgba(item.color, 0.22);
    const gridSize = Math.max(16, this.scene?.gridSizePx ?? 64);

    if (item.shape === 'CIRCLE') {
      group.add(
        new this.konva.Circle({
          radius: item.radiusPx,
          fill,
          stroke: item.color,
          strokeWidth: 2
        })
      );
    } else if (item.shape === 'CUBE') {
      const side = item.radiusPx;
      group.add(
        new this.konva.Rect({
          x: -side / 2,
          y: -side / 2,
          width: side,
          height: side,
          fill,
          stroke: item.color,
          strokeWidth: 2
        })
      );
    } else if (item.shape === 'CONE') {
      group.add(
        new this.konva.Wedge({
          radius: item.radiusPx,
          angle: 53,
          rotation: item.angleDeg - 26.5,
          fill,
          stroke: item.color,
          strokeWidth: 2
        })
      );
    } else if (item.shape === 'LINE') {
      const lineGroup = new this.konva.Group({ rotation: item.angleDeg });
      lineGroup.add(
        new this.konva.Rect({
          x: 0,
          y: -gridSize / 4,
          width: item.radiusPx,
          height: gridSize / 2,
          fill,
          stroke: item.color,
          strokeWidth: 2
        })
      );
      group.add(lineGroup);
    }

    group.add(
      new this.konva.Text({
        x: -36,
        y: -8,
        width: 72,
        align: 'center',
        text: item.label,
        fontSize: 12,
        fontStyle: 'bold',
        fill: '#E8E4DC',
        fontFamily: 'Segoe UI, sans-serif'
      })
    );

    return group;
  }

  private spawnPingAnimation(x: number, y: number): void {
    const ring = new this.konva.Circle({
      x,
      y,
      radius: 8,
      stroke: '#C5A15A',
      strokeWidth: 3.5,
      opacity: 0.95
    });
    const dot = new this.konva.Circle({
      x,
      y,
      radius: 5,
      fill: '#C5A15A',
      opacity: 0.95
    });
    this.drawingsLayer.add(ring, dot);
    this.drawingsLayer.batchDraw();

    const ringTween = new this.konva.Tween({
      node: ring,
      radius: 72,
      opacity: 0,
      strokeWidth: 1,
      duration: 0.9,
      easing: this.konva.Easings.EaseOut,
      onFinish: () => {
        this.activePingTweens.delete(ringTween);
        ring.destroy();
        this.drawingsLayer.batchDraw();
      }
    });

    const dotTween = new this.konva.Tween({
      node: dot,
      opacity: 0,
      duration: 0.9,
      onFinish: () => {
        this.activePingTweens.delete(dotTween);
        dot.destroy();
        this.drawingsLayer.batchDraw();
      }
    });

    this.activePingTweens.add(ringTween);
    this.activePingTweens.add(dotTween);
    ringTween.play();
    dotTween.play();
  }

  private snapPosition(x: number, y: number, sizeCells: number): { x: number; y: number } {
    if (!this.scene || !this.scene.snapToGrid || this.scene.gridType === 'NONE') {
      return { x: Math.round(x), y: Math.round(y) };
    }

    const gridSize = Math.max(16, this.scene.gridSizePx);

    if (this.scene.gridType === 'SQUARE') {
      if (sizeCells % 2 === 1) {
        const half = gridSize / 2;
        return {
          x: Math.round((x - half) / gridSize) * gridSize + half,
          y: Math.round((y - half) / gridSize) * gridSize + half
        };
      }
      return {
        x: Math.round(x / gridSize) * gridSize,
        y: Math.round(y / gridSize) * gridSize
      };
    }

    // HEX snap ao centro do hexágono mais próximo
    const radius = gridSize / 2;
    const hexW = Math.sqrt(3) * radius;
    const rowStep = 1.5 * radius;
    const row = Math.round(y / rowStep);
    const offsetX = row % 2 === 1 ? hexW / 2 : 0;
    const col = Math.round((x - offsetX) / hexW);
    return {
      x: Number((col * hexW + offsetX).toFixed(1)),
      y: Number((row * rowStep).toFixed(1))
    };
  }

  private zoomAtPoint(nextScale: number, pointer: { x: number; y: number }): void {
    const clampedScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextScale));
    const oldScale = this.stage.scaleX();
    const mousePointTo = {
      x: (pointer.x - this.stage.x()) / oldScale,
      y: (pointer.y - this.stage.y()) / oldScale
    };

    const newPos = {
      x: pointer.x - mousePointTo.x * clampedScale,
      y: pointer.y - mousePointTo.y * clampedScale
    };

    this.stage.scale({ x: clampedScale, y: clampedScale });
    this.stage.position(newPos);
    this.stage.batchDraw();
    this.notifyZoom();
  }

  private getWorldPointerPosition(): { x: number; y: number } | null {
    const pointer = this.stage.getPointerPosition();
    if (!pointer) {
      return null;
    }
    const transform = this.stage.getAbsoluteTransform().copy().invert();
    return transform.point(pointer);
  }

  private isTokenVisible(token: VttTokenDTO): boolean {
    if (this.userRole === 'DM') {
      return true;
    }
    return !token.isHidden;
  }

  private canManipulateToken(token: VttTokenDTO): boolean {
    if (this.callbacks.canEditToken) {
      return this.callbacks.canEditToken(token);
    }
    return this.userRole === 'DM';
  }

  private loadImage(url: string, onLoad: (image: HTMLImageElement) => void): void {
    const cached = this.imageCache.get(url);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      onLoad(cached);
      return;
    }

    const image = new Image();
    image.onload = () => {
      if (this.destroyed) {
        return;
      }
      this.imageCache.set(url, image);
      onLoad(image);
    };
    image.onerror = () => {
      // Falha silenciosa mantendo o fallback visual (fundo / iniciais do token)
    };
    image.src = url;
  }

  private toSafeImageUrl(rawPath: string): string {
    const trimmed = rawPath.trim();
    if (/^vtt-asset:\/\//i.test(trimmed)) {
      return trimmed;
    }
    if (/^https?:\/\//i.test(trimmed) || /^file:\/\//i.test(trimmed)) {
      return trimmed;
    }
    const normalized = trimmed.replace(/\\/g, '/');
    const assetMatch = normalized.match(/(?:^|\/)vtt-assets\/((?:maps|tokens)\/[^?#]+)$/i);
    if (assetMatch) {
      const rel = assetMatch[1]
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
      return `vtt-asset://${rel}`;
    }
    const encoded = encodeURI(normalized).replace(/#/g, '%23').replace(/\?/g, '%3F');
    return normalized.startsWith('/') ? `file://${encoded}` : `file:///${encoded}`;
  }

  private parseJsonArray<T>(rawJson: string | null): T[] {
    if (!rawJson) {
      return [];
    }
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }

  private parseFogState(rawJson: string | null): void {
    this.fogAllRevealed = false;
    this.fogOperations = [];
    if (!rawJson) {
      return;
    }
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      if (Array.isArray(parsed)) {
        this.fogOperations = parsed as StoredFogOperation[];
      } else if (typeof parsed === 'object' && parsed !== null) {
        const state = parsed as { allRevealed?: unknown; ops?: unknown };
        this.fogAllRevealed = state.allRevealed === true;
        this.fogOperations = Array.isArray(state.ops)
          ? (state.ops as StoredFogOperation[])
          : [];
      }
    } catch {
      this.fogOperations = [];
    }
  }

  private emitDrawingsChanged(): void {
    const json = this.drawings.length > 0 ? JSON.stringify(this.drawings) : null;
    this.callbacks.onDrawingsChanged?.(json);
  }

  private emitFogChanged(): void {
    if (!this.fogAllRevealed && this.fogOperations.length === 0) {
      this.callbacks.onFogChanged?.(null);
      return;
    }
    const json = JSON.stringify({
      allRevealed: this.fogAllRevealed,
      ops: this.fogOperations
    });
    this.callbacks.onFogChanged?.(json);
  }

  private notifyZoom(): void {
    this.callbacks.onZoomChanged?.(this.getZoomPercent());
  }

  private updateCursor(): void {
    if (this.isPanning) {
      this.container.style.cursor = 'grabbing';
      return;
    }
    if (this.spacePressed || this.toolMode === 'PAN') {
      this.container.style.cursor = 'grab';
      return;
    }
    if (
      this.toolMode === 'RULER' ||
      this.toolMode === 'DRAW' ||
      this.toolMode === 'AREA' ||
      this.toolMode === 'FOG_REVEAL' ||
      this.toolMode === 'FOG_HIDE' ||
      this.toolMode === 'PING'
    ) {
      this.container.style.cursor = 'crosshair';
      return;
    }
    this.container.style.cursor = 'default';
  }

  private extractInitials(name: string): string {
    const parts = name
      .trim()
      .split(/\s+/)
      .filter((part) => part.length > 0);
    if (parts.length === 0) {
      return '?';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  private hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return `rgba(197, 161, 90, ${alpha})`;
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
  }
}
