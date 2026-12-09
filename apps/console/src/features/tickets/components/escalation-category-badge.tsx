import type { Ticket } from "@tuntas/contracts";

import { Badge } from "@/shared/components/ui/badge";

const categoryLabels = {
  missing_knowledge: "Missing knowledge",
  needs_action: "Needs the team",
  asked_for_person: "Asked for a person",
  suspicious_request: "Suspicious request",
  ai_unavailable: "AI unavailable",
} as const;

export const EscalationCategoryBadge = ({
  category,
}: {
  category: NonNullable<Ticket["escalationCategory"]>;
}) => (
  <Badge className="w-fit" variant="outline">
    {categoryLabels[category]}
  </Badge>
);
