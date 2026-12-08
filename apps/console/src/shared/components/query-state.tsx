import { CircleAlertIcon } from "lucide-react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
import { Spinner } from "@/shared/components/ui/spinner";

export const LoadingState = ({ label }: { label: string }) => (
  <p className="text-muted-foreground flex items-center gap-2">
    <Spinner />
    {label}
  </p>
);

export const LoadError = ({ title }: { title: string }) => (
  <Alert className="max-w-xl" variant="destructive">
    <CircleAlertIcon />
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription>Reload the page to try again.</AlertDescription>
  </Alert>
);
