import { CircleAlertIcon, SearchXIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/components/ui/empty";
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

export const NotFoundState = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <Empty className="max-w-xl flex-none border">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <SearchXIcon />
      </EmptyMedia>
      <EmptyTitle>{title}</EmptyTitle>
      <EmptyDescription>{description}</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>{children}</EmptyContent>
  </Empty>
);
