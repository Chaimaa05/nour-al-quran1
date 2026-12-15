import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  HeartHandshake,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  PrayerSettingsDoc,
  RamadanDayLog,
  RamadanProgressDoc,
} from '../types/islamic.ts';
import { getHijriParts } from '../utils/hijriCalendar.ts';
import { computePrayerSchedule, formatTimeArabic } from '../utils/prayerTimes.ts';

interface RamadanViewProps {
  progress: RamadanProgressDoc;
  onUpdateProgress: (next: RamadanProgressDoc) => void;
  prayerSettings: PrayerSettingsDoc;
}

const DEFAULT_DAY_LOG = (day: number): RamadanDayLog => ({
  day,
  fasted: false,
  tarawihPrayed: false,
  qiyamPrayed: false,
  quranPages: 0,
  adhkarCompleted: false,
});

export function RamadanView({
  progress,
  onUpdateProgress,
  prayerSettings,
}: RamadanViewProps) {
  const hijriToday = useMemo(
    () => getHijriParts(new Date(), prayerSettings.hijriOffsetDays),
    [prayerSettings.hijriOffsetDays]
  );

  const initialDay = hijriToday.month === 9 ? Math.min(30, Math.max(1, hijriToday.day)) : 1;
  const [selectedDay, setSelectedDay] = useState<number>(initialDay);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [charityAmountInput, setCharityAmountInput] = useState('');

  const todaySchedule = useMemo(
    () =>
      computePrayerSchedule(
        prayerSettings.location,
        prayerSettings.calculationMethod,
        prayerSettings.asrMadhab,
        new Date()
      ),
    [prayerSettings]
  );

  const currentDayLog: RamadanDayLog =
    progress.days[String(selectedDay)] ?? DEFAULT_DAY_LOG(selectedDay);

  const updateDayLog = (patch: Partial<RamadanDayLog>) => {
    const updatedDay: RamadanDayLog = {
      ...currentDayLog,
      ...patch,
      day: selectedDay,
    };
    onUpdateProgress({
      ...progress,
      days: {
        ...progress.days,
        [String(selectedDay)]: updatedDay,
      },
      updatedAtMs: Date.now(),
    });
  };

  const toggleJuz = (juzNum: number) => {
    const set = new Set(progress.completedJuz);
    if (set.has(juzNum)) set.delete(juzNum);
    else set.add(juzNum);
    onUpdateProgress({
      ...progress,
      completedJuz: Array.from(set).sort((a, b) => a - b),
      updatedAtMs: Date.now(),
    });
  };

  const toggleGoal = (goalId: string) => {
    onUpdateProgress({
      ...progress,
      goals: progress.goals.map((g) =>
        g.id === goalId ? { ...g, completed: !g.completed } : g
      ),
      updatedAtMs: Date.now(),
    });
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newGoalTitle.trim();
    if (!title) return;
    onUpdateProgress({
      ...progress,
      goals: [
        ...progress.goals,
        { id: `goal_${Date.now()}`, title, completed: false },
      ],
      updatedAtMs: Date.now(),
    });
    setNewGoalTitle('');
  };

  const handleDeleteGoal = (goalId: string) => {
    onUpdateProgress({
      ...progress,
      goals: progress.goals.filter((g) => g.id !== goalId),
      updatedAtMs: Date.now(),
    });
  };

  const handleAddCharity = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(charityAmountInput);
    if (!Number.isFinite(amount) || amount <= 0) return;
    onUpdateProgress({
      ...progress,
      charityTotalAmount: Number((progress.charityTotalAmount + amount).toFixed(2)),
      charityCount: progress.charityCount + 1,
      updatedAtMs: Date.now(),
    });
    setCharityAmountInput('');
  };

  const dayEntries = Object.values(progress.days);
  const fastedDaysCount = dayEntries.filter((d) => d.fasted).length;
  const tarawihNightsCount = dayEntries.filter((d) => d.tarawihPrayed).length;
  const totalPagesRead = dayEntries.reduce((sum, d) => sum + (d.quranPages || 0), 0);

  return (
    <div className="space-y-6" dir="rtl">
      {/* Ramadan Header + Suhoor / Iftar Banner */}
      <div className="nour-card p-6 bg-gradient-to-l from-[#FFFFFF] via-[#FAF9F6] to-[#F3EBDD]/70 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#343D35] font-arabic flex items-center gap-2">
              <Moon className="w-6 h-6 text-[#D6B779]" aria-hidden="true" />
              <span>لوحة شهر رمضان المبارك ({progress.hijriYear} هـ)</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#879087] font-arabic mt-1">
              {hijriToday.month === 9
                ? `نحن الآن في اليوم ${hijriToday.day} من شهر رمضان المبارك`
                : `استعد وخطط لرمضان · التاريخ الهجري الحالي: ${hijriToday.formattedAr}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2.5 rounded-xl bg-white border border-[#E7E4DC] flex items-center gap-2.5">
              <Sun className="w-4 h-4 text-[#D6B779]" aria-hidden="true" />
              <div className="text-xs font-arabic">
                <div className="text-[#879087]">إمساك السحور (الفجر)</div>
                <div className="font-mono-nums font-bold text-[#343D35]">
                  {formatTimeArabic(todaySchedule.times.fajr)}
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 rounded-xl bg-[#DDEBDD]/60 border border-[#A5C9A8] flex items-center gap-2.5">
              <Moon className="w-4 h-4 text-[#2E5A36]" aria-hidden="true" />
              <div className="text-xs font-arabic">
                <div className="text-[#2E5A36]">موعد الإفطار (المغرب)</div>
                <div className="font-mono-nums font-bold text-[#213023]">
                  {formatTimeArabic(todaySchedule.times.maghrib)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Personal Ramadan KPI Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-white border border-[#E7E4DC]">
            <div className="text-xs font-arabic text-[#879087]">أيام الصيام</div>
            <div className="text-2xl font-bold font-mono-nums text-[#343D35] mt-1">
              {fastedDaysCount} / 30
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white border border-[#E7E4DC]">
            <div className="text-xs font-arabic text-[#879087]">أجزاء الختمة</div>
            <div className="text-2xl font-bold font-mono-nums text-[#2E5A36] mt-1">
              {progress.completedJuz.length} / 30
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white border border-[#E7E4DC]">
            <div className="text-xs font-arabic text-[#879087]">صفحات القرآن المقروءة</div>
            <div className="text-2xl font-bold font-mono-nums text-[#343D35] mt-1">
              {totalPagesRead}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white border border-[#E7E4DC]">
            <div className="text-xs font-arabic text-[#879087]">ليالي التراويح والقيام</div>
            <div className="text-2xl font-bold font-mono-nums text-[#8A6D2E] mt-1">
              {tarawihNightsCount} ليلة
            </div>
          </div>
        </div>
      </div>

      {/* 30-Day Calendar & Selected Day Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 nour-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#343D35] font-arabic">
            متابعة الأيام الرمضانية (اختر اليوم لتسجيل عباداتك)
          </h2>
          <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
            {Array.from({ length: 30 }, (_, idx) => {
              const dNum = idx + 1;
              const log = progress.days[String(dNum)];
              const isSelected = selectedDay === dNum;
              const hasAny =
                log &&
                (log.fasted ||
                  log.tarawihPrayed ||
                  log.qiyamPrayed ||
                  log.adhkarCompleted ||
                  log.quranPages > 0);
              return (
                <button
                  key={dNum}
                  type="button"
                  onClick={() => setSelectedDay(dNum)}
                  className={`p-2.5 rounded-xl border text-center transition-colors ${
                    isSelected
                      ? 'bg-[#A5C9A8] border-[#93BC97] text-[#213023] font-bold'
                      : hasAny
                        ? 'bg-[#DDEBDD]/45 border-[#A5C9A8]/70 text-[#343D35]'
                        : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#343D35] hover:bg-[#F3EBDD]/50'
                  }`}
                >
                  <div className="font-mono-nums text-sm">{dNum}</div>
                  <div className="text-[10px] font-arabic opacity-80">
                    {log?.fasted ? 'صائم ✓' : 'رمضان'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Daily Worship Log Form */}
        <div className="lg:col-span-5 nour-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#F3EBDD] pb-3">
            <h2 className="text-base font-bold text-[#343D35] font-arabic">
              عبادات اليوم {selectedDay} من رمضان
            </h2>
            <span className="text-xs font-arabic text-[#879087]">يُحفظ تلقائياً</span>
          </div>

          <div className="space-y-2.5">
            {(
              [
                { key: 'fasted', label: 'إتمام صيام اليوم' },
                { key: 'tarawihPrayed', label: 'صلاة التراويح' },
                { key: 'qiyamPrayed', label: 'قيام الليل والوتر' },
                { key: 'adhkarCompleted', label: 'أذكار الصباح والمساء والدعاء' },
              ] as const
            ).map((item) => {
              const checked = currentDayLog[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => updateDayLog({ [item.key]: !checked })}
                  className={`w-full px-4 py-3 rounded-xl border flex items-center justify-between text-xs font-arabic transition-colors ${
                    checked
                      ? 'bg-[#DDEBDD]/60 border-[#A5C9A8] text-[#213023] font-semibold'
                      : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#343D35]'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                      checked
                        ? 'bg-[#A5C9A8] border-[#93BC97] text-[#213023]'
                        : 'bg-white border-[#E7E4DC]'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>

          <label className="block space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs font-arabic">
              <span className="text-[#879087]">صفحات القرآن المقروءة اليوم</span>
              <span className="text-[#6B746B]">
                الهدف: {progress.dailyReadingTargetPages} صفحة
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={604}
                value={currentDayLog.quranPages}
                onChange={(e) =>
                  updateDayLog({
                    quranPages: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="flex-1 h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm font-mono-nums text-[#343D35]"
              />
              <button
                type="button"
                onClick={() =>
                  updateDayLog({
                    quranPages: currentDayLog.quranPages + 4,
                  })
                }
                className="px-3 py-2 rounded-xl bg-[#F3EBDD] text-[#343D35] text-xs font-arabic font-medium hover:bg-[#D6B779]/35"
              >
                + ٤ صفحات
              </button>
            </div>
          </label>
        </div>
      </div>

      {/* 30-Juz Khatmah Grid */}
      <div className="nour-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#343D35] font-arabic flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#2E5A36]" aria-hidden="true" />
              <span>متابعة ختمة القرآن الكريم (٣٠ جزءاً)</span>
            </h2>
            <p className="text-xs font-arabic text-[#879087] mt-0.5">
              اضغط على رقم الجزء لتحديده كمكتمل في ختمتك الرمضانية.
            </p>
          </div>
          <span className="font-mono-nums text-sm font-bold text-[#2E5A36]">
            {Math.round((progress.completedJuz.length / 30) * 100)}% مكتمل
          </span>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {Array.from({ length: 30 }, (_, idx) => {
            const juz = idx + 1;
            const done = progress.completedJuz.includes(juz);
            return (
              <button
                key={juz}
                type="button"
                onClick={() => toggleJuz(juz)}
                className={`py-2.5 px-2 rounded-xl border text-xs font-arabic transition-colors ${
                  done
                    ? 'bg-[#A5C9A8] border-[#93BC97] text-[#213023] font-bold'
                    : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#343D35] hover:bg-[#DDEBDD]/40'
                }`}
              >
                الجزء {juz}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ramadan Goals & Charity Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Personal Goals */}
        <div className="nour-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#343D35] font-arabic flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#D6B779]" aria-hidden="true" />
            <span>أهدافي الرمضانية</span>
          </h2>

          <form onSubmit={handleAddGoal} className="flex items-center gap-2">
            <input
              type="text"
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              placeholder="أضف هدفاً إيمانياً جديداً..."
              className="flex-1 h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-xs font-arabic text-[#343D35]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 h-10 rounded-xl nour-btn-primary text-xs font-arabic font-semibold shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>إضافة</span>
            </button>
          </form>

          <div className="space-y-2">
            {progress.goals.map((goal) => (
              <div
                key={goal.id}
                className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                  goal.completed
                    ? 'bg-[#DDEBDD]/45 border-[#A5C9A8]'
                    : 'bg-[#FAF9F6] border-[#E7E4DC]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleGoal(goal.id)}
                  className="flex items-center gap-2.5 text-right flex-1"
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      goal.completed ? 'text-[#2E5A36]' : 'text-[#879087]'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-xs font-arabic ${
                      goal.completed ? 'line-through text-[#6B746B]' : 'text-[#343D35]'
                    }`}
                  >
                    {goal.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteGoal(goal.id)}
                  aria-label="حذف الهدف"
                  className="p-1 text-[#879087] hover:text-rose-700"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Charity Tracker */}
        <div className="nour-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#343D35] font-arabic flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-[#2E5A36]" aria-hidden="true" />
            <span>سجل الصدقات وإفطار الصائم</span>
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-[#F3EBDD]/60 border border-[#D6B779]/50">
              <div className="text-xs font-arabic text-[#6B746B]">إجمالي الصدقات المسجلة</div>
              <div className="text-2xl font-bold font-mono-nums text-[#343D35] mt-1">
                {progress.charityTotalAmount} {progress.charityCurrency}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-xs font-arabic text-[#879087]">عدد المساهمات</div>
              <div className="text-2xl font-bold font-mono-nums text-[#343D35] mt-1">
                {progress.charityCount}
              </div>
            </div>
          </div>

          <form onSubmit={handleAddCharity} className="space-y-3 pt-1">
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                step="any"
                value={charityAmountInput}
                onChange={(e) => setCharityAmountInput(e.target.value)}
                placeholder="مبلغ الصدقة..."
                className="flex-1 h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm font-mono-nums text-[#343D35]"
              />
              <select
                value={progress.charityCurrency}
                onChange={(e) =>
                  onUpdateProgress({
                    ...progress,
                    charityCurrency: e.target.value,
                    updatedAtMs: Date.now(),
                  })
                }
                className="h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-xs font-arabic text-[#343D35]"
              >
                <option value="ر.س">ر.س</option>
                <option value="د.إ">د.إ</option>
                <option value="ج.م">ج.م</option>
                <option value="د.م">د.م</option>
                <option value="$">$</option>
              </select>
              <button
                type="submit"
                className="px-4 h-10 rounded-xl nour-btn-primary text-xs font-arabic font-semibold shrink-0"
              >
                تسجيل صدقة
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
