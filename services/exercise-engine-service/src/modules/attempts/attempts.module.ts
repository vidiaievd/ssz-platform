import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ATTEMPT_REPOSITORY } from './domain/repositories/attempt.repository.js';
import { PrismaAttemptRepository } from './infrastructure/persistence/prisma-attempt.repository.js';
import { StartAttemptHandler } from './application/commands/start-attempt/start-attempt.handler.js';
import { SubmitAnswerHandler } from './application/commands/submit-answer/submit-answer.handler.js';
import { AbandonAttemptHandler } from './application/commands/abandon-attempt/abandon-attempt.handler.js';
import { SaveDraftHandler } from './application/commands/save-draft/save-draft.handler.js';
import { RevealAnswersHandler } from './application/commands/reveal-answers/reveal-answers.handler.js';
import { SelfCheckHandler } from './application/commands/self-check/self-check.handler.js';
import { DisputeAdvisoryHandler } from './application/commands/dispute-advisory/dispute-advisory.handler.js';
import { SelfRateHandler } from './application/commands/self-rate/self-rate.handler.js';
import { SentenceCheckHandler } from './application/commands/sentence-check/sentence-check.handler.js';
import { CheckAttemptHandler } from './application/commands/check-attempt/check-attempt.handler.js';
import { AnswerQuestionHandler } from './application/commands/answer-question/answer-question.handler.js';
import { HandOutProbeHandler } from './application/commands/hand-out-probe/hand-out-probe.handler.js';
import { CheckRowHandler } from './application/commands/check-row/check-row.handler.js';
import { ReviewAttemptHandler } from './application/commands/review-attempt/review-attempt.handler.js';
import { BatchApproveHandler } from './application/commands/batch-approve/batch-approve.handler.js';
import { ClaimReviewHandler } from './application/commands/claim-review/claim-review.handler.js';
import { ReleaseReviewHandler } from './application/commands/release-review/release-review.handler.js';
import { GetAttemptByIdHandler } from './application/queries/get-attempt-by-id/get-attempt-by-id.handler.js';
import { GetLearnerKeyHandler } from './application/queries/get-learner-key/get-learner-key.handler.js';
import { GetProbeHistoryHandler } from './application/queries/get-probe-history/get-probe-history.handler.js';
import { ListUserAttemptsHandler } from './application/queries/list-user-attempts/list-user-attempts.handler.js';
import { ListReviewQueueV2Handler } from './application/queries/list-review-queue-v2/list-review-queue-v2.handler.js';
import { FindRecordingsInUseHandler } from './application/queries/find-recordings-in-use/find-recordings-in-use.handler.js';
import { InternalRecordingsController } from './presentation/controllers/internal-recordings.controller.js';
import { CountReviewQueueHandler } from './application/queries/count-review-queue/count-review-queue.handler.js';
import { AggregateReviewLoadHandler } from './application/queries/aggregate-review-load/aggregate-review-load.handler.js';
import { ListPendingReviewSchoolsHandler } from './application/queries/list-pending-review-schools/list-pending-review-schools.handler.js';
import { ListReviewTermsAheadHandler } from './application/queries/list-review-terms-ahead/list-review-terms-ahead.handler.js';
import { GetReviewEffortHandler } from './application/queries/get-review-effort/get-review-effort.handler.js';
import { ListReviewDecisionsHandler } from './application/queries/list-review-decisions/list-review-decisions.handler.js';
import { ListMySubmissionsHandler } from './application/queries/list-my-submissions/list-my-submissions.handler.js';
import { ListMyMistakesHandler } from './application/queries/list-my-mistakes/list-my-mistakes.handler.js';
import { ListMyPlacementsHandler } from './application/queries/list-my-placements/list-my-placements.handler.js';
import { GetSubmissionForReviewHandler } from './application/queries/get-submission-for-review/get-submission-for-review.handler.js';
import { ReviewScoring } from './application/services/review-scoring.js';
import { SchoolActivityGate } from './application/services/school-activity-gate.js';
import { ReviewContextResolver } from './application/services/review-context-resolver.js';
import { ReviewerResolver } from './application/services/reviewer-resolver.js';
import { ReviewPolicyResolver } from './application/services/review-policy-resolver.js';
import { AttemptsController } from './presentation/controllers/attempts.controller.js';
import { InternalReviewController } from './presentation/controllers/internal-review.controller.js';
import { InternalAssistReviewController, InternalAssistScopeController } from './presentation/controllers/internal-assist-review.controller.js';
import { MySubmissionsController } from './presentation/controllers/my-submissions.controller.js';

const CommandHandlers = [
  StartAttemptHandler,
  SubmitAnswerHandler,
  AbandonAttemptHandler,
  SaveDraftHandler,
  RevealAnswersHandler,
  SelfCheckHandler,
  SelfRateHandler,
  DisputeAdvisoryHandler,
  CheckAttemptHandler,
  SentenceCheckHandler,
  AnswerQuestionHandler,
  HandOutProbeHandler,
  CheckRowHandler,
  ReviewAttemptHandler,
  BatchApproveHandler,
  ClaimReviewHandler,
  ReleaseReviewHandler,
];
const QueryHandlers = [
  GetAttemptByIdHandler,
  GetLearnerKeyHandler,
  GetProbeHistoryHandler,
  ListUserAttemptsHandler,
  ListReviewQueueV2Handler,
  CountReviewQueueHandler,
  FindRecordingsInUseHandler,
  GetSubmissionForReviewHandler,
  AggregateReviewLoadHandler,
  ListPendingReviewSchoolsHandler,
  ListReviewTermsAheadHandler,
  GetReviewEffortHandler,
  ListReviewDecisionsHandler,
  ListMySubmissionsHandler,
  ListMyMistakesHandler,
  ListMyPlacementsHandler,
];

@Module({
  imports: [CqrsModule],
  controllers: [
    AttemptsController,
    MySubmissionsController,
    InternalReviewController,
    InternalAssistReviewController,
    InternalAssistScopeController,
    InternalRecordingsController,
  ],
  providers: [
    PrismaAttemptRepository,
    { provide: ATTEMPT_REPOSITORY, useExisting: PrismaAttemptRepository },
    ReviewContextResolver,
    SchoolActivityGate,
    ReviewerResolver,
    ReviewPolicyResolver,
    ReviewScoring,
    ...CommandHandlers,
    ...QueryHandlers,
  ],
  exports: [ATTEMPT_REPOSITORY, ReviewScoring],
})
export class AttemptsModule {}
