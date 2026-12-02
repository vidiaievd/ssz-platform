-- CreateTable
CREATE TABLE "user_erasures" (
    "user_id" TEXT NOT NULL,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "user_erasures_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "erasure_reports" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "counts" JSONB NOT NULL,
    "erased_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "erasure_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_erasures_completed_at_opened_at_idx" ON "user_erasures"("completed_at", "opened_at");

-- CreateIndex
CREATE UNIQUE INDEX "erasure_reports_user_id_service_key" ON "erasure_reports"("user_id", "service");

-- AddForeignKey
ALTER TABLE "erasure_reports" ADD CONSTRAINT "erasure_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_erasures"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;
