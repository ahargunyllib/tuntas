import type { Ticket } from "@tuntas/contracts";
import { ChevronRightIcon } from "lucide-react";

import { Badge } from "@/shared/components/ui/badge";

import { formatToolResult } from "../utils/format-tool-result";

type ToolCall = Ticket["handoffSummary"]["toolCalls"][number];

const inputText = (input: ToolCall["input"]) =>
  Object.entries(input)
    .map(([name, value]) => `${name}: ${JSON.stringify(value)}`)
    .join(", ");

export const ToolCalls = ({ toolCalls }: { toolCalls: ToolCall[] }) => (
  <ol className="divide-border flex flex-col divide-y border-y">
    {toolCalls.map((call, index) => (
      <li key={`${String(index)}-${call.tool}`}>
        <details className="group">
          <summary className="hover:bg-muted/50 flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
            />
            <span className="font-mono font-medium break-all">{call.tool}</span>
            <Badge
              className="ml-auto"
              variant={call.outcome === "succeeded" ? "outline" : "destructive"}
            >
              {call.outcome === "succeeded" ? "Succeeded" : "Failed"}
            </Badge>
          </summary>
          <div className="flex flex-col gap-1.5 pb-3 pl-6">
            {Object.keys(call.input).length > 0 && (
              <span className="text-muted-foreground font-mono text-xs break-all">
                {inputText(call.input)}
              </span>
            )}
            <pre className="bg-surface-sunken max-h-60 overflow-auto rounded-sm p-2 font-mono text-xs">
              {formatToolResult(call.result)}
            </pre>
          </div>
        </details>
      </li>
    ))}
  </ol>
);
