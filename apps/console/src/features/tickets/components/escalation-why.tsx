import type { QueuedTicket } from "@tuntas/contracts";

import { Badge } from "@/shared/components/ui/badge";

import { EscalationCategoryBadge } from "./escalation-category-badge";

export const EscalationWhy = ({
  escalationCategory,
  approvalPending,
}: Pick<QueuedTicket, "escalationCategory" | "approvalPending">) => (
  <span className="flex flex-wrap gap-1">
    {escalationCategory === null ? null : (
      <EscalationCategoryBadge category={escalationCategory} />
    )}
    {approvalPending ? <Badge variant="attention">Needs approval</Badge> : null}
  </span>
);
