import type { IslamicCalendarEventItem } from '../types/islamic.ts';

export const HIJRI_MONTHS_AR = [
  'محرم',
  'صفر',
  'ربيع الأول',
  'ربيع الآخر',
  'جمادى الأولى',
  'جمادى الآخرة',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة',
] as const;

export interface HijriDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..30
  monthNameAr: string;
  formattedAr: string;
}

/**
 * Extracts Hijri date components using Umm al-Qura calendar with optional
 * local moon-sighting day offset (-2..+2 days).
 */
export function getHijriParts(date: Date, offsetDays = 0): HijriDateParts {
  const adjusted = new Date(date.getTime() + offsetDays * 24 * 60 * 60 * 1000);
  const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
  const parts = fmt.formatToParts(adjusted);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1);
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 1);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? 1448);
  const monthNameAr = HIJRI_MONTHS_AR[Math.max(0, Math.min(11, month - 1))];

  return {
    year,
    month,
    day,
    monthNameAr,
    formattedAr: `${day} ${monthNameAr} ${year} هـ`,
  };
}

export interface HijriCalendarDayCell {
  gregorianDate: Date;
  hijri: HijriDateParts;
  isToday: boolean;
  isWhiteDay: boolean;
  events: IslamicCalendarEventItem[];
}

/**
 * Builds all days (29 or 30) of a given Hijri year & month by scanning Gregorian dates.
 */
export function buildHijriMonthDays(
  targetYear: number,
  targetMonth: number,
  offsetDays: number,
  occasions: IslamicCalendarEventItem[]
): HijriCalendarDayCell[] {
  // Estimate target Gregorian date accurately relative to current Hijri date
  const now = new Date();
  const nowHijri = getHijriParts(now, offsetDays);
  const monthDelta = (targetYear - nowHijri.year) * 12 + (targetMonth - nowHijri.month);
  const anchor = new Date(now.getTime() + monthDelta * 29.530588 * 86400000);

  let startGreg: Date | null = null;
  for (let d = -45; d <= 45; d++) {
    const candidate = new Date(anchor.getTime() + d * 86400000);
    const h = getHijriParts(candidate, offsetDays);
    if (h.year === targetYear && h.month === targetMonth && h.day === 1) {
      startGreg = candidate;
      break;
    }
  }

  if (!startGreg) {
    startGreg = now;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const cells: HijriCalendarDayCell[] = [];

  for (let i = 0; i < 31; i++) {
    const g = new Date(startGreg.getTime() + i * 86400000);
    const h = getHijriParts(g, offsetDays);
    if (h.year !== targetYear || h.month !== targetMonth) break;

    const matchingEvents = occasions.filter(
      (ev) => ev.hijriMonth === h.month && ev.hijriDay === h.day
    );
    cells.push({
      gregorianDate: g,
      hijri: h,
      isToday: g.toISOString().slice(0, 10) === todayStr,
      isWhiteDay: h.day === 13 || h.day === 14 || h.day === 15,
      events: matchingEvents,
    });
  }

  return cells;
}
