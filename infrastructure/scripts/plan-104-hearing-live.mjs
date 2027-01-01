// A take of a live answer heard on the dev stack by the two recognizers of plan 104 (К2): media →
// NB-Whisper and Azure (trimmed) → comparison, through the real gate, bindings and ledger. No review.
//
// Runs inside the ai-service container, in a context of its own without RabbitMQ (no consumers):
//   docker exec -i -e RABBITMQ_URL= -e ASSET=<media id> -e USER_ID=<payer> [-e PAID=1] \
//     infrastructure-ai-service-1 node --input-type=module - < infrastructure/scripts/plan-104-hearing-live.mjs
//
// WAV=<path in the container> (docker cp it there) instead of ASSET hears a file, up to 180 s.
// Free by default: Whisper only. PAID=1 asks Azure as well — about 0.28 credits (0.03 US cent) a
// second of speech, charged to USER_ID, who needs `ai.review_advisory` (Student+).
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const at = (p) => import(pathToFileURL(`${process.cwd()}/dist/src/${p}.js`).href);
const { NestFactory } = createRequire(`${process.cwd()}/dist/src/main.js`)('@nestjs/core');
const { AppModule } = await at('app.module');
const { AiGateway } = await at('modules/gateway/application/ai-gateway');
const { LiveSpeechHearing } = await at('modules/capabilities/speech-review/application/live-speech-hearing');
const { RECORDING_AUDIO_SOURCE } = await at('modules/capabilities/voice-review/application/ports/recording-audio.source');
const { trimTake } = await at('modules/providers/domain/take-trim');
const { wavDurationMs } = await at('modules/providers/domain/wav');

const { ASSET, WAV, USER_ID, PAID } = process.env;
if (!(ASSET || WAV) || !USER_ID) throw new Error('ASSET (or WAV) and USER_ID are required');
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
const context = { payer: { type: 'user', id: USER_ID }, actor: { userId: USER_ID, role: null }, surface: 'plan_104_check' };
for (const asset of (WAV ?? ASSET).split(',')) {
  const audio = WAV ? { kind: 'ready', wav: new Uint8Array(await readFile(asset)) } : await app.get(RECORDING_AUDIO_SOURCE, { strict: false }).fetch(asset);
  if (audio.kind !== 'ready') { console.log(asset, audio.kind); continue; }
  const take = trimTake(audio.wav);
  console.log(`${asset}: ${wavDurationMs(audio.wav)} ms, for Azure ${take ? wavDurationMs(take.wav) : '—'} ms`);
  const started = Date.now();
  if (PAID === '1') {
    const heard = await app.get(LiveSpeechHearing, { strict: false }).hear(context, 'nb', audio.wav);
    console.log(JSON.stringify(heard, null, 1), `${Date.now() - started} ms`);
    continue;
  }
  const gateway = app.get(AiGateway, { strict: false });
  for (const agent of ['speech_review_hearing', 'speech_review_second_hearing']) {
    const admitted = await gateway.admits(agent, context.payer);
    console.log(agent, admitted.isOk ? 'may be asked' : JSON.stringify(admitted.error));
  }
  const call = await gateway.callSpeech('speech_review_hearing', context, {
    audio: { format: 'wav', data: audio.wav }, referenceText: null, language: 'nb', pronunciation: false,
  });
  console.log(call.routed.isOk ? call.routed.value.result.transcript : call.routed.error.kind, `call ${call.recorded.callId}, ${Date.now() - started} ms`);
}
await app.close();
process.exit(0);
