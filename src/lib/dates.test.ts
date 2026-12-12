import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDaysToDate,
  computeMembershipEndDate,
  computeRenewalDates,
  diffCalendarDays,
  formatMonthKeyShort,
  getISTDayUtcBounds,
  getLastNMonthKeysIST,
  getMembershipStatus,
  getMonthKeyIST,
  getTodayIST,
  isLeapYear,
  parseISODateParts,
} from './dates.ts';

test('expiry calculation: computes end_date from start_date + plan duration', () => {
  assert.equal(computeMembershipEndDate('2026-01-01', 30), '2026-01-31');
  assert.equal(computeMembershipEndDate('2026-01-15', 90), '2026-04-15');
  assert.equal(computeMembershipEndDate('2025-03-01', 365), '2026-03-01');
  assert.throws(() => computeMembershipEndDate('2026-01-01', 0));
  assert.throws(() => computeMembershipEndDate('2026-01-01', -10));
});

test('expiring-soon & status calculation: Active, Expiring Soon (<= 7 days), and Expired', () => {
  const today = '2026-12-11';

  // Expired: yesterday and earlier
  assert.equal(getMembershipStatus('2026-12-10', today), 'Expired');
  assert.equal(getMembershipStatus('2026-11-01', today), 'Expired');

  // Expiring Soon: today (0 days) through 7 days ahead inclusive
  assert.equal(getMembershipStatus('2026-12-11', today), 'Expiring Soon');
  assert.equal(getMembershipStatus('2026-12-12', today), 'Expiring Soon');
  assert.equal(getMembershipStatus('2026-12-18', today), 'Expiring Soon');

  // Active: 8+ days remaining
  assert.equal(getMembershipStatus('2026-12-19', today), 'Active');
  assert.equal(getMembershipStatus('2027-06-01', today), 'Active');
});

test('renewal calculation: extends from old end_date if active, otherwise from today', () => {
  const today = '2026-12-11';

  // Still active (ends in future) -> starts from old end_date
  assert.deepEqual(computeRenewalDates('2026-12-20', 30, today), {
    startDate: '2026-12-20',
    endDate: '2027-01-19',
  });

  // Expiring today (still active today) -> starts from old end_date (today)
  assert.deepEqual(computeRenewalDates('2026-12-11', 30, today), {
    startDate: '2026-12-11',
    endDate: '2027-01-10',
  });

  // Already expired -> starts from today
  assert.deepEqual(computeRenewalDates('2026-11-30', 90, today), {
    startDate: '2026-12-11',
    endDate: '2027-03-11',
  });

  // No previous membership -> starts from today
  assert.deepEqual(computeRenewalDates(null, 30, today), {
    startDate: '2026-12-11',
    endDate: '2027-01-10',
  });
});

test('leap year handling: Feb 29, century rules, and 365-day spans', () => {
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2026), false);
  assert.equal(isLeapYear(2000), true);
  assert.equal(isLeapYear(1900), false);

  // Crossing Feb 29 in a leap year (2024)
  assert.equal(addDaysToDate('2024-02-28', 1), '2024-02-29');
  assert.equal(addDaysToDate('2024-02-28', 2), '2024-03-01');
  assert.equal(computeMembershipEndDate('2024-02-01', 30), '2024-03-02');
  assert.equal(computeMembershipEndDate('2024-01-01', 365), '2024-12-31');

  // Non-leap year (2025) skips Feb 29
  assert.equal(addDaysToDate('2025-02-28', 1), '2025-03-01');
  assert.equal(computeMembershipEndDate('2025-02-01', 30), '2025-03-03');

  // Invalid Feb 29 on non-leap year is rejected
  assert.throws(() => parseISODateParts('2025-02-29'));
  assert.deepEqual(parseISODateParts('2024-02-29'), { year: 2024, month: 2, day: 29 });

  // Status crossing leap day
  assert.equal(diffCalendarDays('2024-02-27', '2024-03-05'), 7);
  assert.equal(getMembershipStatus('2024-03-05', '2024-02-27'), 'Expiring Soon');
  assert.equal(getMembershipStatus('2024-03-06', '2024-02-27'), 'Active');
});

test('Asia/Kolkata (IST) timezone day boundaries and month bucketing', () => {
  // 2026-12-11T19:00:00Z is 2026-12-12 00:30:00 IST
  assert.equal(getTodayIST(new Date('2026-12-11T19:00:00Z')), '2026-12-12');

  // 2026-11-30T19:00:00Z is 2026-12-01 00:30:00 IST
  assert.equal(getMonthKeyIST('2026-11-30T19:00:00Z'), '2026-12');

  // IST day UTC bounds for 2026-12-11
  assert.deepEqual(getISTDayUtcBounds('2026-12-11'), {
    startUtc: '2026-12-10T18:30:00.000Z',
    endUtc: '2026-12-11T18:30:00.000Z',
  });

  // Last 6 months spanning year boundary
  assert.deepEqual(getLastNMonthKeysIST(6, '2026-03-15'), [
    '2025-10',
    '2025-11',
    '2025-12',
    '2026-01',
    '2026-02',
    '2026-03',
  ]);

  assert.match(formatMonthKeyShort('2026-12'), /Dec/);
});
