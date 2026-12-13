-- Plan 91, 1.8-91, step 4: a model's advisory review of work nobody reviews.
ALTER TABLE "attempts" ADD COLUMN "ai_advisory" JSONB;
