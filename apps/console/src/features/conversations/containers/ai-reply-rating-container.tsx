import type { ConversationMessage, QaEntryInput } from "@tuntas/contracts";
import { Fragment, useId, useState } from "react";
import type { ReactNode } from "react";

import { AiReplyRating } from "../components/ai-reply-rating";
import { RateReplyDialog } from "../components/rate-reply-dialog";
import { useRateReply } from "../hooks/use-rate-reply";

type AiMessage = Extract<ConversationMessage, { author: "ai" }>;

export const AiReplyRatingContainer = ({
  conversationId,
  message,
  question,
  qaEntryActionFor,
}: {
  conversationId: string;
  message: AiMessage;
  question: string;
  qaEntryActionFor: (prefill: QaEntryInput) => ReactNode;
}) => {
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [correction, setCorrection] = useState("");
  const rate = useRateReply(conversationId);

  const { rating } = message;

  return (
    <>
      <AiReplyRating
        correctionAction={
          rating?.correction === null || rating === null ? null : (
            <Fragment key={rating.ratedAt}>
              {qaEntryActionFor({ question, answer: rating.correction })}
            </Fragment>
          )
        }
        isSaving={rate.isPending}
        onRateBad={() => {
          setCorrection(rating?.correction ?? "");
          setOpen(true);
        }}
        onRateGood={() => {
          rate.mutate({
            messageId: message.messageId,
            rating: "good",
            correction: null,
          });
        }}
        rating={rating}
      />
      <RateReplyDialog
        correction={correction}
        formId={formId}
        isSaving={rate.isPending}
        onCorrectionChange={setCorrection}
        onOpenChange={setOpen}
        onSubmit={() => {
          const trimmed = correction.trim();

          rate.mutate(
            {
              messageId: message.messageId,
              rating: "bad",
              correction: trimmed === "" ? null : trimmed,
            },
            {
              onSuccess: () => {
                setOpen(false);
              },
            }
          );
        }}
        open={open}
      />
    </>
  );
};
