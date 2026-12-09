UPDATE "tickets" SET "handoff_summary" = "handoff_summary" || '{"urgencyReason": ""}'::jsonb WHERE NOT "handoff_summary" ? 'urgencyReason';
