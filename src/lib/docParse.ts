// Turns raw OCR text from a photographed document into form-fillable hints.
// Pure text parsing — OCR itself lives in ocr.ts.

export interface DocumentHints {
  expirationDate?: string; // ISO yyyy-mm-dd
  docNumber?: string;
}

const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};
const MONTH = "JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC";

const ISO_DATE     = new RegExp(String.raw`\b((?:19|20)\d{2})-(\d{2})-(\d{2})\b`, "g");
const DAY_MON_YEAR = new RegExp(String.raw`\b(\d{1,2})\s+(${MONTH})[A-Z]*\.?,?\s+((?:19|20)\d{2})\b`, "g");
const MON_DAY_YEAR = new RegExp(String.raw`\b(${MONTH})[A-Z]*\.?,?\s+(\d{1,2}),?\s+((?:19|20)\d{2})\b`, "g");
// Dash is safe here: the dashed ID formats below all use 3+ digit groups,
// which `\d{1,2}` can never match.
const NUMERIC_DATE = new RegExp(String.raw`\b(\d{1,2})[/.-](\d{1,2})[/.-]((?:19|20)\d{2})\b`, "g");

const EXPIRY_KEYWORDS = /EXPIR|VALID\s*(?:UNTIL|THRU|TO)\b|\bEXP\b/;

// Known ID-number formats, most specific first. The dashed layouts are
// Philippine government IDs (TIN, PhilHealth, SSS, UMID, driver's license);
// the last pattern matches passport numbers (e.g. P1234567A).
const DOC_NUMBER_PATTERNS = [
  /\b\d{3}-\d{3}-\d{3}(?:-\d{3})?\b/, // TIN
  /\b\d{2}-\d{9}-\d\b/,               // PhilHealth
  /\b\d{2}-\d{7}-\d\b/,               // SSS
  /\b\d{4}-\d{7}-\d\b/,               // UMID CRN
  /\b[A-Z]\d{2}-\d{2}-\d{6}\b/,       // driver's license
  /\b[A-Z]{1,2}\d{7}[A-Z]?\b/,        // passport
];

interface DateCandidate {
  iso: string;
  time: number;
  nearExpiryKeyword: boolean;
}

function toIso(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
}

function datesInLine(line: string): Array<{ year: number; month: number; day: number }> {
  const found: Array<{ year: number; month: number; day: number }> = [];
  for (const [, y, m, d] of line.matchAll(ISO_DATE)) {
    found.push({ year: +y, month: +m, day: +d });
  }
  for (const [, d, mon, y] of line.matchAll(DAY_MON_YEAR)) {
    found.push({ year: +y, month: MONTHS[mon], day: +d });
  }
  for (const [, mon, d, y] of line.matchAll(MON_DAY_YEAR)) {
    found.push({ year: +y, month: MONTHS[mon], day: +d });
  }
  for (const [, a, b, y] of line.matchAll(NUMERIC_DATE)) {
    // 13/01/2030 can only be day-first; otherwise assume month-first,
    // the common order on Philippine documents.
    const dayFirst = +a > 12;
    found.push({ year: +y, month: dayFirst ? +b : +a, day: dayFirst ? +a : +b });
  }
  return found;
}

/**
 * Pick the expiration date from OCR text. A date on (or right below) a line
 * mentioning expiry wins; otherwise the latest future date — on IDs the
 * expiry is almost always the farthest-out date printed.
 */
export function extractExpirationDate(text: string, now: Date = new Date()): string | undefined {
  const lines = text.toUpperCase().split("\n");
  const candidates: DateCandidate[] = [];

  const lineDates = lines.map(datesInLine);
  lines.forEach((line, i) => {
    // A label counts for the line below it only when the label line holds
    // no date of its own ("Date of Expiry" printed above the value).
    const prev = lines[i - 1];
    const labelled = EXPIRY_KEYWORDS.test(line)
      || (prev !== undefined && EXPIRY_KEYWORDS.test(prev) && lineDates[i - 1].length === 0);
    for (const { year, month, day } of lineDates[i]) {
      const iso = toIso(year, month, day);
      if (iso) candidates.push({ iso, time: Date.parse(iso), nearExpiryKeyword: labelled });
    }
  });

  const labelled = candidates.filter(c => c.nearExpiryKeyword);
  const pool = labelled.length > 0
    ? labelled
    : candidates.filter(c => c.time > now.getTime());
  if (pool.length === 0) return undefined;
  return pool.reduce((a, b) => (b.time > a.time ? b : a)).iso;
}

/** Pick the first token that looks like a known ID-number format. */
export function extractDocNumber(text: string): string | undefined {
  const upper = text.toUpperCase();
  for (const pattern of DOC_NUMBER_PATTERNS) {
    const match = upper.match(pattern);
    if (match) return match[0];
  }
  return undefined;
}

export function parseDocumentHints(text: string, now: Date = new Date()): DocumentHints {
  return {
    expirationDate: extractExpirationDate(text, now),
    docNumber: extractDocNumber(text),
  };
}
