import { MainApplication } from './MainApplication';

const application = new MainApplication();

application.bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro fatal inesperado';
  console.error('[Main] Falha ao iniciar aplicação:', message);
  process.exit(1);
});
