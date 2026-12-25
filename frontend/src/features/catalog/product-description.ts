/** One row of the Details section: "Size: 24 cm" has a label, a plain line has none. */
export type DetailRow = { label: string | null; value: string };

/**
 * A product's description as written in the dashboard: the text on top, then one detail per line
 * starting with "-". The text introduces the piece; the details fill the Details section.
 */
export function splitDescription(description: string): { intro: string; details: DetailRow[] } {
  const intro: string[] = [];
  const details: DetailRow[] = [];
  for (const line of description.split('\n').map((l) => l.trim())) {
    const detail = /^[-•]\s+(.+)$/.exec(line)?.[1];
    if (!detail) {
      if (line) intro.push(line);
      continue;
    }
    const labelled = /^([^:]{1,24}):\s+(.+)$/.exec(detail);
    details.push({ label: labelled?.[1] ?? null, value: labelled?.[2] ?? detail });
  }
  return { intro: intro.join(' '), details };
}
