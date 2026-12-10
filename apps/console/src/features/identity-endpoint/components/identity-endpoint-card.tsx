import { Link } from "@tanstack/react-router";
import type { IdentityEndpoint } from "@tuntas/contracts";
import { PencilIcon, Trash2Icon, UserCheckIcon } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/components/ui/alert-dialog";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Spinner } from "@/shared/components/ui/spinner";

const RemoveEndpointButton = ({
  isRemoving,
  onRemove,
}: {
  isRemoving: boolean;
  onRemove: () => void;
}) => {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog onOpenChange={setOpen} open={open}>
      <AlertDialogTrigger
        render={
          <Button
            aria-label="Remove the identity endpoint"
            disabled={isRemoving}
            size="icon"
            variant="ghost"
          />
        }
      >
        {isRemoving ? <Spinner /> : <Trash2Icon />}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-danger-soft text-danger">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Remove the identity endpoint?</AlertDialogTitle>
          <AlertDialogDescription>
            New links from your site stop working, and its secret header is
            deleted. Customers who already linked their account stay verified.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep endpoint</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
            variant="destructive"
          >
            Remove endpoint
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export const IdentityEndpointCard = ({
  identityEndpoint,
  isRemoving,
  onRemove,
}: {
  identityEndpoint: IdentityEndpoint | null;
  isRemoving: boolean;
  onRemove: () => void;
}) => (
  <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <UserCheckIcon className="size-4" />
        Customer identity
      </CardTitle>
      <CardDescription className="max-w-2xl">
        A Customer links their Telegram account by opening a one-time link from
        your site. Tuntas checks the link's token at your identity endpoint,
        then calls tools that need a verified identity with your customer
        reference.
      </CardDescription>
      <CardAction className="flex gap-1">
        <Button
          render={<Link to="/settings/identity" />}
          size="sm"
          variant="outline"
        >
          <PencilIcon data-icon="inline-start" />
          {identityEndpoint === null ? "Set endpoint" : "Change"}
        </Button>
        {identityEndpoint === null ? null : (
          <RemoveEndpointButton isRemoving={isRemoving} onRemove={onRemove} />
        )}
      </CardAction>
    </CardHeader>
    <CardContent>
      {identityEndpoint === null ? (
        <p className="text-muted-foreground">
          Not set. Customers can't link their accounts, so the AI never calls
          tools that need a verified identity.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="font-mono text-sm break-all">
            {identityEndpoint.endpoint}
          </span>
          <div className="flex flex-wrap gap-1">
            {identityEndpoint.credentialHeaderNames.length === 0 ? (
              <Badge variant="muted">No secret header</Badge>
            ) : (
              identityEndpoint.credentialHeaderNames.map((name) => (
                <Badge className="font-mono" key={name} variant="muted">
                  {name}
                </Badge>
              ))
            )}
          </div>
        </div>
      )}
    </CardContent>
  </Card>
);
