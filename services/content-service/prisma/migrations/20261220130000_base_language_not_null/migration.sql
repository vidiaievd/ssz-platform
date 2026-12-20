-- Plan 100, step 1 (second half): every row carries its language now. On a database that has
-- rows from before 20261220120000_base_language, run `prisma/tools/fill-base-language.ts --apply`
-- between the two migrations (docs/infra/RELEASE.md); this one fails while any row is empty.
ALTER TABLE "containers" ALTER COLUMN "base_language" SET NOT NULL;
ALTER TABLE "exercises" ALTER COLUMN "source_language" SET NOT NULL;
