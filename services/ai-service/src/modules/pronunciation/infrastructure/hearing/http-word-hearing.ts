import { lexicalWords } from '../../../providers/domain/lexical.js';
import type { IWordHearing } from '../../application/ports/word-hearing.js';

/** Course language → the recogniser's language code (NB-Whisper calls Bokmål `no`). */
const HEARING_LANGUAGE: Readonly<Record<string, string>> = { nb: 'no', nn: 'nn' };

/**
 * The whisper sidecar's `POST /v1/transcribe?model=&language=` (`infrastructure/whisper/server.py`),
 * the WAV as the body — the endpoint the `whisper_local` speech adapter calls, reached directly here
 * because a second hearing is free and kept out of the ledger (plan 91, OQ-151). ≈ 4 s on the dev
 * machine's CPU; the toneme check starts it beside the Azure call.
 */
export class HttpWordHearing implements IWordHearing {
  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
    private readonly timeoutMs = 10_000,
  ) {}

  async hear(wav: Buffer, language: string): Promise<string[]> {
    const code = HEARING_LANGUAGE[language];
    if (!code) throw new Error(`Word hearing: no recogniser language for "${language}"`);
    const url = new URL('v1/transcribe', this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`);
    url.searchParams.set('model', this.model);
    url.searchParams.set('language', code);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'audio/wav', accept: 'application/json' },
      body: new Uint8Array(wav),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Word hearing answered ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
    }
    const body = (await res.json()) as { text?: unknown };
    if (typeof body.text !== 'string') throw new Error('Word hearing answer has no text');
    return lexicalWords(body.text);
  }
}
