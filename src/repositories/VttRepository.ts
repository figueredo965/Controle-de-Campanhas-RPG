import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  VttGridType,
  VttSceneDTO,
  VttSceneInput,
  VttSceneUpdateInput,
  VttTokenDTO,
  VttTokenInput,
  VttTokenType,
  VttTokenUpdateInput
} from '../shared/types';
import { BaseRepository } from './BaseRepository';

interface VttSceneRow extends RowDataPacket {
  id: number;
  campaign_id: number;
  name: string;
  map_image_path: string | null;
  map_width: number;
  map_height: number;
  grid_type: VttGridType;
  grid_size_px: number;
  grid_color: string;
  grid_opacity: number | string;
  snap_to_grid: number | boolean;
  cell_distance_ft: number;
  fog_enabled: number | boolean;
  fog_data_json: string | null;
  drawings_json: string | null;
  is_active: number | boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

interface VttTokenRow extends RowDataPacket {
  id: number;
  scene_id: number;
  name: string;
  token_type: VttTokenType;
  reference_id: number | null;
  image_path: string | null;
  x: number | string;
  y: number | string;
  size_cells: number;
  rotation: number | string;
  ring_color: string;
  is_hidden: number | boolean;
  hp_current: number | null;
  hp_max: number | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const SCENE_COLUMNS = `
  id,
  campaign_id,
  name,
  map_image_path,
  map_width,
  map_height,
  grid_type,
  grid_size_px,
  grid_color,
  grid_opacity,
  snap_to_grid,
  cell_distance_ft,
  fog_enabled,
  fog_data_json,
  drawings_json,
  is_active,
  created_at,
  updated_at
`;

const TOKEN_COLUMNS = `
  id,
  scene_id,
  name,
  token_type,
  reference_id,
  image_path,
  x,
  y,
  size_cells,
  rotation,
  ring_color,
  is_hidden,
  hp_current,
  hp_max,
  created_at,
  updated_at
`;

/**
 * Repositório parametrizado para cenas/mapas (`vtt_scenes`) e tokens (`vtt_tokens`) do Tabletop VTT.
 */
export class VttRepository extends BaseRepository {
  private mapSceneRow(row: VttSceneRow): VttSceneDTO {
    return {
      id: this.toNumber(row.id),
      campaignId: this.toNumber(row.campaign_id),
      name: row.name,
      mapImagePath: row.map_image_path ?? null,
      mapWidth: this.toNumber(row.map_width, 1920),
      mapHeight: this.toNumber(row.map_height, 1080),
      gridType: this.normalizeGridType(row.grid_type),
      gridSizePx: this.toNumber(row.grid_size_px, 64),
      gridColor: row.grid_color || '#C5A15A',
      gridOpacity: this.toNumber(row.grid_opacity, 0.35),
      snapToGrid: this.toBoolean(row.snap_to_grid),
      cellDistanceFt: this.toNumber(row.cell_distance_ft, 5),
      fogEnabled: this.toBoolean(row.fog_enabled),
      fogDataJson: row.fog_data_json ?? null,
      drawingsJson: row.drawings_json ?? null,
      isActive: this.toBoolean(row.is_active),
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at)
    };
  }

  private mapTokenRow(row: VttTokenRow): VttTokenDTO {
    return {
      id: this.toNumber(row.id),
      sceneId: this.toNumber(row.scene_id),
      name: row.name,
      tokenType: this.normalizeTokenType(row.token_type),
      referenceId: row.reference_id === null || row.reference_id === undefined ? null : this.toNumber(row.reference_id),
      imagePath: row.image_path ?? null,
      x: this.toNumber(row.x, 128),
      y: this.toNumber(row.y, 128),
      sizeCells: this.toNumber(row.size_cells, 1),
      rotation: this.toNumber(row.rotation, 0),
      ringColor: row.ring_color || '#C5A15A',
      isHidden: this.toBoolean(row.is_hidden),
      hpCurrent: row.hp_current === null || row.hp_current === undefined ? null : this.toNumber(row.hp_current),
      hpMax: row.hp_max === null || row.hp_max === undefined ? null : this.toNumber(row.hp_max),
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at)
    };
  }

  private normalizeGridType(value: string): VttGridType {
    if (value === 'HEX' || value === 'NONE') {
      return value;
    }
    return 'SQUARE';
  }

  private normalizeTokenType(value: string): VttTokenType {
    if (value === 'CHARACTER' || value === 'MONSTER' || value === 'NPC') {
      return value;
    }
    return 'PROP';
  }

