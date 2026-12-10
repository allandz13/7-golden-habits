/**
 * Timezone-safe local calendar date utilities.
 * Uses noon local time for arithmetic so DST transitions never shift calendar days.
 */

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayStr(): string {
  return formatLocalDate(new Date());
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatLocalDate(dt);
}

export function diffDays(fromStr: string, toStr: string): number {
  const a = parseLocalDate(fromStr).getTime();
  const b = parseLocalDate(toStr).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function listDatesInclusive(startStr: string, endStr: string): string[] {
  if (startStr > endStr) return [];
  const dates: string[] = [];
  let cursor = startStr;
  // Safety bound (20 years)
  let guard = 0;
  while (cursor <= endStr && guard < 7500) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return dates;
}

export function getDayOfWeekMonFirst(dateStr: string): number {
  // 0 = Monday ... 6 = Sunday
  const jsDay = parseLocalDate(dateStr).getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function formatShortWeekday(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatMonthDay(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDateLabel(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Returns ISO-8601 week identifier `YYYY-Www` (Monday start).
 */
export function getISOWeekId(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  const target = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 12, 0, 0, 0);
  // Set to nearest Thursday (current date + 4 - current day number, making Sunday 7)
  const dayNum = target.getDay() || 7;
  target.setDate(target.getDate() + 4 - dayNum);
  const isoYear = target.getFullYear();
  const yearStart = new Date(isoYear, 0, 1, 12, 0, 0, 0);
  const weekNo = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Returns Monday..Sunday date range and all 7 dates for an ISO week (`YYYY-Www`).
 */
export function getWeekRange(weekId: string): {
  startDate: string;
  endDate: string;
  dates: string[];
} {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekId);
  if (!match) {
    const fallbackToday = getTodayStr();
    return getWeekRange(getISOWeekId(fallbackToday));
  }
  const year = Number(match[1]);
  const week = Number(match[2]);
  // Jan 4 is always in ISO week 1
  const jan4 = new Date(year, 0, 4, 12, 0, 0, 0);
  const jan4Day = jan4.getDay() || 7; // Mon=1 .. Sun=7
  const week1Mon = new Date(jan4);
  week1Mon.setDate(jan4.getDate() - (jan4Day - 1));
  const targetMon = new Date(week1Mon);
  targetMon.setDate(week1Mon.getDate() + (week - 1) * 7);

  const startDate = formatLocalDate(targetMon);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(startDate, i));
  return {
    startDate,
    endDate: dates[6],
    dates,
  };
}

export function addWeeks(weekId: string, deltaWeeks: number): string {
  const { startDate } = getWeekRange(weekId);
  return getISOWeekId(addDays(startDate, deltaWeeks * 7));
}

export function getMonthDaysGrid(year: number, monthIndex0: number): {
  days: Array<{ date: string; inMonth: boolean }>;
  monthLabel: string;
} {
  const firstDay = new Date(year, monthIndex0, 1, 12, 0, 0, 0);
  const lastDay = new Date(year, monthIndex0 + 1, 0, 12, 0, 0, 0);
  const startOffset = getDayOfWeekMonFirst(formatLocalDate(firstDay));
  const totalDays = lastDay.getDate();

  const days: Array<{ date: string; inMonth: boolean }> = [];
  const firstStr = formatLocalDate(firstDay);

  for (let i = startOffset; i > 0; i--) {
    days.push({ date: addDays(firstStr, -i), inMonth: false });
  }
  for (let d = 1; d <= totalDays; d++) {
    days.push({
      date: formatLocalDate(new Date(year, monthIndex0, d, 12, 0, 0, 0)),
      inMonth: true,
    });
  }
  while (days.length % 7 !== 0) {
    const last = days[days.length - 1].date;
    days.push({ date: addDays(last, 1), inMonth: false });
  }

  const monthLabel = firstDay.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  return { days, monthLabel };
}

export function isSunday(dateStr: string): boolean {
  return parseLocalDate(dateStr).getDay() === 0;
}
