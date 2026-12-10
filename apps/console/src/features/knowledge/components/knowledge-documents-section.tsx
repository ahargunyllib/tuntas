import type { ReactNode } from "react";

export const KnowledgeDocumentsSection = ({
  usage,
  children,
}: {
  usage: ReactNode;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-4">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-heading">Documents</h2>
        <p className="text-muted-foreground max-w-2xl">
          Documents and Q&A entries share one knowledge limit, so every answer
          can read all of it.
        </p>
      </div>
      {usage}
    </div>
    {children}
  </section>
);
