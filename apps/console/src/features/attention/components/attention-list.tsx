import { Link } from "@tanstack/react-router";
import { ArrowRightIcon } from "lucide-react";

import { cn } from "@/shared/lib/utils";

import type { AttentionItem } from "../utils/attention-items";

export const AttentionList = ({ items }: { items: AttentionItem[] }) => (
  <section aria-labelledby="attention-heading" className="flex flex-col gap-3">
    <h2 className="text-heading" id="attention-heading">
      Needs your attention
    </h2>
    <ul className="bg-card grid overflow-hidden rounded-md border sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <li
          className="border-t first:border-t-0 sm:border-t-0 sm:border-l sm:first:border-l-0"
          key={item.key}
        >
          <Link
            className="hover:bg-muted focus-visible:ring-ring/50 flex h-full flex-col gap-1 p-4 outline-none focus-visible:ring-[3px]"
            to={item.to}
          >
            <span
              className={cn(
                "text-title tabular-nums",
                item.key === "unclaimed_tickets" && "text-attention"
              )}
            >
              {item.count}
            </span>
            <span>{item.label}</span>
            <span className="text-primary mt-auto inline-flex items-center gap-1 pt-1 text-sm font-medium">
              {item.action}
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  </section>
);
