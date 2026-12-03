/** Stable anchor for a heading: lower case, no accents, words joined by dashes. */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[`*_]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Level-2 headings of a Markdown document, outside fenced code blocks. */
export function outline(markdown: string): { id: string; title: string }[] {
  const headings: { id: string; title: string }[] = [];
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced) continue;
    const match = /^## (.+?)\s*$/.exec(line);
    if (match) {
      const title = match[1]!.replace(/`([^`]*)`/g, '$1');
      headings.push({ id: slugify(title), title });
    }
  }
  return headings;
}
