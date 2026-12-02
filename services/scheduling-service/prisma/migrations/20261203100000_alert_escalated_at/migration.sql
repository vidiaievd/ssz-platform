-- Plan 96, step 17: an alert is escalated once. Alerts raised before this escalated every hour since
-- they turned stale; they count as escalated already.
ALTER TABLE "alerts" ADD COLUMN "escalated_at" TIMESTAMP(3);

UPDATE "alerts"
SET "escalated_at" = CURRENT_TIMESTAMP
WHERE "status" = 'raised'
  AND (("kind" = 'overload' AND "occurred_at" < CURRENT_TIMESTAMP - INTERVAL '24 hours')
    OR ("kind" = 'vacancy' AND "occurred_at" < CURRENT_TIMESTAMP - INTERVAL '48 hours'));
