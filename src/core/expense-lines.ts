/** Many expenses typed one per line, such as "Rent, 5000". */
export function readExpenseLines(text: string): { rows: { description: string; amount: number }[]; errors: string[] } {
  const rows: { description: string; amount: number }[] = [];
  const errors: string[] = [];
  text.split('\n').forEach((line, index) => {
    if (!line.trim()) return;
    // The amount is whatever number ends the line, with or without a currency sign or thousands commas.
    const found = /^(.*?)\s*,\s*[^\d\s,.\-]{0,3}\s*(\d[\d,]*(?:\.\d+)?)\s*$/.exec(line.trim());
    const amount = Number(found?.[2]?.replaceAll(',', ''));
    const description = found?.[1]?.trim() ?? '';
    if (!description || !(amount > 0)) errors.push(`Line ${index + 1}: write it as name, amount.`);
    else rows.push({ description: description.slice(0, 300), amount });
  });
  return { rows, errors };
}
