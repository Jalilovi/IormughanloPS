// Return the canonical label from this question's own option list. Foreign-language
// papers use uppercase labels; other papers may use lowercase or Georgian labels.
export function normalizeSheetChoice(answer, choices) {
  const value = String(answer ?? '').trim();
  if (!value) return '';
  if (/^[1-9]\d*$/.test(value)) return choices[Number(value) - 1] ?? null;
  return choices.find((choice) => choice.toLowerCase() === value.toLowerCase()) ?? null;
}
