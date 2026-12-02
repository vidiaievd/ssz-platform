-- Plan 91, step 1a.3c: the learner's own rating of free-form work nobody reviews.
ALTER TABLE "attempts" ADD COLUMN "self_rating" TEXT;
ALTER TABLE "attempts" ADD COLUMN "self_rated_at" TIMESTAMPTZ;
