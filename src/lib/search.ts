/** Every word in the query must appear somewhere in the fields. */
export function matches(query: string, ...fields: string[]): boolean {
  const text = fields.join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}
