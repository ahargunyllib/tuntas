import { Link } from "@tanstack/react-router";
import type { KnowledgeCheck, KnowledgeWarning } from "@tuntas/contracts";

import { RelativeTime } from "@/shared/components/relative-time";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Spinner } from "@/shared/components/ui/spinner";

import {
  isChecking,
  KNOWLEDGE_WARNING_KIND_TITLES,
} from "../utils/knowledge-warnings";

const CheckStatus = ({ check }: { check: KnowledgeCheck | null }) => {
  if (check === null) {
    return <>The AI checks your knowledge after each change.</>;
  }

  if (isChecking(check)) {
    return (
      <span className="inline-flex items-center gap-2">
        <Spinner />
        Checking your knowledge…
      </span>
    );
  }

  if (check.status === "failed") {
    return <>The last check failed. It runs again after your next change.</>;
  }

  return check.finishedAt === null ? null : (
    <>
      Checked <RelativeTime value={check.finishedAt} />.
    </>
  );
};

const WarningSources = ({ warning }: { warning: KnowledgeWarning }) => (
  <ul className="text-small flex flex-wrap gap-x-3 gap-y-1">
    {warning.sources.map((source) =>
      source.kind === "knowledge_document" ? (
        <li key={source.knowledgeDocumentId}>
          <Link
            className="underline-offset-4 hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
            params={{ id: source.knowledgeDocumentId }}
            to="/knowledge/$id"
          >
            {source.title}
          </Link>
        </li>
      ) : (
        <li className="text-muted-foreground" key={source.qaEntryId}>
          Q&A: “{source.question}”
        </li>
      )
    )}
  </ul>
);

export const KnowledgeWarningsCard = ({
  check,
  warnings,
  dismissingId,
  onDismiss,
}: {
  check: KnowledgeCheck | null;
  warnings: KnowledgeWarning[];
  dismissingId: string | null;
  onDismiss: (warning: KnowledgeWarning) => void;
}) => (
  <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        Knowledge warnings
        {warnings.length === 0 ? null : (
          <Badge variant="attention">{warnings.length} open</Badge>
        )}
      </CardTitle>
      <CardDescription>
        <CheckStatus check={check} />
      </CardDescription>
    </CardHeader>
    <CardContent>
      {warnings.length === 0 ? (
        <p className="text-muted-foreground">
          No conflicting, outdated, or unclear knowledge found.
        </p>
      ) : (
        <ul className="divide-border flex flex-col divide-y">
          {warnings.map((warning) => (
            <li
              className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
              key={warning.knowledgeWarningId}
            >
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="attention">
                    {KNOWLEDGE_WARNING_KIND_TITLES[warning.kind]}
                  </Badge>
                  <p className="font-medium">{warning.reason}</p>
                </div>
                <blockquote className="text-muted-foreground border-border border-l-2 pl-3 whitespace-pre-line">
                  {warning.passage}
                </blockquote>
                <WarningSources warning={warning} />
              </div>
              <Button
                disabled={dismissingId === warning.knowledgeWarningId}
                onClick={() => {
                  onDismiss(warning);
                }}
                size="sm"
                variant="ghost"
              >
                Dismiss
              </Button>
            </li>
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);
