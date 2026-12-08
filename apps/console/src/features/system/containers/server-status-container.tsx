import { useQuery } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Spinner } from "@/shared/components/ui/spinner";
import { orpc } from "@/shared/lib/orpc";

export const ServerStatusContainer = () => {
  const ping = useQuery(
    orpc.system.ping.queryOptions({ input: { from: "console" } })
  );

  if (ping.isPending) {
    return (
      <p className="text-muted-foreground flex items-center gap-2">
        <Spinner />
        Checking the server…
      </p>
    );
  }

  if (ping.isError) {
    return (
      <Alert className="max-w-xl" variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>We couldn't reach the server</AlertTitle>
        <AlertDescription>Start it, then reload this page.</AlertDescription>
      </Alert>
    );
  }

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Server</CardTitle>
        <CardDescription>
          The console talks to the server over RPC.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center gap-3">
        <Badge variant="resolved">Connected</Badge>
        <code className="text-mono text-muted-foreground font-mono">
          {ping.data.serverTime}
        </code>
      </CardContent>
    </Card>
  );
};
