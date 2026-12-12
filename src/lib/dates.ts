export const IST_TIMEZONE = 'Asia/Kolkata';
export const EXPIRING_SOON_DAYS = 7;

export type MembershipStatus = 'Active' | 'Expiring Soon' | 'Expired';

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseISODateParts(dateStr: string): { year: number; month: number; day: number } {
  const match = DATE_ONLY_REGEX.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date string: "${dateStr}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Calendar date does not exist: "${dateStr}"`);
  }

  return { year, month, day };
}

export function formatISODateParts(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns today's YYYY-MM-DD date in Asia/Kolkata timezone.
 */
export function getTodayIST(referenceNow: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(referenceNow);
}

/**
 * Adds a number of calendar days to a YYYY-MM-DD date string using UTC calendar math
 * so DST or local browser timezone offsets never skew the resulting date.
 */
export function addDaysToDate(dateStr: string, days: number): string {
  if (!Number.isInteger(days)) {
    throw new Error(`days must be an integer, received ${days}`);
  }
  const { year, month, day } = parseISODateParts(dateStr);
  const utcMs = Date.UTC(year, month - 1, day + days);
  const result = new Date(utcMs);
  return formatISODateParts(
    result.getUTCFullYear(),
    result.getUTCMonth() + 1,
    result.getUTCDate(),
  );
}

/**
 * Computes signed whole-day difference: (targetDate - baseDate) in calendar days.
 */
export function diffCalendarDays(baseDateStr: string, targetDateStr: string): number {
  const base = parseISODateParts(baseDateStr);
  const target = parseISODateParts(targetDateStr);
  const baseUtc = Date.UTC(base.year, base.month - 1, base.day);
  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  return Math.round((targetUtc - baseUtc) / 86_400_000);
}

/**
 * Computes membership end date from start date + plan duration days.
 */
export function computeMembershipEndDate(startDateStr: string, durationDays: number): string {
  if (!Number.isInteger(durationDays) || durationDays <= 0) {
    throw new Error('Plan duration must be a positive integer.');
  }
  return addDaysToDate(startDateStr, durationDays);
}

/**
 * Computes membership status relative to a reference date (defaults to today in IST):
 * - Expired: end_date < referenceDate
 * - Expiring Soon: 0 <= (end_date - referenceDate) <= 7 days
 * - Active: (end_date - referenceDate) > 7 days
 */
export function getMembershipStatus(
  endDateStr: string,
  referenceDateStr: string = getTodayIST(),
): MembershipStatus {
  const daysRemaining = diffCalendarDays(referenceDateStr, endDateStr);
  if (daysRemaining < 0) {
    return 'Expired';
  }
  if (daysRemaining <= EXPIRING_SOON_DAYS) {
    return 'Expiring Soon';
  }
  return 'Active';
}

/**
 * Computes renewal start & end dates:
 * - If existing membership is still active (latestEndDate >= todayIST), starts from latestEndDate.
 * - Otherwise starts from todayIST.
 */
export function computeRenewalDates(
  latestEndDateStr: string | null,
  durationDays: number,
  todayIST: string = getTodayIST(),
): { startDate: string; endDate: string } {
  const isStillActive =
    latestEndDateStr !== null && diffCalendarDays(todayIST, latestEndDateStr) >= 0;
  const startDate = isStillActive ? latestEndDateStr : todayIST;
  const endDate = computeMembershipEndDate(startDate, durationDays);
  return { startDate, endDate };
}

/**
 * Formats a YYYY-MM-DD date string cleanly for display (e.g. "11 Dec 2026").
 */
export function formatDateDisplay(dateStr: string): string {
  const { year, month, day } = parseISODateParts(dateStr);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(utcDate);
}

/**
 * Formats a UTC ISO timestamp in Asia/Kolkata timezone (e.g. "11 Dec 2026, 08:30 PM").
 */
export function formatDateTimeIST(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Formats a UTC ISO timestamp to time only in Asia/Kolkata (e.g. "08:30 PM").
 */
export function formatTimeIST(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid time';
  }
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Returns the UTC ISO bounds [startUtcIso, endUtcIso) corresponding to a calendar date in Asia/Kolkata.
 */
export function getISTDayUtcBounds(dateIST: string): { startUtc: string; endUtc: string } {
  const { year, month, day } = parseISODateParts(dateIST);
  // IST is UTC+05:30 (330 minutes)
  const istOffsetMs = 330 * 60_000;
  const startUtcMs = Date.UTC(year, month - 1, day, 0, 0, 0) - istOffsetMs;
  const endUtcMs = startUtcMs + 86_400_000;
  return {
    startUtc: new Date(startUtcMs).toISOString(),
    endUtc: new Date(endUtcMs).toISOString(),
  };
}

/**
 * Returns the YYYY-MM month key in Asia/Kolkata for a UTC ISO timestamp.
 */
export function getMonthKeyIST(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid timestamp: "${isoTimestamp}"`);
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  return `${year}-${month}`;
}

/**
 * Returns an ordered array (oldest to newest) of `count` YYYY-MM keys ending at `todayIST`'s month.
 */
export function getLastNMonthKeysIST(
  count: number,
  todayIST: string = getTodayIST(),
): string[] {
  if (!Number.isInteger(count) || count <= 0) {
    return [];
  }
  const { year, month } = parseISODateParts(todayIST);
  const keys: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(year, month - 1 - offset, 1));
    const y = String(d.getUTCFullYear()).padStart(4, '0');
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    keys.push(`${y}-${m}`);
  }
  return keys;
}

/**
 * Formats a YYYY-MM key as a short label like "Dec 2026".
 */
export function formatMonthKeyShort(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const utcDate = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'short',
    year: '2-digit',
  }).format(utcDate);
}
