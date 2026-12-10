import type { ReactNode } from "react";

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/shared/components/ui/tabs";
import { useMediaQuery } from "@/shared/hooks/use-media-query";

type CaseTab = "conversation" | "ticket";

export const CaseLayout = ({
  header,
  conversation,
  ticket,
  firstTab,
}: {
  header: ReactNode;
  conversation: ReactNode;
  ticket: ReactNode;
  firstTab: CaseTab;
}) => {
  const sideBySide = useMediaQuery("(min-width: 80rem)");

  if (ticket === null) {
    return (
      <>
        {header}
        {conversation}
      </>
    );
  }

  return (
    <>
      {header}
      {sideBySide ? (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,28rem)] items-start gap-8">
          {conversation}
          <aside
            aria-label="Ticket"
            className="sticky top-6 flex max-h-[calc(100svh-3rem)] flex-col gap-6 overflow-y-auto *:shrink-0"
          >
            {ticket}
          </aside>
        </div>
      ) : (
        <Tabs className="gap-6" defaultValue={firstTab}>
          <TabsList className="w-full group-data-horizontal/tabs:h-11">
            <TabsTrigger value="conversation">Conversation</TabsTrigger>
            <TabsTrigger value="ticket">Ticket</TabsTrigger>
          </TabsList>
          <TabsContent value="conversation">{conversation}</TabsContent>
          <TabsContent className="flex flex-col gap-6" value="ticket">
            {ticket}
          </TabsContent>
        </Tabs>
      )}
    </>
  );
};
