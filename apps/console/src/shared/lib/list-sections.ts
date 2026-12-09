const headingLine = /^#{1,6}[ \t]+(?<title>.+?)[ \t#]*$/gmu;

export const listSections = (body: string) =>
  Array.from(body.matchAll(headingLine), (match) => match.groups?.title ?? "")
    .map((title) => title.trim())
    .filter((title) => title.length > 0);
