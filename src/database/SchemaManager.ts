import { RowDataPacket } from 'mysql2/promise';
import { DatabaseConnection } from './DatabaseConnection';

interface TableDefinition {
  name: string;
  ddl: string;
}

/**
 * Responsible for idempotent initialization of the normalized relational MySQL schema.
 * Creates 12 InnoDB tables with foreign keys and indexes.
 */
export class SchemaManager {
  private readonly db: DatabaseConnection;

  private static readonly TABLES: readonly TableDefinition[] = [
    {
      name: 'schema_migrations',
      ddl: `
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version VARCHAR(64) NOT NULL,
          description VARCHAR(255) NOT NULL,
          applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (version)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'users',
      ddl: `
        CREATE TABLE IF NOT EXISTS users (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          username VARCHAR(60) NOT NULL,
          email VARCHAR(160) NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          role ENUM('DM', 'PLAYER') NOT NULL DEFAULT 'DM',
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_users_username (username),
          UNIQUE KEY uq_users_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'system_schemas',
      ddl: `
        CREATE TABLE IF NOT EXISTS system_schemas (
          id VARCHAR(80) NOT NULL,
          user_id INT UNSIGNED NULL,
          name VARCHAR(120) NOT NULL,
          version VARCHAR(40) NOT NULL DEFAULT '1.0',
          attributes_json LONGTEXT NOT NULL,
          saving_throws_json LONGTEXT NOT NULL,
          skills_json LONGTEXT NOT NULL,
          resources_json LONGTEXT NOT NULL,
          formulas_json LONGTEXT NOT NULL,
          is_built_in TINYINT(1) NOT NULL DEFAULT 0,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_system_schemas_user_id (user_id),
          CONSTRAINT fk_system_schemas_user
            FOREIGN KEY (user_id) REFERENCES users(id)
            ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'campaigns',
      ddl: `
        CREATE TABLE IF NOT EXISTS campaigns (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          user_id INT UNSIGNED NOT NULL,
          name VARCHAR(150) NOT NULL,
          description TEXT NOT NULL,
          system_id VARCHAR(80) NULL,
          system_version VARCHAR(60) NOT NULL DEFAULT 'D&D 5e',
          status ENUM('PLANEJAMENTO', 'ATIVA', 'PAUSADA', 'CONCLUIDA') NOT NULL DEFAULT 'PLANEJAMENTO',
          next_session_at DATETIME NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_campaigns_user_id (user_id),
          INDEX idx_campaigns_status (status),
          CONSTRAINT fk_campaigns_user
            FOREIGN KEY (user_id) REFERENCES users(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'players',
      ddl: `
        CREATE TABLE IF NOT EXISTS players (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          user_id INT UNSIGNED NULL,
          name VARCHAR(120) NOT NULL,
          whatsapp_phone VARCHAR(30) NOT NULL DEFAULT '',
          callmebot_apikey VARCHAR(64) NULL,
          email VARCHAR(160) NOT NULL DEFAULT '',
          notes TEXT NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_players_user_id (user_id),
          INDEX idx_players_name (name),
          CONSTRAINT fk_players_user
            FOREIGN KEY (user_id) REFERENCES users(id)
            ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'campaign_players',
      ddl: `
        CREATE TABLE IF NOT EXISTS campaign_players (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          campaign_id INT UNSIGNED NOT NULL,
          player_id INT UNSIGNED NOT NULL,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_camp_player (campaign_id, player_id),
          INDEX idx_campaign_players_player_id (player_id),
          CONSTRAINT fk_campaign_players_campaign
            FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_campaign_players_player
            FOREIGN KEY (player_id) REFERENCES players(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'characters',
      ddl: `
        CREATE TABLE IF NOT EXISTS characters (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          campaign_id INT UNSIGNED NOT NULL,
          player_id INT UNSIGNED NOT NULL,
          name VARCHAR(120) NOT NULL,
          race VARCHAR(80) NOT NULL,
          character_class VARCHAR(80) NOT NULL,
          level INT UNSIGNED NOT NULL DEFAULT 1,
          hp_current INT NOT NULL DEFAULT 10,
          hp_max INT NOT NULL DEFAULT 10,
          armor_class INT NOT NULL DEFAULT 10,
          strength INT NOT NULL DEFAULT 10,
          dexterity INT NOT NULL DEFAULT 10,
          constitution INT NOT NULL DEFAULT 10,
          intelligence INT NOT NULL DEFAULT 10,
          wisdom INT NOT NULL DEFAULT 10,
          charisma INT NOT NULL DEFAULT 10,
          xp INT UNSIGNED NOT NULL DEFAULT 0,
          notes TEXT NOT NULL,
          character_type ENUM('pc', 'npc') NOT NULL DEFAULT 'pc',
          race_species VARCHAR(100) NULL,
          subrace VARCHAR(100) NULL,
          creature_type VARCHAR(80) NOT NULL DEFAULT 'Humanoide',
          classes_json LONGTEXT NULL,
          background_ascendant VARCHAR(120) NULL,
          alignment VARCHAR(80) NULL,
          inspiration TINYINT(1) NOT NULL DEFAULT 0,
          hp_temp INT NOT NULL DEFAULT 0,
          hit_dice_total INT NOT NULL DEFAULT 1,
          hit_dice_current INT NOT NULL DEFAULT 1,
          hit_die_type VARCHAR(10) NOT NULL DEFAULT 'd8',
          death_saves_success TINYINT UNSIGNED NOT NULL DEFAULT 0,
          death_saves_fail TINYINT UNSIGNED NOT NULL DEFAULT 0,
          damage_resistances_json LONGTEXT NULL,
          initiative_bonus INT NOT NULL DEFAULT 0,
          speed VARCHAR(60) NOT NULL DEFAULT '9 m (30 ft)',
          passive_perception INT NULL,
          roll_visibility ENUM('public', 'gm') NOT NULL DEFAULT 'public',
          roll_mode ENUM('advantage', 'normal', 'disadvantage') NOT NULL DEFAULT 'normal',
          attributes_json LONGTEXT NULL,
          saving_throws_json LONGTEXT NULL,
          skills_json LONGTEXT NULL,
          proficiencies_languages_json LONGTEXT NULL,
          attacks_spells_json LONGTEXT NULL,
          global_damage_modifiers_json LONGTEXT NULL,
          features_resources_json LONGTEXT NULL,
          personality_traits TEXT NULL,
          ideals TEXT NULL,
          bonds TEXT NULL,
          flaws TEXT NULL,
          quests_tasks_json LONGTEXT NULL,
          custom_tabs_json LONGTEXT NULL,
          lore LONGTEXT NULL,
          titles_json LONGTEXT NULL,
          gallery LONGTEXT NULL,
          relationships LONGTEXT NULL,
          visibility ENUM('private_gm', 'shared_players') NOT NULL DEFAULT 'shared_players',
          coins_json TEXT NULL,
          carry_multiplier DECIMAL(4, 2) NOT NULL DEFAULT 1.00,
          spells_json LONGTEXT NULL,
          spell_slots_json TEXT NULL,
          spellcasting_ability VARCHAR(20) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_characters_campaign_id (campaign_id),
          INDEX idx_characters_player_id (player_id),
          CONSTRAINT fk_characters_campaign
            FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_characters_player
            FOREIGN KEY (player_id) REFERENCES players(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'character_items',
      ddl: `
        CREATE TABLE IF NOT EXISTS character_items (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          character_id INT UNSIGNED NOT NULL,
          name VARCHAR(150) NOT NULL,
          quantity INT UNSIGNED NOT NULL DEFAULT 1,
          weight DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
          category VARCHAR(80) NOT NULL DEFAULT 'Equipamento',
          description TEXT NOT NULL,
          equipped TINYINT(1) NOT NULL DEFAULT 0,
          armor_ac INT NULL,
          PRIMARY KEY (id),
          INDEX idx_character_items_character_id (character_id),
          CONSTRAINT fk_character_items_character
            FOREIGN KEY (character_id) REFERENCES characters(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'sessions',
      ddl: `
        CREATE TABLE IF NOT EXISTS sessions (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          campaign_id INT UNSIGNED NOT NULL,
          session_number INT UNSIGNED NOT NULL,
          status ENUM('AGENDADA', 'CONCLUIDA') NOT NULL DEFAULT 'CONCLUIDA',
          session_date DATETIME NOT NULL,
          summary TEXT NOT NULL,
          xp_distributed INT UNSIGNED NOT NULL DEFAULT 0,
          next_session_date DATETIME NULL,
          reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
          roll_history_json LONGTEXT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_sessions_campaign_number (campaign_id, session_number),
          INDEX idx_sessions_campaign_id (campaign_id),
          INDEX idx_sessions_date (session_date),
          CONSTRAINT fk_sessions_campaign
            FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'monsters_npcs',
      ddl: `
        CREATE TABLE IF NOT EXISTS monsters_npcs (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          campaign_id INT UNSIGNED NOT NULL,
          name VARCHAR(150) NOT NULL,
          entity_type ENUM('MONSTER', 'NPC') NOT NULL DEFAULT 'MONSTER',
          size VARCHAR(40) NOT NULL DEFAULT 'Medium',
          creature_type VARCHAR(80) NOT NULL DEFAULT 'Humanoid',
          alignment VARCHAR(80) NOT NULL DEFAULT 'Neutral',
          armor_class INT NOT NULL DEFAULT 10,
          hit_points INT NOT NULL DEFAULT 10,
          hit_dice VARCHAR(40) NOT NULL DEFAULT '2d8',
          speed VARCHAR(100) NOT NULL DEFAULT '30 ft.',
          challenge_rating VARCHAR(20) NOT NULL DEFAULT '1',
          strength INT NOT NULL DEFAULT 10,
          dexterity INT NOT NULL DEFAULT 10,
          constitution INT NOT NULL DEFAULT 10,
          intelligence INT NOT NULL DEFAULT 10,
          wisdom INT NOT NULL DEFAULT 10,
          charisma INT NOT NULL DEFAULT 10,
          actions_summary TEXT NOT NULL,
          notes TEXT NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_monsters_npcs_campaign_id (campaign_id),
          INDEX idx_monsters_npcs_type (entity_type),
          CONSTRAINT fk_monsters_npcs_campaign
            FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'notification_logs',
      ddl: `
        CREATE TABLE IF NOT EXISTS notification_logs (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          campaign_id INT UNSIGNED NOT NULL,
          player_id INT UNSIGNED NULL,
          session_id INT UNSIGNED NULL,
          channel VARCHAR(40) NOT NULL DEFAULT 'WHATSAPP',
          recipient_phone VARCHAR(30) NOT NULL,
          message TEXT NOT NULL,
          status VARCHAR(30) NOT NULL,
          response_info TEXT NOT NULL,
          sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_notification_logs_campaign_id (campaign_id),
          INDEX idx_notification_logs_player_id (player_id),
          INDEX idx_notification_logs_session_id (session_id),
          CONSTRAINT fk_notification_logs_campaign
            FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_notification_logs_player
            FOREIGN KEY (player_id) REFERENCES players(id)
            ON DELETE SET NULL,
          CONSTRAINT fk_notification_logs_session
            FOREIGN KEY (session_id) REFERENCES sessions(id)
            ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'campaign_audio_tracks',
      ddl: `
        CREATE TABLE IF NOT EXISTS campaign_audio_tracks (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          campaign_id INT UNSIGNED NOT NULL,
          title VARCHAR(150) NOT NULL,
          channel ENUM('bgm', 'ambience', 'sfx') NOT NULL DEFAULT 'bgm',
          source_type ENUM('local', 'freesound') NOT NULL DEFAULT 'local',
          source_url TEXT NOT NULL,
          default_volume DECIMAL(3, 2) NOT NULL DEFAULT 0.70,
          author_name VARCHAR(120) NULL,
          license VARCHAR(255) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_campaign_audio_tracks_campaign_id (campaign_id),
          CONSTRAINT fk_audio_tracks_campaign
            FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'vtt_scenes',
      ddl: `
        CREATE TABLE IF NOT EXISTS vtt_scenes (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          campaign_id INT UNSIGNED NOT NULL,
          name VARCHAR(120) NOT NULL,
          map_image_path VARCHAR(500) NULL,
          map_width INT NOT NULL DEFAULT 1920,
          map_height INT NOT NULL DEFAULT 1080,
          grid_type ENUM('SQUARE', 'HEX', 'NONE') NOT NULL DEFAULT 'SQUARE',
          grid_size_px INT NOT NULL DEFAULT 64,
          grid_color VARCHAR(20) NOT NULL DEFAULT '#C5A15A',
          grid_opacity DECIMAL(3, 2) NOT NULL DEFAULT 0.35,
          snap_to_grid TINYINT(1) NOT NULL DEFAULT 1,
          cell_distance_ft INT NOT NULL DEFAULT 5,
          fog_enabled TINYINT(1) NOT NULL DEFAULT 0,
          fog_data_json LONGTEXT NULL,
          drawings_json LONGTEXT NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 0,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_vtt_scenes_campaign_id (campaign_id),
          INDEX idx_vtt_scenes_active (campaign_id, is_active),
          CONSTRAINT fk_vtt_scenes_campaign
            FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
    {
      name: 'vtt_tokens',
      ddl: `
        CREATE TABLE IF NOT EXISTS vtt_tokens (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          scene_id INT UNSIGNED NOT NULL,
          name VARCHAR(120) NOT NULL,
          token_type ENUM('CHARACTER', 'MONSTER', 'NPC', 'PROP') NOT NULL DEFAULT 'PROP',
          reference_id INT UNSIGNED NULL,
          image_path VARCHAR(500) NULL,
          x DOUBLE NOT NULL DEFAULT 128,
          y DOUBLE NOT NULL DEFAULT 128,
          size_cells INT NOT NULL DEFAULT 1,
          rotation DOUBLE NOT NULL DEFAULT 0,
          ring_color VARCHAR(20) NOT NULL DEFAULT '#C5A15A',
          is_hidden TINYINT(1) NOT NULL DEFAULT 0,
          hp_current INT NULL,
          hp_max INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          INDEX idx_vtt_tokens_scene_id (scene_id),
          INDEX idx_vtt_tokens_type_ref (token_type, reference_id),
          CONSTRAINT fk_vtt_tokens_scene
            FOREIGN KEY (scene_id) REFERENCES vtt_scenes(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `,
    },
  ];

  constructor(db: DatabaseConnection = DatabaseConnection.getInstance()) {
    this.db = db;
  }

  public getExpectedTableNames(): readonly string[] {
    return SchemaManager.TABLES.map((table) => table.name);
  }

  /**
   * Creates all relational tables in dependency order if they do not already exist,
   * and applies idempotent column/index migrations tracked in schema_migrations.
   */
  public async initializeSchema(): Promise<void> {
    for (const table of SchemaManager.TABLES) {
      await this.db.executeDDL(table.ddl);
    }
    await this.ensureSessionStatusColumn();
    await this.ensurePlayerCallMeBotColumn();
    await this.ensureCampaignUpdatedAtColumn();
    await this.ensureSessionsUniqueCampaignNumber();
    await this.ensureCampaignSystemIdColumn();
    await this.ensureCharacterExtendedColumns();
    await this.ensureSprint4CharacterAndSessionColumns();
  }

  private async ensureSprint4CharacterAndSessionColumns(): Promise<void> {
    const version = '005_character_coins_spells_and_session_rolls';

    const ensureCols = async (
      tableName: string,
      defs: ReadonlyArray<[string, string]>
    ): Promise<void> => {
      const existingRows = await this.db.query<RowDataPacket>(
        `SELECT COLUMN_NAME
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = ?`,
        [tableName]
      );
      const existingSet = new Set(existingRows.map((row) => String(row.COLUMN_NAME).toLowerCase()));
      for (const [colName, colDef] of defs) {
        if (!existingSet.has(colName)) {
          await this.db.executeDDL(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDef}`);
        }
      }
    };

    await ensureCols('characters', [
      ['coins_json', 'TEXT NULL'],
      ['carry_multiplier', 'DECIMAL(4, 2) NOT NULL DEFAULT 1.00'],
      ['spells_json', 'LONGTEXT NULL'],
      ['spell_slots_json', 'TEXT NULL'],
      ['spellcasting_ability', 'VARCHAR(20) NULL']
    ]);

    await ensureCols('character_items', [
      ['equipped', 'TINYINT(1) NOT NULL DEFAULT 0'],
      ['armor_ac', 'INT NULL']
    ]);

    await ensureCols('sessions', [['roll_history_json', 'LONGTEXT NULL']]);

    if (!(await this.hasMigration(version))) {
      await this.recordMigration(
        version,
        'Adiciona moedas, carga, magias em characters, equipped em character_items e roll_history_json em sessions (Sprint 4)'
      );
    }
  }

  private async ensureCharacterExtendedColumns(): Promise<void> {
    const version = '004_character_extended_sheet';
    const columnDefs: ReadonlyArray<[string, string]> = [
      ['character_type', "ENUM('pc', 'npc') NOT NULL DEFAULT 'pc'"],
      ['race_species', 'VARCHAR(100) NULL'],
      ['subrace', 'VARCHAR(100) NULL'],
      ['creature_type', "VARCHAR(80) NOT NULL DEFAULT 'Humanoide'"],
      ['classes_json', 'LONGTEXT NULL'],
      ['background_ascendant', 'VARCHAR(120) NULL'],
      ['alignment', 'VARCHAR(80) NULL'],
      ['inspiration', 'TINYINT(1) NOT NULL DEFAULT 0'],
      ['hp_temp', 'INT NOT NULL DEFAULT 0'],
      ['hit_dice_total', 'INT NOT NULL DEFAULT 1'],
      ['hit_dice_current', 'INT NOT NULL DEFAULT 1'],
      ['hit_die_type', "VARCHAR(10) NOT NULL DEFAULT 'd8'"],
      ['death_saves_success', 'TINYINT UNSIGNED NOT NULL DEFAULT 0'],
      ['death_saves_fail', 'TINYINT UNSIGNED NOT NULL DEFAULT 0'],
      ['damage_resistances_json', 'LONGTEXT NULL'],
      ['initiative_bonus', 'INT NOT NULL DEFAULT 0'],
      ['speed', "VARCHAR(60) NOT NULL DEFAULT '9 m (30 ft)'"],
      ['passive_perception', 'INT NULL'],
      ['roll_visibility', "ENUM('public', 'gm') NOT NULL DEFAULT 'public'"],
      ['roll_mode', "ENUM('advantage', 'normal', 'disadvantage') NOT NULL DEFAULT 'normal'"],
      ['attributes_json', 'LONGTEXT NULL'],
      ['saving_throws_json', 'LONGTEXT NULL'],
      ['skills_json', 'LONGTEXT NULL'],
      ['proficiencies_languages_json', 'LONGTEXT NULL'],
      ['attacks_spells_json', 'LONGTEXT NULL'],
      ['global_damage_modifiers_json', 'LONGTEXT NULL'],
      ['features_resources_json', 'LONGTEXT NULL'],
      ['personality_traits', 'TEXT NULL'],
      ['ideals', 'TEXT NULL'],
      ['bonds', 'TEXT NULL'],
      ['flaws', 'TEXT NULL'],
      ['quests_tasks_json', 'LONGTEXT NULL'],
      ['custom_tabs_json', 'LONGTEXT NULL'],
      ['lore', 'LONGTEXT NULL'],
      ['titles_json', 'LONGTEXT NULL'],
      ['gallery', 'LONGTEXT NULL'],
      ['relationships', 'LONGTEXT NULL'],
      ['visibility', "ENUM('private_gm', 'shared_players') NOT NULL DEFAULT 'shared_players'"]
    ];

    const existingRows = await this.db.query<RowDataPacket>(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'characters'`
    );
    const existingSet = new Set(existingRows.map((row) => String(row.COLUMN_NAME).toLowerCase()));

    for (const [colName, colDef] of columnDefs) {
      if (!existingSet.has(colName)) {
        await this.db.executeDDL(`ALTER TABLE characters ADD COLUMN ${colName} ${colDef}`);
      }
    }

    if (!(await this.hasMigration(version))) {
      await this.recordMigration(
        version,
        'Expande tabela characters com campos completos da folha 3 colunas (Sprint 3)'
      );
    }
  }

  private async ensureCampaignSystemIdColumn(): Promise<void> {
    const version = '003_system_schemas_and_campaign_system_id';
    const columns = await this.db.query<RowDataPacket>(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'campaigns'
         AND COLUMN_NAME = 'system_id'
       LIMIT 1`
    );

    if (columns.length === 0) {
      await this.db.executeDDL(
        `ALTER TABLE campaigns
         ADD COLUMN system_id VARCHAR(80) NULL
         AFTER description`
      );
    }
    if (!(await this.hasMigration(version))) {
      await this.recordMigration(
        version,
        'Cria tabela system_schemas e adiciona coluna system_id em campaigns'
      );
    }
  }

  private async hasMigration(version: string): Promise<boolean> {
    const rows = await this.db.query<RowDataPacket>(
      `SELECT version FROM schema_migrations WHERE version = ? LIMIT 1`,
      [version]
    );
    return rows.length > 0;
  }

  private async recordMigration(version: string, description: string): Promise<void> {
    await this.db.execute(
      `INSERT IGNORE INTO schema_migrations (version, description) VALUES (?, ?)`,
      [version, description]
    );
  }

  private async ensureCampaignUpdatedAtColumn(): Promise<void> {
    const version = '001_campaigns_updated_at';
    const columns = await this.db.query<RowDataPacket>(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'campaigns'
         AND COLUMN_NAME = 'updated_at'
       LIMIT 1`
    );

    if (columns.length === 0) {
      await this.db.executeDDL(
        `ALTER TABLE campaigns
         ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
         AFTER created_at`
      );
    }
    if (!(await this.hasMigration(version))) {
      await this.recordMigration(version, 'Adiciona coluna updated_at na tabela campaigns');
    }
  }

  private async ensureSessionsUniqueCampaignNumber(): Promise<void> {
    const version = '002_sessions_unique_campaign_number';
    const indexes = await this.db.query<RowDataPacket>(
      `SELECT INDEX_NAME
       FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'sessions'
         AND INDEX_NAME = 'uq_sessions_campaign_number'
       LIMIT 1`
    );

    if (indexes.length === 0) {
      const duplicates = await this.db.query<RowDataPacket>(
        `SELECT campaign_id, session_number, COUNT(*) AS cnt
         FROM sessions
         GROUP BY campaign_id, session_number
         HAVING cnt > 1
         LIMIT 1`
      );
      if (duplicates.length === 0) {
        await this.db.executeDDL(
          `ALTER TABLE sessions
           ADD UNIQUE KEY uq_sessions_campaign_number (campaign_id, session_number)`
        );
      } else {
        console.warn(
          '[SchemaManager] Índice único uq_sessions_campaign_number ignorado: existem sessões duplicadas no banco.'
        );
        return;
      }
    }
    if (!(await this.hasMigration(version))) {
      await this.recordMigration(version, 'Garante unicidade (campaign_id, session_number) em sessions');
    }
  }

  private async ensurePlayerCallMeBotColumn(): Promise<void> {
    const columns = await this.db.query<RowDataPacket>(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'players'
         AND COLUMN_NAME = 'callmebot_apikey'
       LIMIT 1`
    );

    if (columns.length === 0) {
      await this.db.executeDDL(
        `ALTER TABLE players
         ADD COLUMN callmebot_apikey VARCHAR(64) NULL
         AFTER whatsapp_phone`
      );
    }
  }

  private async ensureSessionStatusColumn(): Promise<void> {
    const columns = await this.db.query<RowDataPacket>(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'sessions'
         AND COLUMN_NAME = 'status'
       LIMIT 1`
    );

    if (columns.length === 0) {
      await this.db.executeDDL(
        `ALTER TABLE sessions
         ADD COLUMN status ENUM('AGENDADA', 'CONCLUIDA') NOT NULL DEFAULT 'CONCLUIDA'
         AFTER session_number`
      );
    }
  }
}
