-- Onboarding questionnaire of a learner (plan 97, step 7).

-- Language AI explains in; NULL = the interface language.
ALTER TABLE "profiles"
  ADD COLUMN "explanation_language" TEXT;

-- Interests and the onboarding mark. NULL mark = the learner has not answered the questionnaire.
ALTER TABLE "student_profiles"
  ADD COLUMN "interests"               TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "interest_note"           TEXT,
  ADD COLUMN "onboarding_completed_at" TIMESTAMP(3);

-- Goal and deadline per studied language (codes from @ssz/contracts).
ALTER TABLE "student_target_languages"
  ADD COLUMN "goal"        TEXT,
  ADD COLUMN "goal_detail" TEXT,
  ADD COLUMN "goal_note"   TEXT,
  ADD COLUMN "deadline"    DATE;

-- Learners who went through the old web onboarding (a studied language) are not asked again (Р13).
-- An empty student part (a VoxOrd preference saved before any onboarding) stays unmarked.
UPDATE "student_profiles" sp
SET "onboarding_completed_at" = sp."updatedAt"
WHERE EXISTS (
  SELECT 1 FROM "student_target_languages" stl WHERE stl."studentProfileId" = sp."id"
);
