import { Injectable } from '@nestjs/common';
import {
  AdvisoryQueueConsumer,
  READ_ALOUD,
  type AdvisoryRequest,
} from '../../review-advisory/presentation/events/advisory-queue.consumer.js';
import { SpeechReviewCommand } from '../application/speech-review/speech-review.command.js';

/** Plan 104, К3: live answers — the monologues and dialogues of `read_aloud`. Written work is `AdvisoryRequestedConsumer`'s. */
@Injectable()
export class SpeechReviewConsumer extends AdvisoryQueueConsumer {
  protected readonly queue = 'ai-service.speech-review';

  protected commandFor({ attemptId, templateCode }: AdvisoryRequest): SpeechReviewCommand | null {
    return templateCode === READ_ALOUD ? new SpeechReviewCommand(attemptId) : null;
  }
}
