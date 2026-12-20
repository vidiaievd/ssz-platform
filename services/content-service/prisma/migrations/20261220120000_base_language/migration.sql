-- Plan 100, step 1: the language a course is explained in (`base_language`) and the language an
-- exercise's texts are really written in (`source_language`). Nullable first: existing rows are
-- filled by `prisma/tools/fill-base-language.ts`, then the next migration makes both NOT NULL.
ALTER TABLE "containers" ADD COLUMN "base_language" VARCHAR(10);
ALTER TABLE "exercises" ADD COLUMN "source_language" VARCHAR(10);
