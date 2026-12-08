import type { ReactNode } from "react";

export const ShowcaseSection = ({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-4">
    <div className="flex flex-col gap-1">
      <h2 className="text-heading">{title}</h2>
      {description === undefined ? null : (
        <p className="text-small text-muted-foreground">{description}</p>
      )}
    </div>
    {children}
  </section>
);
