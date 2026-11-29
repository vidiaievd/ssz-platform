import { Inject, Optional } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { MEDIA_ASSETS, type IMediaAssets } from '../../../../../shared/application/ports/media-assets.port.js';
import {
  WORD_REFERENCES,
  type IWordReferences,
  type ReferenceSound,
} from '../../../../../shared/application/ports/pronunciation-trainer.port.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { isPassageWord } from '../../../domain/trainer-words.js';
import { TrainerAccess, type TrainerAccessError } from '../../trainer-access.js';
import { GetTrainerReferenceQuery } from './get-trainer-reference.query.js';

export type GetTrainerReferenceError =
  | TrainerAccessError
  /** The prompt is not the exercise's, or the word is not one of its passage. */
  | { code: 'WORD_NOT_IN_PASSAGE' }
  /** media-service (or the synthesis behind it) did not answer: nothing is known about the word. */
  | { code: 'REFERENCE_UNAVAILABLE' };

/**
 * - `ok` — a signed link to the clip (WAV, silence trimmed), and on its time axis the length,
 *   the 100-point waveform and the sounds;
 * - `none` — no reference for this word, and why (`tone_mismatch`, `not_in_lexicon`,
 *   `tone_ambiguous`, …): the screen says so and keeps the learner's own wave.
 */
export type TrainerReference =
  | {
      status: 'ok';
      word: string;
      voice: string;
      clipUrl: string;
      expiresAt: string;
      durationMs: number;
      peaks: number[];
      sounds: ReferenceSound[] | null;
      tone: 1 | 2 | null;
    }
  | { status: 'none'; word: string; reason: string; tone: 1 | 2 | null };

/**
 * The reference of one passage word (plan 95, step 4): media-service's word reference — made on
 * the first ask for every learner, by the platform — with a playable link signed now. Only a
 * word of the attempt's own passage is asked for: the platform pays the synthesis.
 */
@QueryHandler(GetTrainerReferenceQuery)
export class GetTrainerReferenceHandler implements IQueryHandler<GetTrainerReferenceQuery> {
  constructor(
    private readonly access: TrainerAccess,
    @Inject(WORD_REFERENCES) private readonly references: IWordReferences,
    @Optional() @Inject(MEDIA_ASSETS) private readonly media: IMediaAssets | null = null,
  ) {}

  async execute(query: GetTrainerReferenceQuery): Promise<Result<TrainerReference, GetTrainerReferenceError>> {
    const subject = await this.access.subject(query.attemptId, query.userId);
    if (subject.isFail) return Result.fail(subject.error);
    const prompt = subject.value.prompts.find((p) => p.id === query.itemId);
    if (!prompt || !isPassageWord(query.word, prompt.text)) return Result.fail({ code: 'WORD_NOT_IN_PASSAGE' });
    const word = query.word.trim().toLowerCase();

    const asked = await this.references.reference(subject.value.attempt.targetLanguage, word);
    if (asked.isFail) return Result.fail({ code: 'REFERENCE_UNAVAILABLE' });
    const answer = asked.value;
    if (answer.status !== 'ok') return Result.ok({ status: 'none', word, reason: answer.reason, tone: answer.tone });

    if (this.media === null) return Result.fail({ code: 'REFERENCE_UNAVAILABLE' });
    const played = await this.media.playback([answer.assetId]);
    const link = played.isOk ? played.value.find((p) => p.id === answer.assetId) : undefined;
    if (!link) return Result.fail({ code: 'REFERENCE_UNAVAILABLE' });
    return Result.ok({
      status: 'ok',
      word,
      voice: answer.voice,
      clipUrl: link.url,
      expiresAt: link.expiresAt,
      durationMs: answer.durationMs,
      peaks: answer.peaks,
      sounds: answer.sounds,
      tone: answer.tone,
    });
  }
}
