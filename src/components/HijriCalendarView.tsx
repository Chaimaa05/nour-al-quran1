import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, MoonStar, Sparkles } from 'lucide-react';
import type { IslamicCalendarEventItem, PrayerSettingsDoc } from '../types/islamic.ts';
import {
  buildHijriMonthDays,
  getHijriParts,
  HIJRI_MONTHS_AR,
} from '../utils/hijriCalendar.ts';

interface HijriCalendarViewProps {
  settings: PrayerSettingsDoc;
  onUpdateSettings: (next: PrayerSettingsDoc) => void;
  occasions: IslamicCalendarEventItem[];
}

const WEEKDAYS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function HijriCalendarView({
  settings,
  onUpdateSettings,
  occasions,
}: HijriCalendarViewProps) {
  const initialToday = useMemo(
    () => getHijriParts(new Date(), settings.hijriOffsetDays),
    [settings.hijriOffsetDays]
  );

  const [viewYear, setViewYear] = useState<number>(initialToday.year);
  const [viewMonth, setViewMonth] = useState<number>(initialToday.month);

  const days = useMemo(
    () =>
      buildHijriMonthDays(
        viewYear,
        viewMonth,
        settings.hijriOffsetDays,
        occasions
      ),
    [viewYear, viewMonth, settings.hijriOffsetDays, occasions]
  );

  const leadingEmptyCount = days.length > 0 ? days[0].gregorianDate.getDay() : 0;
  const monthOccasions = occasions.filter((o) => o.hijriMonth === viewMonth);

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const today = getHijriParts(new Date(), settings.hijriOffsetDays);
    setViewYear(today.year);
    setViewMonth(today.month);
  };

  const gregorianToday = new Date().toLocaleDateString('ar-SA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header Banner */}
      <div className="nour-card p-6 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-l from-[#FFFFFF] to-[#F3EBDD]/55">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#343D35] font-arabic flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-[#D6B779]" aria-hidden="true" />
            <span>التقويم الهجري والمناسبات الإسلامية</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#879087] font-arabic mt-1">
            اليوم: {initialToday.formattedAr} · الموافق {gregorianToday}
          </p>
        </div>

        {/* Local Moon Sighting Offset */}
        <div className="flex items-center gap-2 bg-white border border-[#E7E4DC] rounded-xl px-3.5 py-2">
          <span className="text-xs font-arabic text-[#6B746B]">تعديل الرؤية الشرعية:</span>
          <select
            value={settings.hijriOffsetDays}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                hijriOffsetDays: Number(e.target.value),
              })
            }
            aria-label="تعديل فارق الأيام الهجرية"
            className="text-xs font-arabic font-semibold text-[#343D35] bg-transparent focus:outline-none"
          >
            <option value={-2}>-٢ يوم</option>
            <option value={-1}>-١ يوم</option>
            <option value={0}>بدون تعديل (أم القرى)</option>
            <option value={1}>+١ يوم</option>
            <option value={2}>+٢ يوم</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Hijri Grid */}
        <div className="lg:col-span-8 nour-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F3EBDD]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="الشهر السابق"
                className="p-2 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] hover:bg-[#F3EBDD] text-[#343D35]"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <h2 className="text-lg font-bold text-[#343D35] font-arabic min-w-[160px] text-center">
                {HIJRI_MONTHS_AR[viewMonth - 1]} {viewYear} هـ
              </h2>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="الشهر التالي"
                className="p-2 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] hover:bg-[#F3EBDD] text-[#343D35]"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={goToday}
              className="px-3.5 py-1.5 rounded-xl bg-[#DDEBDD] text-[#213023] text-xs font-arabic font-semibold hover:bg-[#A5C9A8]"
            >
              اليوم الحالي
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-arabic font-semibold text-[#879087]">
            {WEEKDAYS_AR.map((dayName) => (
              <div key={dayName} className="py-1.5">
                {dayName}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: leadingEmptyCount }, (_, i) => (
              <div key={`empty_${i}`} className="h-20 rounded-xl bg-[#FAF9F6]/50" />
            ))}

            {days.map((cell) => {
              const hasEvent = cell.events.length > 0;
              return (
                <div
                  key={`${cell.hijri.year}_${cell.hijri.month}_${cell.hijri.day}`}
                  className={`min-h-[82px] rounded-xl p-2 border flex flex-col justify-between transition-colors ${
                    cell.isToday
                      ? 'bg-[#DDEBDD]/65 border-[#A5C9A8] ring-2 ring-[#A5C9A8]/50'
                      : hasEvent
                        ? 'bg-[#F3EBDD]/65 border-[#D6B779]'
                        : cell.isWhiteDay
                          ? 'bg-[#FAF9F6] border-[#D6B779]/50'
                          : 'bg-white border-[#E7E4DC]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-mono-nums text-base font-bold text-[#343D35]">
                      {cell.hijri.day}
                    </span>
                    {cell.isWhiteDay && (
                      <span
                        title="من الأيام البيض المستحب صيامها"
                        className="w-2 h-2 rounded-full bg-[#D6B779] mt-1 shrink-0"
                      />
                    )}
                  </div>

                  <div className="space-y-0.5">
                    {cell.events.slice(0, 1).map((ev) => (
                      <div
                        key={ev.id}
                        className="text-[10px] font-arabic font-semibold text-[#8A6D2E] truncate"
                        title={ev.titleAr}
                      >
                        {ev.titleAr}
                      </div>
                    ))}
                    <div className="text-[10px] font-mono-nums text-[#879087]">
                      {cell.gregorianDate.toLocaleDateString('ar-SA', {
                        day: 'numeric',
                        month: 'numeric',
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-arabic text-[#6B746B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#DDEBDD] border border-[#A5C9A8]" />
              <span>اليوم الحالي</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#F3EBDD] border border-[#D6B779]" />
              <span>مناسبة إسلامية</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#D6B779]" />
              <span>الأيام البيض (١٣، ١٤، ١٥)</span>
            </span>
          </div>
        </div>

        {/* Islamic Occasions List */}
        <div className="lg:col-span-4 space-y-6">
          <div className="nour-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#343D35] font-arabic flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D6B779]" aria-hidden="true" />
              <span>مناسبات شهر {HIJRI_MONTHS_AR[viewMonth - 1]}</span>
            </h2>
            {monthOccasions.length === 0 ? (
              <p className="text-xs font-arabic text-[#879087]">
                تُستحب فيه المحافظة على صيام الأيام البيض (١٣ و١٤ و١٥) والصلوات والذكر.
              </p>
            ) : (
              <div className="space-y-3">
                {monthOccasions.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-xl bg-[#F3EBDD]/55 border border-[#D6B779]/50 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs font-arabic">
                      <span className="font-bold text-[#343D35]">{ev.titleAr}</span>
                      <span className="font-mono-nums text-[#8A6D2E] font-semibold">
                        {ev.hijriDay} {HIJRI_MONTHS_AR[ev.hijriMonth - 1]}
                      </span>
                    </div>
                    <p className="text-xs font-arabic text-[#6B746B] leading-relaxed">
                      {ev.descriptionAr}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="nour-card p-6 space-y-3">
            <h2 className="text-base font-bold text-[#343D35] font-arabic flex items-center gap-2">
              <MoonStar className="w-4 h-4 text-[#2E5A36]" aria-hidden="true" />
              <span>أبرز المناسبات السنوية</span>
            </h2>
            <div className="divide-y divide-[#F3EBDD] max-h-80 overflow-y-auto">
              {occasions.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setViewMonth(ev.hijriMonth)}
                  className="w-full text-right py-2.5 flex items-center justify-between gap-2 hover:bg-[#FAF9F6] px-1 rounded-lg transition-colors"
                >
                  <span className="text-xs font-arabic font-medium text-[#343D35]">
                    {ev.titleAr}
                  </span>
                  <span className="text-xs font-arabic text-[#879087] shrink-0">
                    {ev.hijriDay} {HIJRI_MONTHS_AR[ev.hijriMonth - 1]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
