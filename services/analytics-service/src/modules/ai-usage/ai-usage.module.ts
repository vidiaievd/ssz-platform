import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { AiCallCompletedConsumer } from './consumers/ai-call-completed.consumer.js';
import { AttemptAiReviewConsumer } from './consumers/attempt-ai-review.consumer.js';
import { AssistFeedbackConsumer } from './consumers/assist-feedback.consumer.js';
import { AttemptReviewedDraftConsumer } from './consumers/attempt-reviewed-draft.consumer.js';
import { AdvisoryAgreementConsumer } from './consumers/advisory-agreement.consumer.js';
import { AdminAdvisoryAgreementController } from './controllers/admin-advisory-agreement.controller.js';
import { GetAdvisoryAgreementHandler } from './queries/get-advisory-agreement.handler.js';
import { AdminReviewGateController } from './controllers/admin-review-gate.controller.js';
import { AdminUsageController } from './controllers/admin-usage.controller.js';
import { AiUsageController } from './controllers/ai-usage.controller.js';
import { GetAiUsageHandler } from './queries/get-ai-usage.handler.js';
import { GetAiDraftQualityHandler } from './queries/get-ai-draft-quality.handler.js';
import { GetAiAssistQualityHandler } from './queries/get-ai-assist-quality.handler.js';
import { GetReviewGateHandler } from './queries/get-review-gate.handler.js';
import { GetAdminAiUsageHandler } from './queries/get-admin-ai-usage.handler.js';

@Module({
  imports: [CqrsModule],
  controllers: [AiUsageController, AdminReviewGateController, AdminUsageController, AdminAdvisoryAgreementController],
  providers: [
    AiCallCompletedConsumer,
    GetAiUsageHandler,
    // What teachers made of review drafts, per model and prompt (plan 79, 1.5).
    AttemptReviewedDraftConsumer,
    // Models' reviews delivered to learners and the ones they disputed (2.3b).
    AttemptAiReviewConsumer,
    GetAiDraftQualityHandler,
    // Learners' marks on the assistant's answers (plan 83, step 7).
    AssistFeedbackConsumer,
    GetAiAssistQualityHandler,
    // The Q2 gate per template × model for the admin panel (plan 90, phase 7, step 10).
    GetReviewGateHandler,
    // Spend per payer / capability / week for the admin panel (plan 90, phase 7, step 12).
    GetAdminAiUsageHandler,
    // Advisory review of self-study work: agreement and work left unconfirmed (plan 91, 1.8-91, step 5).
    AdvisoryAgreementConsumer,
    GetAdvisoryAgreementHandler,
  ],
})
export class AiUsageModule {}
