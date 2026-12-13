-- Learner questionnaire: main goal + extra goals, three main interests + extra ones (plan 91, П-22 / П-22б).

-- The main goal stays in goal / goal_detail / goal_note; the others, in the learner's order:
-- [{ "goal": "life" }, { "goal": "exam", "goalDetail": "norskproven_b1_b2" }, ...].
ALTER TABLE "student_target_languages"
  ADD COLUMN "extra_goals" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "student_profiles"
  ADD COLUMN "extra_interests"     TEXT[]  NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "interest_note_extra" BOOLEAN NOT NULL DEFAULT false;

-- Answers saved under the old rule (up to five together with the own one): the first three are
-- main, the rest extra; the own one was counted last, so it is extra when three tags came before it.
UPDATE "student_profiles"
SET "extra_interests" = "interests"[4:], "interests" = "interests"[1:3]
WHERE cardinality("interests") > 3;

UPDATE "student_profiles"
SET "interest_note_extra" = true
WHERE "interest_note" IS NOT NULL AND cardinality("interests") >= 3;
