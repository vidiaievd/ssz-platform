import { jest } from '@jest/globals';
import { HttpWordHearing } from './http-word-hearing.js';

// Plan 91, OQ-151: the whisper sidecar's `POST /v1/transcribe`, reached without the gateway.

describe('HttpWordHearing', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  function stub(response: () => Response) {
    const seen: string[] = [];
    global.fetch = jest.fn(async (input: string | URL | Request) => {
      seen.push(String(input));
      return response();
    }) as unknown as typeof fetch;
    return seen;
  }

  it('asks the model in the recogniser’s language and returns the lexical words', async () => {
    const seen = stub(() => new Response(JSON.stringify({ text: 'Nå sier jeg Jente, igjen.', words: [] })));
    const words = await new HttpWordHearing('http://whisper:8000', 'nb-whisper-small-verbatim').hear(Buffer.alloc(44), 'nb');
    expect(words).toEqual(['nå', 'sier', 'jeg', 'jente', 'igjen']);
    expect(seen).toEqual(['http://whisper:8000/v1/transcribe?model=nb-whisper-small-verbatim&language=no']);
  });

  it('throws on a language it has no code for, a failed answer or an answer without text', async () => {
    const hearing = new HttpWordHearing('http://whisper:8000/', 'm');
    stub(() => new Response('{}'));
    await expect(hearing.hear(Buffer.alloc(44), 'xx')).rejects.toThrow('no recogniser language');
    await expect(hearing.hear(Buffer.alloc(44), 'nb')).rejects.toThrow('no text');
    stub(() => new Response('busy', { status: 503 }));
    await expect(hearing.hear(Buffer.alloc(44), 'nb')).rejects.toThrow('answered 503');
  });
});
