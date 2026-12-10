import type { AiReplyRating as Rating } from "@tuntas/contracts";
import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/shared/components/ui/button";

const ratingLabel = (rating: Rating | null) => {
  if (rating === null) {
    return "Rate this reply:";
  }

  return rating.rating === "good" ? "Rated good" : "Rated bad";
};

export const AiReplyRating = ({
  rating,
  isSaving,
  onRateGood,
  onRateBad,
  correctionAction,
}: {
  rating: Rating | null;
  isSaving: boolean;
  onRateGood: () => void;
  onRateBad: () => void;
  correctionAction: ReactNode;
}) => (
  <div className="flex max-w-xl flex-col items-end gap-2">
    <div className="text-small text-muted-foreground flex items-center gap-1">
      <span>{ratingLabel(rating)}</span>
      <Button
        aria-label="Good reply"
        aria-pressed={rating?.rating === "good"}
        className="pointer-coarse:size-11"
        disabled={isSaving}
        onClick={onRateGood}
        size="icon-sm"
        variant={rating?.rating === "good" ? "secondary" : "ghost"}
      >
        <ThumbsUpIcon />
      </Button>
      <Button
        aria-label="Bad reply"
        aria-pressed={rating?.rating === "bad"}
        className="pointer-coarse:size-11"
        disabled={isSaving}
        onClick={onRateBad}
        size="icon-sm"
        variant={rating?.rating === "bad" ? "secondary" : "ghost"}
      >
        <ThumbsDownIcon />
      </Button>
    </div>
    {rating?.correction === null || rating === null ? null : (
      <div className="bg-surface-sunken flex flex-col items-start gap-2 rounded-md px-3 py-2">
        <p className="text-small text-muted-foreground">Correction</p>
        <p>{rating.correction}</p>
        {correctionAction}
      </div>
    )}
  </div>
);
