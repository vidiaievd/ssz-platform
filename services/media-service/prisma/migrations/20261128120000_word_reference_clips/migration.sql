-- Plan 95, step 2 (Q7): the pronunciation trainer's word references, one per (language, word, voice).
CREATE TABLE "word_reference_clips" (
    "id" TEXT NOT NULL,
    "language" VARCHAR(8) NOT NULL,
    "word" VARCHAR(64) NOT NULL,
    "voice" VARCHAR(64) NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "reason" VARCHAR(32),
    "asset_id" TEXT,
    "accuracy" DOUBLE PRECISION,
    "tone" INTEGER,
    "measure" JSONB,
    "sounds" JSONB,
    "duration_ms" INTEGER,
    "peaks" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "word_reference_clips_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "word_reference_clips_language_word_voice_key" ON "word_reference_clips"("language", "word", "voice");
