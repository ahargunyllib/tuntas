INSERT INTO "outbox_commands" ("id", "business_id", "channel", "kind", "payload")
SELECT
  'obx_' || replace(gen_random_uuid()::text, '-', ''),
  "tickets"."business_id",
  "channel_refs"."channel",
  'update_ticket',
  jsonb_build_object(
    'ticketId', "tickets"."id",
    'ticketNumber', 'TCK-' || "tickets"."number",
    'status', "tickets"."status",
    'ownerName', "operators"."display_name",
    'approvalPending', EXISTS (
      SELECT 1 FROM "approvals"
      WHERE "approvals"."ticket_id" = "tickets"."id"
        AND "approvals"."status" = 'pending'
    )
  )
FROM "tickets"
LEFT JOIN "operators" ON "operators"."id" = "tickets"."owner_id"
INNER JOIN "channel_refs"
  ON "channel_refs"."entity_type" = 'ticket'
  AND "channel_refs"."entity_id" = "tickets"."id"
  AND "channel_refs"."channel" = 'discord'
WHERE "tickets"."status" IN ('open', 'in_progress')
ORDER BY "tickets"."created_at";
