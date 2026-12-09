import { TriangleAlertIcon } from "lucide-react";

import { Badge } from "@/shared/components/ui/badge";

import { warningCountLabel } from "../utils/knowledge-warnings";

export const KnowledgeWarningBadge = ({ count }: { count: number }) =>
  count === 0 ? null : (
    <Badge variant="attention">
      <TriangleAlertIcon data-icon="inline-start" />
      {warningCountLabel(count)}
    </Badge>
  );
