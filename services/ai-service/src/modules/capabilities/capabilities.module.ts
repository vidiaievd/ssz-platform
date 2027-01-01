import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../config/configuration.js';
import { GatewayModule } from '../gateway/gateway.module.js';
import { PronunciationModule } from '../pronunciation/pronunciation.module.js';
import { AdminPayerResolver } from './application/admin-payer.resolver.js';
import { RunDiagnosticHandler } from './diagnostic/application/run-diagnostic.handler.js';
import { AdminDiagnosticController } from './diagnostic/presentation/admin-diagnostic.controller.js';
import { PRACTICE_USAGE_READER } from './practice/application/ports/practice-usage.reader.js';
import { PrecheckHandler } from './practice/application/precheck/precheck.handler.js';
import { PrismaPracticeUsageReader } from './practice/infrastructure/prisma-practice-usage.reader.js';
import { SentenceCheckHandler } from './practice/application/sentence-check/sentence-check.handler.js';
import { LearnerMonth } from './practice/application/learner-month.js';
import { WordCheckAccessHandler } from './practice/application/word-check-access/word-check-access.handler.js';
import { InternalWordChecksController } from './practice/presentation/internal-word-checks.controller.js';
import { SENTENCE_CHECK_LIMITER } from './practice/application/ports/sentence-check.limiter.js';
import { EXPLAINED_MEMORY } from './practice/application/ports/explained-memory.js';
import { RedisExplainedMemory } from './practice/infrastructure/redis-explained-memory.js';
import { RedisSentenceCheckLimiter } from './practice/infrastructure/redis-sentence-check.limiter.js';
import { InternalSentenceChecksController } from './practice/presentation/internal-sentence-checks.controller.js';
import { InternalPrecheckController } from './practice/presentation/internal-precheck.controller.js';
import { CheckReferenceWordsHandler } from './reference-synthesis/application/check-reference-words/check-reference-words.handler.js';
import { MakeReferenceClipHandler } from './reference-synthesis/application/make-reference-clip/make-reference-clip.handler.js';
import { MakeWordClipHandler } from './reference-synthesis/application/make-word-clip/make-word-clip.handler.js';
import { InternalReferenceClipsController } from './reference-synthesis/presentation/internal-reference-clips.controller.js';
import { SuggestPhraseMarksHandler } from './prosody-markup/application/suggest-phrase-marks/suggest-phrase-marks.handler.js';
import { InternalPhraseMarksController } from './prosody-markup/presentation/internal-phrase-marks.controller.js';
import { CheckTonemeHandler } from './toneme-check/application/check-toneme/check-toneme.handler.js';
import { InternalTonemeChecksController } from './toneme-check/presentation/internal-toneme-checks.controller.js';
import { AdmitSoundSessionHandler } from './sound-session/application/admit-sound-session/admit-sound-session.handler.js';
import { SOUND_SESSION_LIMITER } from './sound-session/application/ports/sound-session.limiter.js';
import { RedisSoundSessionLimiter } from './sound-session/infrastructure/redis-sound-session.limiter.js';
import { InternalSoundSessionsController } from './sound-session/presentation/internal-sound-sessions.controller.js';
import { DirectReviewHandler } from './review-direct/application/direct-review/direct-review.handler.js';
import { LearnerPayerResolver } from './review-direct/application/learner-payer.resolver.js';
import { DIRECT_REVIEW_ATTEMPTS_CLIENT } from './review-direct/application/ports/direct-review-attempts.client.js';
import { LEARNER_LANGUAGE_READER } from './review-direct/application/ports/learner-language.reader.js';
import { HttpDirectReviewAttemptsClient } from './review-direct/infrastructure/http-direct-review-attempts.client.js';
import { HttpLearnerLanguageReader } from './review-direct/infrastructure/http-learner-language.reader.js';
import { AskAssistantHandler } from './student-assist/application/ask-assistant/ask-assistant.handler.js';
import { GetAssistAvailabilityHandler } from './student-assist/application/assist-availability/assist-availability.query.js';
import { AssistPayerResolver } from './student-assist/application/assist-payer.resolver.js';
import { GiveAssistFeedbackHandler } from './student-assist/application/give-feedback/give-assist-feedback.handler.js';
import { ASSIST_FEEDBACK_REPOSITORY } from './student-assist/application/ports/assist-feedback.repository.js';
import { AssistToolbox } from './student-assist/application/assist-toolbox.js';
import {
  ATTEMPT_SCOPE_READER,
  CLASS_SESSION_READER,
  COURSE_LANGUAGE_READER,
  COURSE_MATERIAL_READER,
  ENROLLMENT_READER,
  GROUP_ROSTER_READER,
  MASTERY_READER,
  REVIEWED_WORK_READER,
  STUDENT_STANDING_READER,
} from './student-assist/application/ports/assist-readers.js';
import { ASSIST_RATE_LIMITER } from './student-assist/application/ports/assist-rate-limiter.js';
import {
  HttpAttemptScopeReader,
  HttpClassSessionReader,
  HttpCourseLanguageReader,
  HttpCourseMaterialReader,
  HttpEnrollmentReader,
  HttpGroupRosterReader,
  HttpMasteryReader,
  HttpReviewedWorkReader,
  HttpStudentStandingReader,
} from './student-assist/infrastructure/http-assist-readers.js';
import { PrismaAssistFeedbackRepository } from './student-assist/infrastructure/prisma-assist-feedback.repository.js';
import { RedisAssistRateLimiter } from './student-assist/infrastructure/redis-assist-rate-limiter.js';
import { AssistRateLimitGuard } from './student-assist/presentation/assist-rate-limit.guard.js';
import { AssistController } from './student-assist/presentation/assist.controller.js';
import { AssistEvalRunner } from './student-assist/eval/application/assist-eval-runner.js';
import { GetAssistEvalRunHandler, ListAssistEvalRunsHandler } from './student-assist/eval/application/assist-eval-runs.queries.js';
import { RunAssistEvalHandler } from './student-assist/eval/application/run-assist-eval.handler.js';
import { AdminAssistEvalsController } from './student-assist/eval/presentation/admin-assist-evals.controller.js';
import { DraftReviewHandler } from './review-draft/application/draft-review/draft-review.handler.js';
import { REVIEW_ATTEMPTS_CLIENT } from './review-draft/application/ports/review-attempts.client.js';
import { SCHOOL_LANGUAGE_READER } from './review-draft/application/ports/school-language.reader.js';
import { SchoolPayerResolver } from './review-draft/application/school-payer.resolver.js';
import { AtomCatalogResolver } from './grammar-atoms/application/atom-catalog.resolver.js';
import {
  COURSE_ATOM_CATALOG_READER,
  LEARNER_GRAMMAR_ATOMS_READER,
} from './grammar-atoms/application/ports/grammar-atoms.readers.js';
import { HttpCourseAtomCatalogReader, HttpLearnerGrammarAtomsReader } from './grammar-atoms/infrastructure/http-grammar-atoms.readers.js';
import { SoundExplainer } from './pronunciation-explain/application/sound-explainer.js';
import { ExplanationLanguage } from './application/explanation-language.js';
import { SOUND_BASE_READER } from './pronunciation-explain/application/ports/sound-base.reader.js';
import { HttpSoundBaseReader } from './pronunciation-explain/infrastructure/http-sound-base.reader.js';
import { TryTranslateReviewHandler } from './review-draft/application/try-translate-review.handler.js';
import { HttpReviewAttemptsClient } from './review-draft/infrastructure/http-review-attempts.client.js';
import { HttpSchoolLanguageReader } from './review-draft/infrastructure/http-school-language.reader.js';
import { AdminReviewDraftController } from './review-draft/presentation/admin-review-draft.controller.js';
import { RoutedForReviewConsumer } from './review-draft/presentation/events/routed-for-review.consumer.js';
import { EVAL_RUN_REPOSITORY } from './review-draft/eval/application/ports/eval-run.repository.js';
import { GetReviewEvalRunHandler, ListReviewEvalRunsHandler } from './review-draft/eval/application/review-eval-runs.queries.js';
import { ReviewEvalRunner } from './review-draft/eval/application/review-eval-runner.js';
import { RunReviewEvalHandler } from './review-draft/eval/application/run-review-eval.handler.js';
import { PrismaEvalRunRepository } from './review-draft/eval/infrastructure/prisma-eval-run.repository.js';
import { AdminReviewEvalsController } from './review-draft/eval/presentation/admin-review-evals.controller.js';
import { RECORDING_AUDIO_SOURCE, type IRecordingAudioSource } from './voice-review/application/ports/recording-audio.source.js';
import { REFERENCE_CLIP_SOURCE } from './toneme-check/application/ports/reference-clip.source.js';
import { TONEME_MEASUREMENT_RECORDER } from './toneme-check/application/ports/toneme-measurement.recorder.js';
import { PrismaTonemeMeasurementRecorder } from './toneme-check/infrastructure/prisma-toneme-measurement.recorder.js';
import { HttpReferenceClipSource } from './toneme-check/infrastructure/http-reference-clip.source.js';
import { VOICE_REVIEW_ATTEMPTS_CLIENT } from './voice-review/application/ports/voice-review-attempts.client.js';
import { VoiceReviewHandler } from './voice-review/application/voice-review/voice-review.handler.js';
import { HttpRecordingAudioSource } from './voice-review/infrastructure/http-recording-audio.source.js';
import { HttpVoiceReviewAttemptsClient } from './voice-review/infrastructure/http-voice-review-attempts.client.js';
import { READING_CASES_CLIENT } from './voice-review/eval/application/ports/reading-cases.client.js';
import { RunVoiceEvalHandler } from './voice-review/eval/application/run-voice-eval.handler.js';
import { GetVoiceEvalRunHandler, ListVoiceEvalRunsHandler } from './voice-review/eval/application/voice-eval-runs.queries.js';
import { VoiceEvalRunner } from './voice-review/eval/application/voice-eval-runner.js';
import { HttpReadingCasesClient } from './voice-review/eval/infrastructure/http-reading-cases.client.js';
import { AdminVoiceEvalsController } from './voice-review/eval/presentation/admin-voice-evals.controller.js';
import { LiveSpeechHearing } from './speech-review/application/live-speech-hearing.js';
import { SpeechReviewHandler } from './speech-review/application/speech-review/speech-review.handler.js';
import { SpeechReviewConsumer } from './speech-review/presentation/speech-review.consumer.js';
import { AdvisoryWriter } from './review-advisory/application/advisory-writer.js';
import { ADVISORY_ATTEMPTS_CLIENT } from './review-advisory/application/ports/advisory-attempts.client.js';
import { AdvisoryReviewHandler } from './review-advisory/application/advisory-review/advisory-review.handler.js';
import { HttpAdvisoryAttemptsClient } from './review-advisory/infrastructure/http-advisory-attempts.client.js';
import { AdvisoryRequestedConsumer } from './review-advisory/presentation/events/advisory-requested.consumer.js';

