export function cleanAuthorBio(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  let text = raw.replace(/\r\n/g, '\n');

  // Remove reference-style link definitions like `[1]: https://example.com`
  text = text.replace(/^\s*\[\d+\]:\s*\S+.*$/gm, '');
  // Replace inline markdown links `[label](url)` with `label`
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  // Remove reference brackets like `[1]` or `[source][1]`
  text = text.replace(/\[([^\]]+)\]\[\d+\]/g, '$1');
  text = text.replace(/\[\d+\]/g, '');
  // Strip markdown emphasis (`**bold**`, `*italic*`, `_italic_`)
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/\*([^*]+)\*/g, '$1');
  text = text.replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:!?]|$)/g, '$1$2');
  // Remove horizontal rules or trailing Wikipedia attribution lines
  text = text.replace(/^\s*-{3,}\s*$/gm, '');
  text = text.replace(/\n+\s*(?:From Wikipedia|Source:|Wikipedia\b)[\s\S]*$/i, '');
  // Collapse excessive whitespace and blank lines
  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim())
    .filter(Boolean)
    .join('\n\n')
    .trim();

  return text || undefined;
}

export function formatAuthorLifespan(birthDate?: string, deathDate?: string): string | undefined {
  const year = (value?: string) => value?.match(/\b(1\d{3}|20\d{2})\b/)?.[1];
  const birth = year(birthDate);
  const death = year(deathDate);
  if (birth && death) return `${birth} – ${death}`;
  if (birth) return `Nasc. ${birth}`;
  return undefined;
}

export function getAuthorInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => /[\p{L}\p{N}]/u.test(part));
  if (parts.length === 0) return 'A';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}
