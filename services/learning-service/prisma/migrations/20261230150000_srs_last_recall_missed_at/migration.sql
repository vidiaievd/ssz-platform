-- The last wrong answer with nothing to choose from (plan 105, OQ-226): a rule is «known» only
-- while its last such answer was right.

ALTER TABLE "srs_review_cards" ADD COLUMN "last_recall_missed_at" TIMESTAMP(3);
