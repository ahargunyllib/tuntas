import { format, formatDistanceToNowStrict } from "date-fns";

export const RelativeTime = ({ value }: { value: string }) => {
  const date = new Date(value);

  return (
    <time dateTime={value} title={format(date, "d MMM yyyy, HH:mm")}>
      {formatDistanceToNowStrict(date, { addSuffix: true })}
    </time>
  );
};
