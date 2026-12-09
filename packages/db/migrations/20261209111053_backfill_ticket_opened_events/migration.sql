INSERT INTO "events" ("id", "business_id", "type", "subject_id", "data", "occurred_at")
SELECT
  'evt_' || replace(gen_random_uuid()::text, '-', ''),
  "tickets"."business_id",
  'ticket.opened',
  "tickets"."id",
  jsonb_build_object(
    'reason', CASE
      WHEN EXISTS (
        SELECT 1 FROM "approvals" WHERE "approvals"."ticket_id" = "tickets"."id"
      ) THEN 'approval'
      ELSE 'escalation'
    END,
    'urgency', "tickets"."urgency",
    'backfilled', true
  ),
  "tickets"."created_at"
FROM "tickets"
WHERE NOT EXISTS (
  SELECT 1 FROM "events"
  WHERE "events"."subject_id" = "tickets"."id"
    AND "events"."type" = 'ticket.opened'
);