/**
 * Agents: `diagnostic` (plan 77), `review_draft` and `review_direct` (plan 79), `voice_review`
 * (plan 82), `practice` (plan 84), `review_advisory` (plan 91), `speech_review` (plan 104); each agent plan adds its own folder here.
 */
@Module({
  imports: [GatewayModule, PronunciationModule, AccessModule],
  controllers: [
    AdminDiagnosticController,
    AdminReviewDraftController,
    AdminReviewEvalsController,
    AdminVoiceEvalsController,
    AdminAssistEvalsController,
    AssistController,
    InternalPrecheckController,
    InternalSentenceChecksController,
    InternalWordChecksController,
    InternalReferenceClipsController,
    InternalTonemeChecksController,
    InternalSoundSessionsController,
    InternalPhraseMarksController,
  ],
  providers: [
    // the learner's HTTP API of the assistant (plan 83, step 5)
    GetAssistAvailabilityHandler,
    AssistRateLimitGuard,
    { provide: ASSIST_RATE_LIMITER, useClass: RedisAssistRateLimiter },
    // the learner's mark on an answer (plan 83, step 7)
    GiveAssistFeedbackHandler,
    { provide: ASSIST_FEEDBACK_REPOSITORY, useClass: PrismaAssistFeedbackRepository },
    // the student assistant's read-only tools (plan 83, step 2)
    AssistToolbox,
    {
      provide: COURSE_MATERIAL_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpCourseMaterialReader(config.get<string>('contentServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: MASTERY_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpMasteryReader(config.get<string>('analyticsServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: REVIEWED_WORK_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpReviewedWorkReader(config.get<string>('exerciseEngineUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: CLASS_SESSION_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpClassSessionReader(config.get<string>('schedulingServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    // the turn's loop and the course language its prompt names (plan 83, step 4e)
    AskAssistantHandler,
    {
      provide: COURSE_LANGUAGE_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpCourseLanguageReader(config.get<string>('contentServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    // who pays for a turn, and whether the learner may ask in its context (plan 83, step 3)
    AssistPayerResolver,
    {
      provide: ENROLLMENT_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpEnrollmentReader(config.get<string>('learningServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: ATTEMPT_SCOPE_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpAttemptScopeReader(config.get<string>('exerciseEngineUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: GROUP_ROSTER_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpGroupRosterReader(config.get<string>('organizationServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: STUDENT_STANDING_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpStudentStandingReader(config.get<string>('organizationServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    RunDiagnosticHandler,
    TryTranslateReviewHandler,
    AdminPayerResolver,
    // review_draft into the teacher's queue (plan 79, step 1.3)
    DraftReviewHandler,
    SchoolPayerResolver,
    RoutedForReviewConsumer,
    // review_direct for a learner without a school, from the same event (plan 79, step 2.2c)
    DirectReviewHandler,
    LearnerPayerResolver,
    // review_advisory: a suggested rating the learner confirms (plan 91, 1.8-91, step 3)
    AdvisoryReviewHandler,
    AdvisoryRequestedConsumer,
    AdvisoryWriter,
    // speech_review: a live answer heard by two recognizers and reviewed the same way (plan 104, К2–К3)
    LiveSpeechHearing,
    SpeechReviewHandler,
    SpeechReviewConsumer,
    // voice_review of a reading aloud, from the same event (plan 82, step 8)
    VoiceReviewHandler,
    // a rehearsal before hand-in, asked by exercise-engine (plan 84, step 2), and its limits (step 3)
    PrecheckHandler,
    SentenceCheckHandler,
    // a dictionary word's take: the learner's month, and whether to show a microphone (plan 106, К3)
    LearnerMonth,
    WordCheckAccessHandler,
    { provide: SENTENCE_CHECK_LIMITER, useClass: RedisSentenceCheckLimiter },
    { provide: EXPLAINED_MEMORY, useClass: RedisExplainedMemory },
    MakeReferenceClipHandler,
    // a minimal-pairs word spoken alone by a named voice (plan 86, step 4z.2)
    MakeWordClipHandler,
    CheckReferenceWordsHandler,
    CheckTonemeHandler,
    // the pronunciation session's door and its limits (plan 86, step 14.1)
    AdmitSoundSessionHandler,
    { provide: SOUND_SESSION_LIMITER, useClass: RedisSoundSessionLimiter },
    // phrase marks suggested to the prosody editor (plan 86, step 5c)
    SuggestPhraseMarksHandler,
    { provide: PRACTICE_USAGE_READER, useClass: PrismaPracticeUsageReader },
    // the learner's grammar atoms a remark may name (plan 85, step 3)
    AtomCatalogResolver,
    {
      provide: LEARNER_GRAMMAR_ATOMS_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpLearnerGrammarAtomsReader(config.get<string>('learningServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: COURSE_ATOM_CATALOG_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpCourseAtomCatalogReader(config.get<string>('contentServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    // the articulation base an explanation of weak sounds quotes (plan 86, step 9.2)
    SoundExplainer,
    ExplanationLanguage,
    {
      provide: SOUND_BASE_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpSoundBaseReader(config.get<string>('contentServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    // candidate models measured on the settled drafts (plan 79, step 1.6)
    RunReviewEvalHandler,
    ListReviewEvalRunsHandler,
    GetReviewEvalRunHandler,
    ReviewEvalRunner,
    { provide: EVAL_RUN_REPOSITORY, useClass: PrismaEvalRunRepository },
    { provide: TONEME_MEASUREMENT_RECORDER, useClass: PrismaTonemeMeasurementRecorder },
    // speech models measured on the readings teachers ruled on, same runs table (plan 82, step 10b)
    RunVoiceEvalHandler,
    ListVoiceEvalRunsHandler,
    GetVoiceEvalRunHandler,
    VoiceEvalRunner,
    // candidate models measured on the assistant's hand-written set, same runs table (plan 83, step 8)
    RunAssistEvalHandler,
    ListAssistEvalRunsHandler,
    GetAssistEvalRunHandler,
    AssistEvalRunner,
    {
      provide: READING_CASES_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpReadingCasesClient(config.get<string>('exerciseEngineUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: REVIEW_ATTEMPTS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpReviewAttemptsClient(config.get<string>('exerciseEngineUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: DIRECT_REVIEW_ATTEMPTS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpDirectReviewAttemptsClient(config.get<string>('exerciseEngineUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: ADVISORY_ATTEMPTS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpAdvisoryAttemptsClient(config.get<string>('exerciseEngineUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: VOICE_REVIEW_ATTEMPTS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpVoiceReviewAttemptsClient(config.get<string>('exerciseEngineUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: RECORDING_AUDIO_SOURCE,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpRecordingAudioSource(config.get<string>('mediaServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: REFERENCE_CLIP_SOURCE,
      inject: [ConfigService, RECORDING_AUDIO_SOURCE],
      useFactory: (config: ConfigService<AppConfig>, recordings: IRecordingAudioSource) =>
        new HttpReferenceClipSource(config.get<string>('mediaServiceUrl')!, config.get<string>('internalServiceToken')!, recordings),
    },
    {
      provide: LEARNER_LANGUAGE_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpLearnerLanguageReader(config.get<string>('profileServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
    {
      provide: SCHOOL_LANGUAGE_READER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) =>
        new HttpSchoolLanguageReader(config.get<string>('organizationServiceUrl')!, config.get<string>('internalServiceToken')!),
    },
  ],
})
export class CapabilitiesModule {}
