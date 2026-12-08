const sectionHeading = /^##\s+(?<title>.+?)\s*$/gmu;

export const listSections = (body: string) =>
  Array.from(
    body.matchAll(sectionHeading),
    (match) => match.groups?.title ?? ""
  );