  public async findScenesByCampaign(campaignId: number): Promise<VttSceneDTO[]> {
    const rows = await this.db.query<VttSceneRow>(
      `SELECT ${SCENE_COLUMNS}
       FROM vtt_scenes
       WHERE campaign_id = ?
       ORDER BY is_active DESC, id ASC`,
      [campaignId]
    );

    return rows.map((row) => this.mapSceneRow(row));
  }

  public async findSceneById(id: number): Promise<VttSceneDTO | null> {
    const rows = await this.db.query<VttSceneRow>(
      `SELECT ${SCENE_COLUMNS}
       FROM vtt_scenes
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapSceneRow(rows[0]);
  }

  public async createScene(input: VttSceneInput): Promise<VttSceneDTO> {
    const insertedId = await this.db.withTransaction(async (connection) => {
      const [countRows] = await connection.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM vtt_scenes WHERE campaign_id = ?`,
        [input.campaignId]
      );
      const existingCount = Number(countRows[0]?.total ?? 0);
      const shouldActivate = input.isActive === true || existingCount === 0;

      if (shouldActivate) {
        await connection.execute(
          `UPDATE vtt_scenes SET is_active = 0 WHERE campaign_id = ?`,
          [input.campaignId]
        );
      }

      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO vtt_scenes (
           campaign_id,
           name,
           map_image_path,
           map_width,
           map_height,
           grid_type,
           grid_size_px,
           grid_color,
           grid_opacity,
           snap_to_grid,
           cell_distance_ft,
           fog_enabled,
           fog_data_json,
           drawings_json,
           is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.campaignId,
          input.name,
          input.mapImagePath ?? null,
          input.mapWidth ?? 1920,
          input.mapHeight ?? 1080,
          input.gridType ?? 'SQUARE',
          input.gridSizePx ?? 64,
          input.gridColor ?? '#C5A15A',
          input.gridOpacity ?? 0.35,
          input.snapToGrid === false ? 0 : 1,
          input.cellDistanceFt ?? 5,
          input.fogEnabled === true ? 1 : 0,
          input.fogDataJson ?? null,
          input.drawingsJson ?? null,
          shouldActivate ? 1 : 0
        ]
      );

