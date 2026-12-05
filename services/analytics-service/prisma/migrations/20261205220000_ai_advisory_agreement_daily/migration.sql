-- Advisory review of self-study work: requests and the learners' ratings beside the model's
-- suggestion, per hand-in day × template × model × prompt × suggested × chosen (plan 91, 1.8-91, step 5).

CREATE TABLE "ai_advisory_agreement_daily" (
    "id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "template_code" TEXT,
    "model_id" TEXT,
    "prompt_version" TEXT,
    "suggested_rating" TEXT,
    "chosen_rating" TEXT,
    "requested" INTEGER NOT NULL,
    "rated" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_advisory_agreement_daily_pkey" PRIMARY KEY ("id")
);

-- NULLS NOT DISTINCT: the request row and a rating with no suggestion carry nulls and must
-- still meet on one row per day.
CREATE UNIQUE INDEX "ai_advisory_agreement_daily_dims_key"
  ON "ai_advisory_agreement_daily" ("day", "template_code", "model_id", "prompt_version", "suggested_rating", "chosen_rating")
  NULLS NOT DISTINCT;

CREATE INDEX "ai_advisory_agreement_daily_day_idx" ON "ai_advisory_agreement_daily" ("day");
