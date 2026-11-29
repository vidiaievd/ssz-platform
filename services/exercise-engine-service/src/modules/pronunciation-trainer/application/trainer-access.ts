import { Inject, Injectable } from '@nestjs/common';
import { fromPersisted as raFromPersisted, TEMPLATE_CODE as READ_ALOUD } from '@ssz/shared-kernel/read-aloud';
import type { Attempt } from '../../attempts/domain/entities/attempt.entity.js';
import { ATTEMPT_REPOSITORY, type IAttemptRepository } from '../../attempts/domain/repositories/attempt.repository.js';
import { CONTENT_CLIENT, ContentClientError, type IContentClient } from '../../../shared/application/ports/content-client.port.js';
import { Result } from '../../../shared/kernel/result.js';

export type TrainerAccessError =
  | { code: 'ATTEMPT_NOT_FOUND' }
  | { code: 'FORBIDDEN' }
  /** Not a reading aloud. */
  | { code: 'UNSUPPORTED_TEMPLATE' }
  | ContentClientError;

/** The learner's own reading attempt and the passages of its exercise, as the learner reads them. */
export interface TrainerSubject {
  attempt: Attempt;
  prompts: Array<{ id: string; text: string }>;
}

/**
 * Who may open the trainer of an attempt (plan 95, step 4): its learner, on a `read_aloud`. Any
 * status — the words of a handed-in reading are as good to practise; the try itself goes through
 * `sentence-checks`, which holds its own rules (in progress, the school's switch, limits).
 */
@Injectable()
export class TrainerAccess {
  constructor(
    @Inject(ATTEMPT_REPOSITORY) private readonly attempts: IAttemptRepository,
    @Inject(CONTENT_CLIENT) private readonly content: IContentClient,
  ) {}

  async subject(attemptId: string, userId: string): Promise<Result<TrainerSubject, TrainerAccessError>> {
    const attempt = await this.attempts.findById(attemptId);
    if (!attempt) return Result.fail({ code: 'ATTEMPT_NOT_FOUND' });
    if (attempt.userId !== userId) return Result.fail({ code: 'FORBIDDEN' });
    if (attempt.templateCode !== READ_ALOUD) return Result.fail({ code: 'UNSUPPORTED_TEMPLATE' });
    const definition = await this.content.getExerciseForAttempt(attempt.exerciseId, attempt.targetLanguage, 'PRACTICE');
    if (definition.isFail) return Result.fail(definition.error);
    const { content, expectedAnswers } = definition.value.exercise;
    const prompts = raFromPersisted(content, expectedAnswers).prompts.map((p) => ({ id: p.id, text: p.text }));
    return Result.ok({ attempt, prompts });
  }
}
