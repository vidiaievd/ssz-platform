import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../config/configuration.js';
import { PassageSounds } from './application/passage-sounds.js';
import { PassageVariants } from './application/passage-variants.js';
import { PassageWords } from './application/passage-words.js';
import { TextWordStresses } from './application/text-word-stresses.js';
import { WORD_STRESS_CACHE } from './application/ports/word-stress.cache.js';
import { PITCH_TRACKER } from './application/ports/pitch-tracker.js';
import { WORD_HEARING } from './application/ports/word-hearing.js';
import { POS_TAGGER } from './application/ports/pos-tagger.js';
import { PRONUNCIATION_LEXICON_READER } from './application/ports/pronunciation-lexicon.reader.js';
import { PrismaPronunciationLexiconReader } from './infrastructure/persistence/prisma-pronunciation-lexicon.reader.js';
import { RedisWordStressCache } from './infrastructure/cache/redis-word-stress.cache.js';
import { HttpPitchTracker } from './infrastructure/pitch/http-pitch-tracker.js';
import { HttpWordHearing } from './infrastructure/hearing/http-word-hearing.js';
import { HttpPosTagger } from './infrastructure/tagger/http-pos-tagger.js';
import { InternalPassageWordsController } from './presentation/internal-passage-words.controller.js';
import { InternalWordStressesController } from './presentation/internal-word-stresses.controller.js';

/**
 * Sound-level pronunciation review (plan 88): the lexicon, the sound inventory and the aligner
 * that names Azure's sounds, the passage's variants narrowed by part of speech (step 4b) and
 * the weak sounds of a passage read (step 5), and the pitch tracker tonemes are measured with (step 6a).
 * Plan 86, step 5b: the lexicon's word stresses under any text, for the prosody layer.
 * Plan 91, OQ-151: the second hearing of a toneme take (NB-Whisper, same sidecar).
 */
@Module({
  controllers: [InternalWordStressesController, InternalPassageWordsController],
  providers: [
    { provide: PRONUNCIATION_LEXICON_READER, useClass: PrismaPronunciationLexiconReader },
    {
      provide: POS_TAGGER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) => new HttpPosTagger(config.get<string>('posTaggerUrl')!),
    },
    {
      provide: PITCH_TRACKER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) => new HttpPitchTracker(config.get<string>('pitchTrackerUrl')!),
    },
    {
      provide: WORD_HEARING,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) => {
        const hearing = config.get<AppConfig['wordHearing']>('wordHearing')!;
        return new HttpWordHearing(hearing.url, hearing.model);
      },
    },
    { provide: WORD_STRESS_CACHE, useClass: RedisWordStressCache },
    PassageVariants,
    PassageSounds,
    PassageWords,
    TextWordStresses,
  ],
  exports: [PRONUNCIATION_LEXICON_READER, PITCH_TRACKER, WORD_HEARING, PassageVariants, PassageSounds],
})
export class PronunciationModule {}
