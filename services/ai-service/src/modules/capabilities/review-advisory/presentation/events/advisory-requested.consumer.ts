import { Injectable } from '@nestjs/common';
import { AdvisoryReviewCommand } from '../../application/advisory-review/advisory-review.command.js';
import { AdvisoryQueueConsumer, READ_ALOUD, type AdvisoryRequest } from './advisory-queue.consumer.js';

/**
 * Plan 91, 1.8-91, step 3: written work. The model's review lands beside the closed attempt and
 * suggests a rating. A live answer is `SpeechReviewConsumer`'s: asked here, the engine would say
 * the template has no text prompt, and the record would be settled as failed before it was heard.
 */
@Injectable()
export class AdvisoryRequestedConsumer extends AdvisoryQueueConsumer {
  protected readonly queue = 'ai-service.review-advisory';

  protected commandFor({ attemptId, userId, templateCode }: AdvisoryRequest): AdvisoryReviewCommand | null {
    return templateCode === READ_ALOUD ? null : new AdvisoryReviewCommand(attemptId, userId, templateCode);
  }
}
