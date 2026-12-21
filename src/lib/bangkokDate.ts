const HAS_TIMEZONE_RE = /(?:[zZ]|[+-]\d{2}:?\d{2})$/;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const NAIVE_DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;

/**
 * Parse a transaction date into a Date instant anchored to Asia/Bangkok (+07:00)
 * when no explicit timezone offset is present (e.g. values from `<input type="datetime-local">`
 * such as "2026-12-20T21:48"). Prevents UTC servers (such as Vercel) from interpreting
 * local Bangkok timestamps as UTC and shifting 17:00-23:59 transactions into the next day.
 */
export function parseBangkokDate(input: string | Date | number): Date {
  if (input instanceof Date) return input;
  if (typeof input === "number") return new Date(input);
  const raw = String(input || "").trim();
  if (!raw) return new Date(NaN);

  if (HAS_TIMEZONE_RE.test(raw)) {
    return new Date(raw);
  }
  if (DATE_ONLY_RE.test(raw)) {
    return new Date(`${raw}T00:00:00+07:00`);
  }
  if (NAIVE_DATETIME_RE.test(raw)) {
    return new Date(`${raw.replace(" ", "T")}+07:00`);
  }
  return new Date(raw);
}

/**
 * Extract calendar date parts (year, 0-indexed month, day) in Asia/Bangkok timezone.
 */
export function getBangkokDateParts(input: string | Date | number): {
  year: number;
  month: number;
  day: number;
} {
  const d = parseBangkokDate(input);
  if (Number.isNaN(d.getTime())) {
    return { year: NaN, month: NaN, day: NaN };
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);

  return {
    year: Number(parts.find((p) => p.type === "year")?.value),
    month: Number(parts.find((p) => p.type === "month")?.value) - 1,
    day: Number(parts.find((p) => p.type === "day")?.value),
  };
}
