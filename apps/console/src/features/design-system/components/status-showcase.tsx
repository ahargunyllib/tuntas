import {
  CircleAlertIcon,
  FileWarningIcon,
  PlusIcon,
  TriangleAlertIcon,
} from "lucide-react";

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
import { Badge } from "@/shared/components/ui/badge";
import type { badgeVariants } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { toast } from "@/shared/components/ui/toast";

import { ShowcaseSection } from "./showcase-section";

type BadgeVariant = NonNullable<Parameters<typeof badgeVariants>[0]>["variant"];

const ticketStates: { label: string; variant: BadgeVariant }[] = [
  { label: "Open", variant: "attention" },
  { label: "Needs approval", variant: "attention" },
  { label: "In progress · Dimas", variant: "active" },
  { label: "Waiting on customer", variant: "muted" },
  { label: "Resolved", variant: "resolved" },
  { label: "Closed", variant: "muted" },
  { label: "Tool call failed", variant: "destructive" },
];

export const StatusShowcase = () => (
  <>
    <ShowcaseSection
      description="One primary button per view. Buttons start with a verb."
      title="Buttons"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button>Approve refund</Button>
        <Button variant="outline">Release to queue</Button>
        <Button variant="secondary">Save draft</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="destructive">Reject</Button>
        <Button variant="link">View sources</Button>
        <Button size="sm" variant="outline">
          <PlusIcon data-icon="inline-start" />
          Add document
        </Button>
        <Button disabled>Claim ticket</Button>
      </div>
    </ShowcaseSection>

    <ShowcaseSection
      description="Status colors only ever mean a status, and every badge carries its label."
      title="Ticket status badges"
    >
      <div className="flex flex-wrap gap-2">
        {ticketStates.map((state) => (
          <Badge key={state.label} variant={state.variant}>
            {state.label}
          </Badge>
        ))}
        <Badge variant="outline">get_order_status</Badge>
      </div>
    </ShowcaseSection>

    <ShowcaseSection title="Alerts">
      <div className="grid max-w-2xl gap-3">
        <Alert variant="attention">
          <TriangleAlertIcon />
          <AlertTitle>Two documents disagree on the refund window</AlertTitle>
          <AlertDescription>
            Return policy (2025) says 14 days. FAQ says 30 days. The AI won't
            quote either until you pick one.
          </AlertDescription>
          <AlertAction>
            <Button size="sm" variant="outline">
              Review
            </Button>
          </AlertAction>
        </Alert>
        <Alert variant="attention">
          <FileWarningIcon />
          <AlertTitle>Shipping rates may be outdated</AlertTitle>
          <AlertDescription>
            Last updated 8 months ago. Upload a new version or confirm it is
            still correct.
          </AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>We couldn't read pricing.pdf</AlertTitle>
          <AlertDescription>
            The file looks scanned. Upload a text PDF or paste the content.
          </AlertDescription>
        </Alert>
        <Alert>
          <AlertTitle>AI escalated 3 tickets today</AlertTitle>
          <AlertDescription>
            All three asked for refunds above the approval limit.
          </AlertDescription>
        </Alert>
      </div>
    </ShowcaseSection>

    <ShowcaseSection title="Toasts">
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            toast.add({
              type: "success",
              title: "Document added",
              description: "Return policy.pdf is ready for the AI to use.",
            });
          }}
          variant="outline"
        >
          Success
        </Button>
        <Button
          onClick={() => {
            toast.add({
              type: "warning",
              title: "Refund needs approval",
              description: "Rina asked for $24 back on order #1042.",
            });
          }}
          variant="outline"
        >
          Warning
        </Button>
        <Button
          onClick={() => {
            toast.add({
              type: "error",
              title: "We couldn't save the policy",
              description: "Check your connection, then try again.",
            });
          }}
          variant="outline"
        >
          Error
        </Button>
      </div>
    </ShowcaseSection>
  </>
);
