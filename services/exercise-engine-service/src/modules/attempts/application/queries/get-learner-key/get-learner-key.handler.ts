import { Inject, Logger } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetLearnerKeyQuery } from './get-learner-key.query.js';
import {
  CONTENT_CLIENT,
  type IContentClient,
} from '../../../../../shared/application/ports/content-client.port.js';
import { keyMayBeOwed, learnerKeyOf, type LearnerKey } from '../../services/learner-key.js';

/**
 * Reads the exercise's key and keeps what the author's settings let the learner see now.
 *
 * Asks content-service only for an attempt whose state could open a key at all, so reading
 * an attempt in progress, or of a template with no key to give, costs nothing. A failure
 * there answers null: the key is an addition to the attempt read, never a reason to fail it.
 */
@QueryHandler(GetLearnerKeyQuery)
export class GetLearnerKeyHandler implements IQueryHandler<GetLearnerKeyQuery> {
  private readonly logger = new Logger(GetLearnerKeyHandler.name);

  constructor(@Inject(CONTENT_CLIENT) private readonly contentClient: IContentClient) {}

  async execute({ attempt }: GetLearnerKeyQuery): Promise<LearnerKey | null> {
    if (!keyMayBeOwed(attempt.templateCode, attempt.status)) return null;

    // PRACTICE: the mode that carries `expected_answers`, whatever mode the attempt ran in.
    const def = await this.contentClient.getExerciseForAttempt(
      attempt.exerciseId,
      attempt.targetLanguage,
      'PRACTICE',
    );
    if (def.isFail) {
      this.logger.warn(
        `Key of attempt ${attempt.id} left out: exercise ${attempt.exerciseId} unreadable (${def.error.message})`,
      );
      return null;
    }

    return learnerKeyOf({
      templateCode: attempt.templateCode,
      status: attempt.status,
      content: def.value.exercise.content,
      expectedAnswers: def.value.exercise.expectedAnswers,
    });
  }
}