      return result.insertId;
    });

    const created = await this.findSceneById(insertedId);
    if (!created) {
      throw new Error('Falha ao recuperar cena VTT recém-criada.');
    }
    return created;
  }

  public async updateScene(id: number, input: VttSceneUpdateInput): Promise<VttSceneDTO | null> {
    const existing = await this.findSceneById(id);
    if (!existing) {
      return null;
    }

    const nextActive = input.isActive !== undefined ? input.isActive : existing.isActive;

    await this.db.withTransaction(async (connection) => {
      if (input.isActive === true) {
        await connection.execute(
          `UPDATE vtt_scenes SET is_active = 0 WHERE campaign_id = ? AND id <> ?`,
          [existing.campaignId, id]
        );
      }

      await connection.execute(
        `UPDATE vtt_scenes
         SET
           name = ?,
           map_image_path = ?,
           map_width = ?,
           map_height = ?,
           grid_type = ?,
           grid_size_px = ?,
           grid_color = ?,
           grid_opacity = ?,
           snap_to_grid = ?,
           cell_distance_ft = ?,
           fog_enabled = ?,
           fog_data_json = ?,
           drawings_json = ?,
           is_active = ?
         WHERE id = ?`,
        [
          input.name !== undefined ? input.name : existing.name,
          input.mapImagePath !== undefined ? input.mapImagePath : existing.mapImagePath,
          input.mapWidth !== undefined ? input.mapWidth : existing.mapWidth,
          input.mapHeight !== undefined ? input.mapHeight : existing.mapHeight,
          input.gridType !== undefined ? input.gridType : existing.gridType,
          input.gridSizePx !== undefined ? input.gridSizePx : existing.gridSizePx,
          input.gridColor !== undefined ? input.gridColor : existing.gridColor,
          input.gridOpacity !== undefined ? input.gridOpacity : existing.gridOpacity,
          (input.snapToGrid !== undefined ? input.snapToGrid : existing.snapToGrid) ? 1 : 0,
          input.cellDistanceFt !== undefined ? input.cellDistanceFt : existing.cellDistanceFt,
          (input.fogEnabled !== undefined ? input.fogEnabled : existing.fogEnabled) ? 1 : 0,
          input.fogDataJson !== undefined ? input.fogDataJson : existing.fogDataJson,
          input.drawingsJson !== undefined ? input.drawingsJson : existing.drawingsJson,
          nextActive ? 1 : 0,
          id
        ]
      );
    });

    return this.findSceneById(id);
  }

  public async setActiveScene(campaignId: number, sceneId: number): Promise<VttSceneDTO | null> {
    const target = await this.findSceneById(sceneId);
    if (!target || target.campaignId !== campaignId) {
      return null;
    }

    await this.db.withTransaction(async (connection) => {
      await connection.execute(
        `UPDATE vtt_scenes SET is_active = 0 WHERE campaign_id = ?`,
        [campaignId]
      );
      await connection.execute(
        `UPDATE vtt_scenes SET is_active = 1 WHERE id = ? AND campaign_id = ?`,
        [sceneId, campaignId]
      );
    });

    return this.findSceneById(sceneId);
  }

  public async deleteScene(id: number): Promise<boolean> {
    const existing = await this.findSceneById(id);
    if (!existing) {
      return false;
    }

    const deleted = await this.db.withTransaction(async (connection) => {
      const [result] = await connection.execute<ResultSetHeader>(
        `DELETE FROM vtt_scenes WHERE id = ?`,
        [id]
      );

      if (result.affectedRows > 0 && existing.isActive) {
        const [remaining] = await connection.execute<RowDataPacket[]>(
          `SELECT id FROM vtt_scenes WHERE campaign_id = ? ORDER BY id ASC LIMIT 1`,
          [existing.campaignId]
        );
        if (remaining.length > 0) {
          await connection.execute(
            `UPDATE vtt_scenes SET is_active = 1 WHERE id = ?`,
            [Number(remaining[0].id)]
          );
        }
      }

      return result.affectedRows > 0;
    });

    return deleted;
  }

  public async findTokensByScene(sceneId: number, includeHidden = true): Promise<VttTokenDTO[]> {
    const rows = await this.db.query<VttTokenRow>(
      `SELECT ${TOKEN_COLUMNS}
       FROM vtt_tokens
       WHERE scene_id = ?
         ${includeHidden ? '' : 'AND is_hidden = 0'}
       ORDER BY id ASC`,
      [sceneId]
    );

    return rows.map((row) => this.mapTokenRow(row));
  }

  public async findTokenById(id: number): Promise<VttTokenDTO | null> {
    const rows = await this.db.query<VttTokenRow>(
      `SELECT ${TOKEN_COLUMNS}
       FROM vtt_tokens
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return null;
    }
    return this.mapTokenRow(rows[0]);
  }

  public async createToken(input: VttTokenInput): Promise<VttTokenDTO> {
    const result = await this.db.execute(
      `INSERT INTO vtt_tokens (
         scene_id,
         name,
         token_type,
         reference_id,
         image_path,
         x,
         y,
         size_cells,
         rotation,
         ring_color,
         is_hidden,
         hp_current,
         hp_max
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.sceneId,
        input.name,
        input.tokenType ?? 'PROP',
        input.referenceId ?? null,
        input.imagePath ?? null,
        input.x ?? 128,
        input.y ?? 128,
        input.sizeCells ?? 1,
        input.rotation ?? 0,
        input.ringColor ?? '#C5A15A',
        input.isHidden === true ? 1 : 0,
        input.hpCurrent ?? null,
        input.hpMax ?? null
      ]
    );

    const created = await this.findTokenById(result.insertId);
    if (!created) {
      throw new Error('Falha ao recuperar token VTT recém-criado.');
    }
    return created;
  }

  public async updateToken(id: number, input: VttTokenUpdateInput): Promise<VttTokenDTO | null> {
    const existing = await this.findTokenById(id);
    if (!existing) {
      return null;
    }

    await this.db.execute(
      `UPDATE vtt_tokens
       SET
         name = ?,
         token_type = ?,
         reference_id = ?,
         image_path = ?,
         x = ?,
         y = ?,
         size_cells = ?,
         rotation = ?,
         ring_color = ?,
         is_hidden = ?,
         hp_current = ?,
         hp_max = ?
       WHERE id = ?`,
      [
        input.name !== undefined ? input.name : existing.name,
        input.tokenType !== undefined ? input.tokenType : existing.tokenType,
        input.referenceId !== undefined ? input.referenceId : existing.referenceId,
        input.imagePath !== undefined ? input.imagePath : existing.imagePath,
        input.x !== undefined ? input.x : existing.x,
        input.y !== undefined ? input.y : existing.y,
        input.sizeCells !== undefined ? input.sizeCells : existing.sizeCells,
        input.rotation !== undefined ? input.rotation : existing.rotation,
        input.ringColor !== undefined ? input.ringColor : existing.ringColor,
        (input.isHidden !== undefined ? input.isHidden : existing.isHidden) ? 1 : 0,
        input.hpCurrent !== undefined ? input.hpCurrent : existing.hpCurrent,
        input.hpMax !== undefined ? input.hpMax : existing.hpMax,
        id
      ]
    );

    return this.findTokenById(id);
  }

  public async deleteToken(id: number): Promise<boolean> {
    const result = await this.db.execute(
      `DELETE FROM vtt_tokens WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }
}
