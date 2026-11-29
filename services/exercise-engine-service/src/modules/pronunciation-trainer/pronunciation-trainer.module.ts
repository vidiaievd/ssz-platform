import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { AiDraftsModule } from '../ai-drafts/ai-drafts.module.js';
import { AttemptsModule } from '../attempts/attempts.module.js';
import { TrainerAccess } from './application/trainer-access.js';
import { GetTrainerReferenceHandler } from './application/queries/get-trainer-reference/get-trainer-reference.handler.js';
import { GetTrainerWordsHandler } from './application/queries/get-trainer-words/get-trainer-words.handler.js';
import { PronunciationTrainerController } from './presentation/controllers/pronunciation-trainer.controller.js';

/**
 * The pronunciation trainer of `read_aloud` (plan 95): the passage's words, weak ones first, and a
 * reference of each — the word alone by Azure Finn, cached for everyone by media-service. Reads
 * only: a try is the attempts module's `sentence-checks`. Its neighbours' clients (`PASSAGE_WORDS`,
 * `WORD_REFERENCES`, `MEDIA_ASSETS`) come from the global HTTP module.
 */
@Module({
  imports: [CqrsModule, AttemptsModule, AiDraftsModule],
  controllers: [PronunciationTrainerController],
  providers: [TrainerAccess, GetTrainerWordsHandler, GetTrainerReferenceHandler],
})
export class PronunciationTrainerModule {}
