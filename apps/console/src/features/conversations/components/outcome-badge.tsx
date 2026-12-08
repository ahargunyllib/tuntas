import type { ConversationSummary } from "@tuntas/contracts";

import { Badge } from "@/shared/components/ui/badge";

const outcomeBadges = {
  ai_answered: { label: "Answered by AI", variant: "resolved" },
  escalated: { label: "Escalated", variant: "secondary" },
  abandoned: { label: "Abandoned", variant: "muted" },
} as const;

export const OutcomeBadge = ({
  outcome,
}: {
  outcome: ConversationSummary["outcome"];
}) => {
  if (outcome === null) {
    return <Badge variant="outline">Ongoing</Badge>;
  }

  const badge = outcomeBadges[outcome];

  return <Badge variant={badge.variant}>{badge.label}</Badge>;
};
