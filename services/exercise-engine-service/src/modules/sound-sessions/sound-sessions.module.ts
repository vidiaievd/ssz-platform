import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { CqrsModule } from '@nestjs/cqrs';
import { AttemptsModule } from '../attempts/attempts.module.js';
import { ProbesModule } from '../probes/probes.module.js';
import {
  LEARNER_SOUNDS_READER,
  RECORDING_DISCARDER,
  SOUND_DRILL_READER,
  SOUND_SESSION_ADMISSION,
  SOUND_SESSION_SWEEP_LOCK,
  SOUND_TAKE_JUDGE,
} from './application/ports/sound-session.ports.js';
import { SoundSessionSweepAdvisoryLock } from './infrastructure/persistence/sound-session-sweep.advisory-lock.js';
import { HandInLapsingSoundSessionsHandler } from './application/commands/hand-in-lapsing-sound-sessions/hand-in-lapsing-sound-sessions.handler.js';
import { SoundSessionSweepJob } from './presentation/jobs/sound-session-sweep.job.js';
import {
  HttpLearnerSoundsReader,
  HttpRecordingDiscarder,
  HttpSoundDrillReader,
  HttpSoundTakeJudge,
} from './infrastructure/http/http-sound-session-sources.js';
import { StartSoundSessionHandler } from './application/commands/start-sound-session/start-sound-session.handler.js';
import { RecordSoundTakeHandler } from './application/commands/record-sound-take/record-sound-take.handler.js';
import { SubmitSoundSessionHandler } from './application/commands/submit-sound-session/submit-sound-session.handler.js';
import { GetSoundSessionItemsHandler } from './application/queries/get-sound-session-items/get-sound-session-items.handler.js';
import { GetSessionWordReferenceHandler } from './application/queries/get-session-word-reference/get-session-word-reference.handler.js';
import { SoundSessionLoader } from './application/session-loader.js';
import { SoundSessionPayer } from './application/session-payer.js';
import { SoundSessionsController } from './presentation/controllers/sound-sessions.controller.js';

/**
 * The pronunciation session — the «speech therapist» of plan 86, step 13.4: its sources (13.4b),
 * its start (13.4c) and the driver of its takes — items, takes, hand-in (13.4d); the day's
 * sessions and the payer's budget at ai-service's door (14.1); the timer that hands in a session
 * its learner left before its probe runs out (plan 96, step 6); the word alone beside the frame
 * (plan 91, П-23 — the reading trainer's reference, `WORD_REFERENCES` from the global HTTP module).
 */
@Module({
  imports: [HttpModule, CqrsModule, AttemptsModule, ProbesModule],
  controllers: [SoundSessionsController],
  providers: [
    HttpLearnerSoundsReader,
    { provide: LEARNER_SOUNDS_READER, useExisting: HttpLearnerSoundsReader },
    HttpSoundDrillReader,
    { provide: SOUND_DRILL_READER, useExisting: HttpSoundDrillReader },
    HttpSoundTakeJudge,
    { provide: SOUND_TAKE_JUDGE, useExisting: HttpSoundTakeJudge },
    { provide: SOUND_SESSION_ADMISSION, useExisting: HttpSoundTakeJudge },
    HttpRecordingDiscarder,
    { provide: RECORDING_DISCARDER, useExisting: HttpRecordingDiscarder },
    SoundSessionSweepAdvisoryLock,
    { provide: SOUND_SESSION_SWEEP_LOCK, useExisting: SoundSessionSweepAdvisoryLock },
    SoundSessionLoader,
    SoundSessionPayer,
    StartSoundSessionHandler,
    RecordSoundTakeHandler,
    SubmitSoundSessionHandler,
    GetSoundSessionItemsHandler,
    GetSessionWordReferenceHandler,
    HandInLapsingSoundSessionsHandler,
    SoundSessionSweepJob,
  ],
  // The payer and the discarder also serve the takes of dictionary words (plan 106, К3).
  exports: [LEARNER_SOUNDS_READER, SOUND_DRILL_READER, SOUND_TAKE_JUDGE, RECORDING_DISCARDER, SoundSessionPayer],
})
export class SoundSessionsModule {}
