import type { ConversationSummary } from "@tuntas/contracts";

import { Badge } from "@/shared/components/ui/badge";

const outcomeBadges = {
  ai_answered: { label: "Answered by AI", variant: "muted", className: "" },
  escalated: { label: "Escalated", variant: "outline", className: "" },
  abandoned: {
    label: "Abandoned",
    variant: "outline",
    className: "text-muted-foreground border-dashed",
  },
} as const;

export const OutcomeBadge = ({
  outcome,
}: {
  outcome: ConversationSummary["outcome"];
}) => {
  if (outcome === null) {
    return <span className="text-muted-foreground">Ongoing</span>;
  }

  const badge = outcomeBadges[outcome];

  return (
    <Badge className={badge.className} variant={badge.variant}>
      {badge.label}
    </Badge>
  );
};
