import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/shared/lib/orpc";

export const ServerStatusContainer = () => {
  const ping = useQuery(
    orpc.system.ping.queryOptions({ input: { from: "console" } })
  );

  if (ping.isPending) {
    return <p>Checking the server…</p>;
  }
  if (ping.isError) {
    return (
      <p>We couldn't reach the server. Start it, then reload this page.</p>
    );
  }
  return (
    <p>
      Connected to the server. Server time:{" "}
      <code className="mono">{ping.data.serverTime}</code>
    </p>
  );
};
