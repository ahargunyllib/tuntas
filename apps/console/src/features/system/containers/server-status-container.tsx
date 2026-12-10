import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/shared/lib/orpc";
import { cn } from "@/shared/lib/utils";

const states = {
  pending: { label: "Checking the server", dot: "bg-ink-muted", text: false },
  error: { label: "Server unreachable", dot: "bg-danger", text: true },
  success: { label: "Server connected", dot: "bg-brand", text: false },
} as const;

export const ServerStatusContainer = () => {
  const ping = useQuery(
    orpc.system.ping.queryOptions({ input: { from: "console" } })
  );

  const state = states[ping.status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-sm",
        state.text ? "text-danger" : "text-muted-foreground"
      )}
      role="status"
      title={state.label}
    >
      <span
        aria-hidden="true"
        className={cn("size-2 rounded-full", state.dot)}
      />
      <span className={state.text ? undefined : "sr-only"}>{state.label}</span>
    </span>
  );
};
