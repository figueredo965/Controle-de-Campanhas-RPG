import assert from 'assert';
import path from 'path';
import { config as loadDotenv } from 'dotenv';
import { DndRulesApiService } from '../services/DndRulesApiService';
import { FreesoundApiService } from '../services/FreesoundApiService';
import { TranslationApiService } from '../services/TranslationApiService';
import { UtilityApiService } from '../services/UtilityApiService';
import { WhatsAppNotificationService } from '../services/WhatsAppNotificationService';

loadDotenv({ path: path.resolve(__dirname, '../../.env') });

/**
 * Smoke test real das 4 APIs externas obrigatórias (RF08, RF09, RF10, RF11).
 */
async function runApiSmokeTest(): Promise<void> {
  console.log('=== Smoke Test das 4 APIs Externas ===');

  // 1. RF08 - API de Regras D&D 5e
  const dndApi = new DndRulesApiService();
  const monsters = await dndApi.search('monsters', 'goblin');
  assert(monsters.length > 0, 'DndRulesApiService: esperado ao menos 1 monstro para "goblin".');
  const goblinDetail = await dndApi.getDetail('monsters', 'goblin');
  assert.strictEqual(goblinDetail.index, 'goblin');
  console.log(`[RF08 OK] D&D 5e API: ${monsters.length} resultado(s) | ${goblinDetail.name}: ${goblinDetail.summary}`);

  // 2. RF09 - API de Tradução EN -> PT-BR
  const translationApi = new TranslationApiService();
  const translation = await translationApi.translateEnToPt('A small goblinoid creature with darkvision.');
  assert(translation.translatedText.trim().length > 0, 'TranslationApiService: tradução vazia.');
  console.log(
    `[RF09 OK] Tradução (${translation.provider}): "${translation.originalText}" -> "${translation.translatedText}"`
  );

  // 3. RF11 - API Complementar de Utilidade (Open-Meteo + Conversor de Moedas)
  const utilityApi = new UtilityApiService();
  const atmosphere = await utilityApi.getAdventureAtmosphere('Curitiba');
  assert(atmosphere.locationName.length > 0, 'UtilityApiService: localização vazia.');
  assert(atmosphere.rpgHook.length > 0, 'UtilityApiService: gancho narrativo vazio.');
  const coins = utilityApi.convertCurrency(1, 5, 2, 10, 25);
  assert.strictEqual(coins.totalCopper, 1725);
  assert.strictEqual(coins.totalGold, 17.25);
  console.log(
    `[RF11 OK] Open-Meteo (${atmosphere.locationName}): ${atmosphere.temperatureC}°C, ${atmosphere.weatherDescriptionPt} | Moedas: ${coins.totalGold} GP`
  );

  // 4. RF10 - API de Notificações WhatsApp (normalização, máscara de segredo e geração wa.me)
  const whatsappApi = new WhatsAppNotificationService();
  const normalized = whatsappApi.normalizePhone('(41) 99999-8888');
  assert.strictEqual(normalized, '5541999998888');

  whatsappApi.setSessionConfig({ provider: 'link_only', apiToken: 'super-secret-token-1234' });
  const masked = whatsappApi.getMaskedConfig();
  assert(!masked.apiToken.includes('super-secret'), 'Token do WhatsApp não foi mascarado!');

  const message = whatsappApi.buildSessionReminderMessage(
    'A Maldição de Strahd',
    '2026-12-05T19:30:00',
    'Invasão ao Castelo Ravenloft'
  );
  const sendResults = await whatsappApi.sendReminders(
    [{ id: 1, name: 'Jogador Teste', whatsappPhone: '(41) 99999-8888' }],
    message,
    { provider: 'link_only' }
  );
  assert.strictEqual(sendResults.length, 1);
  assert.strictEqual(sendResults[0].status, 'LINK_GENERATED');
  assert(sendResults[0].waMeUrl.startsWith('https://wa.me/5541999998888?text='));
  console.log(`[RF10 OK] WhatsApp (${sendResults[0].status}): ${sendResults[0].phone} | link wa.me gerado com segurança`);

  // 5. Áudio SFX (Opcional) - Freesound API v2
  const freesoundApi = new FreesoundApiService(process.env.FREESOUND_API_KEY);
  if (freesoundApi.isConfigured()) {
    const sfxResults = await freesoundApi.searchSounds('sword', 30, 3);
    assert(Array.isArray(sfxResults), 'FreesoundApiService: resposta inválida.');
    console.log(`[SFX OK] Freesound API: ${sfxResults.length} efeito(s) retornado(s) para "sword"`);
  } else {
    console.log('[SFX SKIP] Freesound API: FREESOUND_API_KEY não configurada no .env (teste opcional ignorado).');
  }

  console.log('=== Todas as APIs validadas com sucesso! ===');
}

runApiSmokeTest().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Erro desconhecido';
  console.error('[API Smoke Test] FALHA:', message);
  process.exit(1);
});
