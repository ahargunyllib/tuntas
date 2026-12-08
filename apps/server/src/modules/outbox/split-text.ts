const BOUNDARIES = ["\n\n", "\n", " "] as const;

const LAST_SINGLE_UNIT_CODE_POINT = 0xff_ff;

const startsSurrogatePair = (text: string, index: number) =>
  (text.codePointAt(index) ?? 0) > LAST_SINGLE_UNIT_CODE_POINT;

const findCut = (text: string, limit: number) => {
  const earliestUsefulCut = Math.floor(limit / 2);

  for (const boundary of BOUNDARIES) {
    const at = text.lastIndexOf(boundary, limit - boundary.length + 1);

    if (at >= earliestUsefulCut) {
      return { end: at, next: at + boundary.length };
    }
  }

  const end = startsSurrogatePair(text, limit - 1) ? limit - 1 : limit;

  return { end, next: end };
};

export const splitText = (text: string, limit: number): string[] => {
  if (text.length <= limit) {
    return [text];
  }

  const parts: string[] = [];
  let rest = text.trim();

  while (rest.length > limit) {
    const { end, next } = findCut(rest, limit);
    parts.push(rest.slice(0, end).trimEnd());
    rest = rest.slice(next).trimStart();
  }

  return rest === "" ? parts : [...parts, rest];
};
