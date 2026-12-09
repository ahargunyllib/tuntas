import type { Ticket } from "@tuntas/contracts";

import { Badge } from "@/shared/components/ui/badge";

type ToolCall = Ticket["handoffSummary"]["toolCalls"][number];

const inputText = (input: ToolCall["input"]) =>
  Object.entries(input)
    .map(([name, value]) => `${name}: ${JSON.stringify(value)}`)
    .join(", ");

export const ToolCalls = ({ toolCalls }: { toolCalls: ToolCall[] }) => (
  <ol className="flex flex-col gap-3">
    {toolCalls.map((call, index) => (
      <li
        className="flex flex-col gap-1.5"
        key={`${String(index)}-${call.tool}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-medium">{call.tool}</span>
          <Badge
            variant={call.outcome === "succeeded" ? "resolved" : "destructive"}
          >
            {call.outcome === "succeeded" ? "Succeeded" : "Failed"}
          </Badge>
        </div>
        {Object.keys(call.input).length > 0 && (
          <span className="text-muted-foreground font-mono text-xs break-all">
            {inputText(call.input)}
          </span>
        )}
        <pre className="bg-surface-sunken text-small max-h-40 overflow-auto rounded-sm p-2 font-mono text-xs break-all whitespace-pre-wrap">
          {call.result === "" ? "(empty response)" : call.result}
        </pre>
      </li>
    ))}
  </ol>
);
