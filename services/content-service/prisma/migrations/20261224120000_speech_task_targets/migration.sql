-- Plan 103, S2: a speech task as a target of an exercise or of one of its items.
ALTER TYPE "atom_type" ADD VALUE 'speech_task';

ALTER TABLE "exercise_item_targets" ADD COLUMN "criteria" JSONB;
