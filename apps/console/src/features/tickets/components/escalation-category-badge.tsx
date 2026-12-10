import { Badge } from "@/shared/components/ui/badge";
import { escalationCategoryLabels } from "@/shared/lib/escalation-categories";
import type { EscalationCategory } from "@/shared/lib/escalation-categories";

export const EscalationCategoryBadge = ({
  category,
}: {
  category: EscalationCategory;
}) => (
  <Badge className="w-fit" variant="outline">
    {escalationCategoryLabels[category]}
  </Badge>
);
