import { formatCharacters } from "../utils/knowledge-errors";

export const KnowledgeUsage = ({
  characters,
  limit,
}: {
  characters: number;
  limit: number;
}) => {
  const share = Math.min(characters / limit, 1);

  return (
    <div className="flex w-full flex-col gap-1.5 sm:w-64">
      <div
        aria-label="Knowledge used"
        aria-valuemax={limit}
        aria-valuemin={0}
        aria-valuenow={characters}
        className="bg-surface-sunken h-1.5 overflow-hidden rounded-full"
        role="meter"
      >
        <div
          className={share >= 0.9 ? "bg-attention h-full" : "bg-brand h-full"}
          style={{ width: `${String(share * 100)}%` }}
        />
      </div>
      <p className="text-small text-muted-foreground">
        {formatCharacters(characters)} of {formatCharacters(limit)} characters
        used
      </p>
    </div>
  );
};
