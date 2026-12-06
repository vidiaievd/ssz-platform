-- Plan 91, 1.8-95: rehearsals whose model remarks the learner saw before hand-in.
ALTER TABLE "attempts" ADD COLUMN "assisted_checks" INTEGER NOT NULL DEFAULT 0;
