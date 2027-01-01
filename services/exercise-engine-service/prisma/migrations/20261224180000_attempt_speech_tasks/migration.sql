-- Plan 104, К1: the speech tasks of the exercise, snapshotted when the attempt starts.
ALTER TABLE "attempts" ADD COLUMN "speech_tasks" JSONB NOT NULL DEFAULT '[]';
