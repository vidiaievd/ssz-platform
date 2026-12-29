import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SoundSessionsModule } from '../sound-sessions/sound-sessions.module.js';
import { CheckWordHandler } from './application/commands/check-word/check-word.handler.js';
import { READABLE_WORDS, WORD_CHECK_DOOR } from './application/ports/word-check.ports.js';
import { GetWordCheckAccessHandler } from './application/queries/get-word-check-access/get-word-check-access.handler.js';
import { GetWordReferenceHandler } from './application/queries/get-word-reference/get-word-reference.handler.js';
import { WordCheckPayer } from './application/word-check-payer.js';
import { HttpReadableWords, HttpWordCheckDoor } from './infrastructure/http/http-word-check-sources.js';
import { WordChecksController } from './presentation/controllers/word-checks.controller.js';

/**
 * A dictionary word said on its card (plan 106, К3): heard by the reading drill's check, paid by
 * the pronunciation session's payer, its take deleted by the session's discarder. Keeps nothing —
 * no table, no event. `AI_PRECHECK_CLIENT`, `MEDIA_ASSETS`, `WORD_REFERENCES` and
 * `ENTITLEMENT_LIMITS_CLIENT` come from the global HTTP module.
 */
@Module({
  imports: [HttpModule, CqrsModule, SoundSessionsModule],
  controllers: [WordChecksController],
  providers: [
    { provide: READABLE_WORDS, useClass: HttpReadableWords },
    { provide: WORD_CHECK_DOOR, useClass: HttpWordCheckDoor },
    WordCheckPayer,
    CheckWordHandler,
    GetWordCheckAccessHandler,
    GetWordReferenceHandler,
  ],
})
export class WordChecksModule {}
