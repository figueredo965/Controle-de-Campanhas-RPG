import { RowDataPacket } from 'mysql2/promise';
import { DatabaseConnection } from '../database/DatabaseConnection';
import { SchemaManager } from '../database/SchemaManager';

/**
 * Script de validação da conexão com o MySQL remoto (.env) e criação das 9 tabelas relacionais.
 */
async function runDatabaseCheck(): Promise<void> {
  const db = DatabaseConnection.getInstance();

  try {
    console.log('[DB Check] Testando conexão com o servidor MySQL...');
    const connected = await db.testConnection();
    if (!connected) {
      throw new Error('Falha ao conectar ao banco MySQL. Verifique o arquivo .env e a rede.');
    }
    console.log('[DB Check] Conexão MySQL estabelecida com sucesso.');

    const schemaManager = new SchemaManager(db);
    await schemaManager.initializeSchema();
    console.log('[DB Check] SchemaManager.initializeSchema() executado com sucesso.');

    const rows = await db.query<RowDataPacket>('SHOW TABLES');
    const existingTables = rows.map((row) => String(Object.values(row)[0]));
    const expectedTables = schemaManager.getExpectedTableNames();

    const missingTables = expectedTables.filter((table) => !existingTables.includes(table));
    if (missingTables.length > 0) {
      throw new Error(`Tabelas ausentes após inicialização: ${missingTables.join(', ')}`);
    }

    console.log(`[DB Check] Todas as ${expectedTables.length} tabelas verificadas: ${expectedTables.join(', ')}`);
  } finally {
    await db.close();
  }
}

runDatabaseCheck().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro desconhecido';
  console.error('[DB Check] FALHA:', message);
  process.exit(1);
});
