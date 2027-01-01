-- A dialogue for listening comprehension: each line is played on its own (plan 107).
ALTER TYPE "lesson_kind" ADD VALUE 'dialogue';

-- CreateTable
CREATE TABLE "lesson_paragraph_timings" (
    "id" UUID NOT NULL,
    "lesson_content_variant_id" UUID NOT NULL,
    "paragraph_index" INTEGER NOT NULL,
    "start_ms" INTEGER NOT NULL,
    "end_ms" INTEGER NOT NULL,
    "media_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "lesson_paragraph_timings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lesson_paragraph_timings_lesson_content_variant_id_paragrap_key" ON "lesson_paragraph_timings"("lesson_content_variant_id", "paragraph_index");

-- AddForeignKey
ALTER TABLE "lesson_paragraph_timings" ADD CONSTRAINT "lesson_paragraph_timings_lesson_content_variant_id_fkey" FOREIGN KEY ("lesson_content_variant_id") REFERENCES "lesson_content_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CHECK constraints
ALTER TABLE "lesson_paragraph_timings"
  ADD CONSTRAINT "chk_lesson_paragraph_timings_range"
    CHECK (start_ms >= 0 AND end_ms > start_ms);

ALTER TABLE "lesson_paragraph_timings"
  ADD CONSTRAINT "chk_lesson_paragraph_timings_paragraph_index"
    CHECK (paragraph_index >= 0);
