-- Plan 101, step 37: the grammar a text is there to show. Additive.
CREATE TABLE "lesson_grammar_examples" (
    "lesson_id" UUID NOT NULL,
    "atom_id" VARCHAR(64) NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_user_id" UUID NOT NULL,

    CONSTRAINT "lesson_grammar_examples_pkey" PRIMARY KEY ("lesson_id","atom_id")
);

CREATE INDEX "lesson_grammar_examples_atom_id_idx" ON "lesson_grammar_examples"("atom_id");

ALTER TABLE "lesson_grammar_examples" ADD CONSTRAINT "lesson_grammar_examples_lesson_id_fkey"
    FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
