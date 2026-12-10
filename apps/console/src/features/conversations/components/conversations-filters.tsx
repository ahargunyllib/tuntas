import { conversationOutcomeSchema } from "@tuntas/contracts";
import type { ConversationOutcome } from "@tuntas/contracts";
import { SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/shared/components/ui/input-group";
import { Tabs, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";

import type { ConversationFilter } from "../types/conversation-filter";

const SEARCH_DELAY_MS = 300;

const SEARCH_MAX_LENGTH = 100;

const ALL_OUTCOMES = "all";

const outcomeTabs = [
  { value: ALL_OUTCOMES, label: "All" },
  { value: "ai_answered", label: "Answered by AI" },
  { value: "escalated", label: "Escalated" },
  { value: "abandoned", label: "Abandoned" },
] as const;

const searchedName = (text: string) => {
  const name = text.trim();

  return name === "" ? null : name;
};

export const ConversationsFilters = ({
  filter,
  onOutcomeChange,
  onCustomerNameChange,
}: {
  filter: ConversationFilter;
  onOutcomeChange: (outcome: ConversationOutcome | null) => void;
  onCustomerNameChange: (customerName: string | null) => void;
}) => {
  const [draft, setDraft] = useState(filter.customerName ?? "");
  const [shown, setShown] = useState(filter.customerName);

  if (filter.customerName !== shown) {
    setShown(filter.customerName);
    setDraft(filter.customerName ?? "");
  }

  useEffect(() => {
    const next = searchedName(draft);

    const timer =
      next === filter.customerName
        ? undefined
        : setTimeout(() => {
            onCustomerNameChange(next);
          }, SEARCH_DELAY_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [draft, filter.customerName, onCustomerNameChange]);

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <Tabs
        onValueChange={(value) => {
          const outcome = conversationOutcomeSchema.safeParse(value);

          onOutcomeChange(outcome.success ? outcome.data : null);
        }}
        value={filter.outcome ?? ALL_OUTCOMES}
      >
        <TabsList aria-label="Outcome" className="w-full md:w-fit">
          {outcomeTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <InputGroup className="md:max-w-xs">
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Search by customer name"
          maxLength={SEARCH_MAX_LENGTH}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          placeholder="Search by customer name"
          type="search"
          value={draft}
        />
      </InputGroup>
    </div>
  );
};
