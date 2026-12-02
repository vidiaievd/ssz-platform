-- CreateTable
CREATE TABLE "job_runs" (
    "id" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "job" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "mode" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3) NOT NULL,
    "outcome" TEXT NOT NULL,
    "quiet" BOOLEAN NOT NULL,
    "summary" JSONB NOT NULL,
    "error" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit" (
    "id" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_level" VARCHAR(16) NOT NULL,
    "action" VARCHAR(64) NOT NULL,
    "target_type" VARCHAR(64) NOT NULL,
    "target_id" VARCHAR(128) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "before" JSONB,
    "after" JSONB,

    CONSTRAINT "admin_audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_runs_service_job_finished_at_idx" ON "job_runs"("service", "job", "finished_at");

-- CreateIndex
CREATE INDEX "job_runs_finished_at_idx" ON "job_runs"("finished_at");

-- CreateIndex
CREATE UNIQUE INDEX "job_runs_service_run_id_key" ON "job_runs"("service", "run_id");

-- CreateIndex
CREATE INDEX "admin_audit_occurred_at_idx" ON "admin_audit"("occurred_at");

-- CreateIndex
CREATE INDEX "admin_audit_target_idx" ON "admin_audit"("target_type", "target_id");

