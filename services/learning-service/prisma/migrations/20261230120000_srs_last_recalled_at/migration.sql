-- The last right answer with nothing to choose from (plan 105, OQ-217): the learner profile calls
-- a rule «known» only with one. Past answers come from analytics once, by
-- `infrastructure/scripts/backfill-last-recalled-at.sh`.

ALTER TABLE "srs_review_cards" ADD COLUMN "last_recalled_at" TIMESTAMP(3);
