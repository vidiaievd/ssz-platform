import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { PLATFORM_PAYER } from '../../../../access/domain/payer.js';
import { AiGateway, type GatewayCallOf } from '../../../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../../../ledger/domain/ai-call.js';
import { PITCH_TRACKER, type IPitchTracker } from '../../../../pronunciation/application/ports/pitch-tracker.js';
import {
  PRONUNCIATION_LEXICON_READER,
  type IPronunciationLexiconReader,
} from '../../../../pronunciation/application/ports/pronunciation-lexicon.reader.js';
import {
  alignWord,
  fitsOneSyllable,
  type LexiconVariant,
  type WordAlignment,
} from '../../../../pronunciation/domain/align-word.js';
import { cardOf } from '../../../../pronunciation/domain/sound-remarks.js';
import { hasSoundInventory } from '../../../../pronunciation/domain/sound-inventory.js';
import { measureToneme, tonemeWindow, type TonemeMeasure } from '../../../../pronunciation/domain/toneme-feature.js';
import { lexicalWords } from '../../../../providers/domain/lexical.js';
import { MIN_WORD_ACCURACY, referenceToneOf, wordAt } from '../../domain/reference-clip.js';
import type { WordClipOutcome, WordClipRejection, WordClipSound } from '../../domain/word-clip.js';
import { REFERENCE_CHECK, REFERENCE_SYNTHESIS } from '../../reference-synthesis.capability.js';
import { REFERENCE_SURFACE } from '../make-reference-clip/make-reference-clip.handler.js';
import { MakeWordClipCommand } from './make-word-clip.command.js';
import { dictionaryVariants } from '../../../../pronunciation/domain/dictionary-variants.js';

const CONTEXT: CallContext = { payer: PLATFORM_PAYER, actor: null, surface: REFERENCE_SURFACE };

/** The lexicon's word as the clip is checked against: its variants and toneme, or why nothing is synthesized. */
type Lexicon =
  | { kind: 'read'; variants: LexiconVariant[] | null; tone: 1 | 2 | null }
  | { kind: 'stop'; outcome: WordClipOutcome };

/**
 * A word spoken alone by the voice asked for (plan 86, step 4z.2): synthesized through
 * `reference_synthesis` and heard back through `reference_check`, both paid by the platform like
 * a reference clip. Kept when Azure hears the word asked for at `MIN_WORD_ACCURACY` or better.
 * Its sounds are named by the lexicon and timed by Azure's hearing (plan 95, step 1), for the
 * trainer's wave; with `checkTone` (plan 95 Q4) the sounds must fit one of the lexicon's readings
 * (a word without a toneme too, plan 91, 1.8-146) and the stressed vowel's F0 must say the
 * lexicon's toneme, as for a reference in a carrier (plan 88, §0.5c). Without it, which voice may
 * speak which contrast is the kernel pack's `checkedVoices`, not decided here.
 */
@CommandHandler(MakeWordClipCommand)
export class MakeWordClipHandler implements ICommandHandler<MakeWordClipCommand, WordClipOutcome> {
  private readonly logger = new Logger(MakeWordClipHandler.name);

  constructor(
    private readonly gateway: AiGateway,
    @Inject(PRONUNCIATION_LEXICON_READER) private readonly lexicon: IPronunciationLexiconReader,
    @Inject(PITCH_TRACKER) private readonly pitch: IPitchTracker,
  ) {}

