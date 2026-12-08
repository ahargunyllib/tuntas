import type { Ticket } from "@tuntas/contracts";
import { ChevronDownIcon, ChevronUpIcon, MinusIcon } from "lucide-react";

const urgencies = {
  high: { label: "High", Icon: ChevronUpIcon },
  normal: { label: "Normal", Icon: MinusIcon },
  low: { label: "Low", Icon: ChevronDownIcon },
} as const;

export const UrgencyLabel = ({ urgency }: { urgency: Ticket["urgency"] }) => {
  const { label, Icon } = urgencies[urgency];

  return (
    <span className="inline-flex items-center gap-1">
      <Icon aria-hidden="true" className="size-4" />
      {label}
    </span>
  );
};
