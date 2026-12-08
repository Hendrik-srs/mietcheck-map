/**
 * Reads a number the way people in Germany type it: "62,5", "1.250",
 * "1.250,50 €" — and also "62.5", because phones and habits vary.
 *
 * `<input type="number">` is no help here: what it accepts depends on the
 * browser's language, and it silently turns "1.250" into 1.25.
 */
export function parseGermanNumber(text: string): number {
  const s = text.replace(/[\s€]|m²/g, "");
  if (!/^\d[\d.]*(,\d+)?$/.test(s)) return NaN;
  if (s.includes(",")) return Number(s.replaceAll(".", "").replace(",", "."));
  // Dots in groups of three are thousands separators, any other dot decimal.
  return Number(/^\d{1,3}(\.\d{3})+$/.test(s) ? s.replaceAll(".", "") : s);
}