  async execute({ request }: MakeWordClipCommand): Promise<WordClipOutcome> {
    const words = lexicalWords(request.word);
    if (words.length !== 1) return { status: 'refused', reason: 'not_a_word' };
    const word = words[0]!;
    const checkTone = request.checkTone === true;

    const voices = await this.gateway.voicesOf(REFERENCE_SYNTHESIS.code, request.language);
    if (!voices.includes(request.voice)) return { status: 'refused', reason: 'not_available' };

    // Read before synthesis: a word the lexicon cannot vouch for is not paid for when the toneme counts.
    const lexicon = await this.lexiconOf(request.language, word, checkTone);
    if (lexicon.kind === 'stop') return lexicon.outcome;
    const { variants, tone } = lexicon;

    const aiCallIds: string[] = [];
    const spoken = await this.gateway.callSynthesis(REFERENCE_SYNTHESIS.code, CONTEXT, {
      text: word,
      language: request.language,
      voice: request.voice,
    });
    aiCallIds.push(spoken.recorded.callId);
    if (spoken.routed.isFail) return outcomeOfFailure(spoken, aiCallIds);
    const clip = spoken.routed.value.result;

    const heard = await this.gateway.callSpeech(REFERENCE_CHECK.code, CONTEXT, {
      audio: clip.audio,
      referenceText: word,
      language: request.language,
      pronunciation: true,
    });
    aiCallIds.push(heard.recorded.callId);
    if (heard.routed.isFail) return outcomeOfFailure(heard, aiCallIds);

    const scored = wordAt(heard.routed.value.result.pronunciation?.words ?? [], 0, word);
    const rejected = (
      reason: WordClipRejection,
      accuracy: number | null,
      measure: TonemeMeasure | null = null,
    ): WordClipOutcome => ({ status: 'rejected', reason, voice: clip.voice, accuracy, tone, measure, aiCallIds });
    if (!scored || scored.accuracy < MIN_WORD_ACCURACY) return rejected('not_heard', scored?.accuracy ?? null);

    const alignment: WordAlignment | null = variants
      ? alignWord({ text: scored.text, error: scored.error, phonemes: scored.phonemes }, variants)
      : null;
    const sounds: WordClipSound[] | null =
      alignment?.status === 'aligned'
        ? alignment.sounds.map((s) => ({
            symbol: s.ipa ?? '',
            startMs: s.startMs,
            durationMs: s.durationMs,
            syllable: s.syllable,
            ...(cardOf(request.language, s.family) !== undefined
              ? { atomRef: cardOf(request.language, s.family) }
              : {}),
          }))
        : null;
    const kept = (measure: TonemeMeasure | null, keptTone: 1 | 2 | null): WordClipOutcome => ({
      status: 'ok',
      clip: {
        audio: clip.audio.data,
        audioMs: clip.audioMs,
        voice: clip.voice,
        accuracy: scored.accuracy,
        sounds,
        tone: keptTone,
        measure,
      },
      aiCallIds,
    });

    if (!checkTone) return kept(null, alignment?.status === 'aligned' ? alignment.tone : null);

    // A reference the learner copies must be the word: its sounds fit one of the lexicon's readings, a word
    // without a toneme included — a clip read letter by letter (bi → «be-i», plan 91, 1.8-146) fits none.
    if (alignment?.status !== 'aligned') return rejected('not_aligned', scored.accuracy);
    if (tone === null) return kept(null, null);

    // The variants the sounds fit must be the toneme's: a homograph heard as its other reading is another word.
    // Except a reading of one syllable, which has no toneme to say: the verb *er* [æːr] is the word a passage
    // has, though the lexicon's noun 'eː.ər gives the word toneme 1 (plan 91, 1.8-152). A longer reading
    // without a toneme (stressed last: *viser* vɪ.'seːr beside "vɪː.sər) counts as many sounds as the
    // toneme's — which one was said cannot be told, so it stays rejected.
    if (alignment.tone !== tone) {
      if (alignment.tone === null && fitsOneSyllable(alignment)) return kept(null, null);
      return rejected('not_aligned', scored.accuracy);
    }
    const window = tonemeWindow(alignment.sounds, alignment.primaryIndex);
    if (!window) return rejected('not_measured', scored.accuracy);
    let measure: TonemeMeasure | null;
    try {
      const curves = await this.pitch.track(Buffer.from(clip.audio.data), [window.span]);
      measure = measureToneme(curves.curves[0]!, curves.stepMs, window);
    } catch (err) {
      this.logger.warn(`Pitch of a word clip «${word}» not tracked: ${err instanceof Error ? err.message : String(err)}`);
      return { status: 'failed', errorCode: 'pitch_unavailable', aiCallIds };
    }
    if (!measure) return rejected('not_measured', scored.accuracy);
    if (measure.tone === null) return rejected('tone_unsure', scored.accuracy, measure);
    if (measure.tone !== tone) return rejected('tone_mismatch', scored.accuracy, measure);
    return kept(measure, tone);
  }

  /**
   * With `checkTone` the lexicon decides: no inventory, no entry or a toneme that only the meaning
   * decides → refused; unreadable → failed. Without it the lexicon only names the sounds, and an
   * unreadable one costs the sounds, not the clip.
   */
  private async lexiconOf(language: string, word: string, checkTone: boolean): Promise<Lexicon> {
    if (!hasSoundInventory(language)) {
      return checkTone
        ? { kind: 'stop', outcome: { status: 'refused', reason: 'language_not_supported' } }
        : { kind: 'read', variants: null, tone: null };
    }
    let variants: LexiconVariant[];
    try {
      variants = dictionaryVariants((await this.lexicon.variantsOf(language, [word])).get(word) ?? []);
    } catch (err) {
      this.logger.warn(`Lexicon unreadable for a word clip «${word}»: ${err instanceof Error ? err.message : String(err)}`);
      return checkTone
        ? { kind: 'stop', outcome: { status: 'failed', errorCode: 'lexicon_unavailable', aiCallIds: [] } }
        : { kind: 'read', variants: null, tone: null };
    }
    if (!checkTone) return { kind: 'read', variants, tone: null };
    const toned = referenceToneOf(variants);
    if ('refusal' in toned) return { kind: 'stop', outcome: { status: 'refused', reason: toned.refusal } };
    return { kind: 'read', variants, tone: toned.tone };
  }
}

/** A switched-off capability is `not_available`, as for a reference; any other failure is `failed`. */
function outcomeOfFailure(call: GatewayCallOf<unknown>, aiCallIds: string[]): WordClipOutcome {
  if (call.routed.isOk) throw new Error('not a failure');
  const failure = call.routed.error;
  if (failure.kind === 'disabled') return { status: 'refused', reason: 'not_available' };
  const errorCode =
    failure.kind === 'error' ? failure.error.code : failure.kind === 'refused' ? failure.code : failure.kind;
  return { status: 'failed', errorCode, aiCallIds };
}
