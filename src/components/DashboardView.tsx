import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpLeft,
  BookOpen,
  CalendarDays,
  Clock,
  Compass,
  Heart,
  MessageCircle,
  Mic,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  DailyIslamicContentPayload,
  DhikrItem,
  PrayerNameKey,
  PrayerSettingsDoc,
  TasbihSessionDoc,
  UserAdhkarProgressDoc,
} from '../types/islamic.ts';
import type {
  PersonalizedRecommendation,
  RecitationSessionDoc,
  RecitationStatisticsDoc,
  SurahMeta,
  VerseMasteryDoc,
} from '../types/quran.ts';
import { getTodayDateKey } from '../services/islamicStore.ts';
import { getHijriParts } from '../utils/hijriCalendar.ts';
import {
  computePrayerSchedule,
  formatCountdown,
  formatTimeArabic,
  PRAYER_LABELS_AR,
} from '../utils/prayerTimes.ts';

export type AppSectionId =
  | 'dashboard'
  | 'recite'
  | 'history'
  | 'mastery'
  | 'rafiq'
  | 'adhkar'
  | 'tasbih'
  | 'prayers'
  | 'adhan'
  | 'qibla'
  | 'hijri'
  | 'ramadan';

interface DashboardViewProps {
  displayName: string;
  surahs: SurahMeta[];
  selectedSurahId: number;
  startingVerse: number;
  endingVerse: number;
  sessions: RecitationSessionDoc[];
  masteryList: VerseMasteryDoc[];
  statistics: RecitationStatisticsDoc | null;
  recommendations: PersonalizedRecommendation[];
  prayerSettings: PrayerSettingsDoc;
  adhkarItems: DhikrItem[];
  adhkarProgress: UserAdhkarProgressDoc;
  tasbihHistory: TasbihSessionDoc[];
  dailyContent: DailyIslamicContentPayload | null;
  onNavigate: (tab: AppSectionId) => void;
  onStartPractice: (surahId: number, start: number, end: number) => void;
}

const PRAYER_STRIP_KEYS: PrayerNameKey[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
];

export function DashboardView({
  displayName,
  surahs,
  selectedSurahId,
  startingVerse,
  endingVerse,
  sessions,
  masteryList,
  statistics,
  recommendations,
  prayerSettings,
  adhkarItems,
  adhkarProgress,
  tasbihHistory,
  dailyContent,
  onNavigate,
  onStartPractice,
}: DashboardViewProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const hijriToday = useMemo(
    () => getHijriParts(now, prayerSettings.hijriOffsetDays),
    [now, prayerSettings.hijriOffsetDays]
  );

  const schedule = useMemo(
    () =>
      computePrayerSchedule(
        prayerSettings.location,
        prayerSettings.calculationMethod,
        prayerSettings.asrMadhab,
        now
      ),
    [prayerSettings, now]
  );

  const lastSession = sessions[0] ?? null;
  const currentSurahMeta = surahs.find(
    (s) => s.number === (lastSession ? lastSession.surahId : selectedSurahId)
  );

  const memorizedCount =
    statistics?.memorizedCount ??
    masteryList.filter((m) => m.masteryStatus === 'memorized').length;
  const learningCount =
    statistics?.learningCount ??
    masteryList.filter((m) => m.masteryStatus === 'learning').length;
  const practicedCount =
    statistics?.practicedCount ??
    masteryList.filter((m) => m.masteryStatus === 'practiced').length;

  const morningItems = adhkarItems.filter((i) => i.category === 'morning');
  const morningDone = morningItems.filter(
    (i) => (adhkarProgress.counts[i.id] ?? 0) >= i.repetitionCount
  ).length;

  const eveningItems = adhkarItems.filter((i) => i.category === 'evening');
  const eveningDone = eveningItems.filter(
    (i) => (adhkarProgress.counts[i.id] ?? 0) >= i.repetitionCount
  ).length;

  const todayKey = getTodayDateKey();
  const todayTasbihCount = tasbihHistory
    .filter((t) => t.dateKey === todayKey)
    .reduce((sum, t) => sum + t.count, 0);

  const gregorianToday = now.toLocaleDateString('ar-SA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6" dir="rtl">
      {/* Welcome & Next Prayer Hero Card */}
      <section className="nour-card p-6 sm:p-8 bg-gradient-to-l from-[#FFFFFF] via-[#FAF9F6] to-[#F3EBDD]/65 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-arabic text-[#8A6D2E] bg-[#F3EBDD] px-3 py-1 rounded-lg">
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hijriToday.formattedAr}</span>
              <span aria-hidden="true">·</span>
              <span>{gregorianToday}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#343D35] font-arabic pt-1">
              السلام عليكم، {displayName}
            </h1>
            <p className="text-sm text-[#6B746B] font-arabic">
              «خيرُكم من تعلّم القرآن وعلّمه» — اجعل يومك عامراً بالتلاوة والذكر والمراجعة.
            </p>
          </div>

          {/* Next Prayer + Live Countdown */}
          <div className="min-w-[260px] p-4 rounded-2xl bg-white border border-[#A5C9A8] shadow-sm flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-arabic text-[#2E5A36]">
                الصلاة القادمة ({prayerSettings.location.cityName})
              </div>
              <div className="text-xl font-bold font-arabic text-[#213023] mt-0.5">
                {PRAYER_LABELS_AR[schedule.nextPrayer]} ·{' '}
                <span className="font-mono-nums text-base">
                  {formatTimeArabic(schedule.nextPrayerTime)}
                </span>
              </div>
            </div>
            <div className="text-left">
              <div className="text-[11px] font-arabic text-[#879087]">متبقي</div>
              <div className="font-mono-nums text-lg font-bold text-[#343D35]">
                {formatCountdown(schedule.countdownSeconds)}
              </div>
            </div>
          </div>
        </div>

        {/* Daily Prayer Times Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          {PRAYER_STRIP_KEYS.map((key) => {
            const isNext = schedule.nextPrayer === key;
            const isCurrent = schedule.currentPrayer === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onNavigate('prayers')}
                className={`p-3 rounded-xl border text-center transition-colors ${
                  isNext
                    ? 'bg-[#DDEBDD]/70 border-[#A5C9A8]'
                    : isCurrent
                      ? 'bg-[#F3EBDD]/70 border-[#D6B779]'
                      : 'bg-white border-[#E7E4DC] hover:bg-[#FAF9F6]'
                }`}
              >
                <div className="text-xs font-arabic text-[#6B746B]">
                  {PRAYER_LABELS_AR[key]}
                </div>
                <div className="font-mono-nums text-sm font-bold text-[#343D35] mt-1">
                  {formatTimeArabic(schedule.times[key])}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quran Memorization & Last Recited Surah + Quick Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Last Recited Surah & Memorization Summary */}
        <section className="lg:col-span-7 nour-card p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-xs font-arabic text-[#879087]">
                {lastSession ? 'آخر سورة قمت بتسميعها' : 'السورة المختارة للقراءة والتسميع'}
              </span>
              <h2 className="font-quran text-2xl sm:text-3xl text-[#343D35] mt-1">
                {lastSession?.surahName ?? currentSurahMeta?.name ?? 'سُورَةُ الْفَاتِحَةِ'}
              </h2>
              <p className="text-xs font-arabic text-[#6B746B] mt-1">
                {lastSession
                  ? `الآيات ${lastSession.startingVerse}–${lastSession.endingVerse} · آخر دقة ${Math.round(lastSession.accuracy)}%`
                  : `الآيات ${startingVerse}–${endingVerse} · جاهز لبدء التلاوة والتسميع`}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (lastSession) {
                    onStartPractice(
                      lastSession.surahId,
                      lastSession.startingVerse,
                      lastSession.endingVerse
                    );
                  } else {
                    onNavigate('recite');
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl nour-btn-primary text-xs font-arabic font-semibold"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>بدء التسميع الصوتي</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('recite')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-xs font-arabic font-semibold text-[#343D35] hover:bg-[#F3EBDD]"
              >
                <BookOpen className="w-4 h-4 text-[#8A6D2E]" aria-hidden="true" />
                <span>متابعة القراءة</span>
              </button>
            </div>
          </div>

          {/* Memorization Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#F3EBDD]">
            <div className="p-3 rounded-xl bg-[#DDEBDD]/45 border border-[#A5C9A8]/70">
              <div className="text-[11px] font-arabic text-[#2E5A36]">آيات متقنة</div>
              <div className="font-mono-nums text-xl font-bold text-[#213023] mt-0.5">
                {memorizedCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-[11px] font-arabic text-[#879087]">قيد التثبيت</div>
              <div className="font-mono-nums text-xl font-bold text-[#343D35] mt-0.5">
                {learningCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-[11px] font-arabic text-[#879087]">تم التدرب</div>
              <div className="font-mono-nums text-xl font-bold text-[#343D35] mt-0.5">
                {practicedCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#F3EBDD]/60 border border-[#D6B779]/50">
              <div className="text-[11px] font-arabic text-[#8A6D2E]">متوسط الدقة</div>
              <div className="font-mono-nums text-xl font-bold text-[#343D35] mt-0.5">
                {statistics?.averageAccuracy ?? 0}%
              </div>
            </div>
          </div>
        </section>

        {/* Adhkar Progress + Tasbih & AI Assistant Shortcuts */}
        <section className="lg:col-span-5 space-y-4">
          <div className="nour-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#343D35] font-arabic">
                أذكار اليوم
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('adhkar')}
                className="text-xs font-arabic font-semibold text-[#2E5A36] hover:underline"
              >
                فتح الأذكار
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-arabic">
                  <span className="inline-flex items-center gap-1.5 text-[#343D35]">
                    <Sun className="w-3.5 h-3.5 text-[#D6B779]" aria-hidden="true" />
                    <span>أذكار الصباح</span>
                  </span>
                  <span className="font-mono-nums text-[#6B746B]">
                    {morningDone} / {morningItems.length}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F3EBDD] overflow-hidden">
                  <div
                    className="h-full bg-[#A5C9A8]"
                    style={{
                      width: `${
                        morningItems.length > 0
                          ? Math.round((morningDone / morningItems.length) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-arabic">
                  <span className="inline-flex items-center gap-1.5 text-[#343D35]">
                    <Moon className="w-3.5 h-3.5 text-[#8A6D2E]" aria-hidden="true" />
                    <span>أذكار المساء</span>
                  </span>
                  <span className="font-mono-nums text-[#6B746B]">
                    {eveningDone} / {eveningItems.length}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F3EBDD] overflow-hidden">
                  <div
                    className="h-full bg-[#D6B779]"
                    style={{
                      width: `${
                        eveningItems.length > 0
                          ? Math.round((eveningDone / eveningItems.length) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('tasbih')}
              className="nour-card p-4 text-right hover:bg-[#DDEBDD]/35 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <Heart className="w-4 h-4 text-[#2E5A36]" aria-hidden="true" />
                <span className="font-mono-nums text-xs font-bold text-[#2E5A36]">
                  {todayTasbihCount} اليوم
                </span>
              </div>
              <div className="text-sm font-bold text-[#343D35] font-arabic">
                المسبحة الإلكترونية
              </div>
              <div className="text-[11px] text-[#879087] font-arabic">
                تسبيح وعدّاد تفاعلي
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('rafiq')}
              className="nour-card p-4 text-right hover:bg-[#F3EBDD]/55 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <MessageCircle className="w-4 h-4 text-[#8A6D2E]" aria-hidden="true" />
                <ArrowUpLeft className="w-3.5 h-3.5 text-[#879087]" aria-hidden="true" />
              </div>
              <div className="text-sm font-bold text-[#343D35] font-arabic">
                رفيق القرآن
              </div>
              <div className="text-[11px] text-[#879087] font-arabic">
                مساعدك الشخصي للحفظ
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('qibla')}
              className="nour-card p-4 text-right hover:bg-[#FAF9F6] transition-colors flex items-center justify-between"
            >
              <div>
                <div className="text-sm font-bold text-[#343D35] font-arabic">اتجاه القبلة</div>
                <div className="text-[11px] text-[#879087] font-arabic">البوصلة والمسافة</div>
              </div>
              <Compass className="w-5 h-5 text-[#2E5A36]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('ramadan')}
              className="nour-card p-4 text-right hover:bg-[#FAF9F6] transition-colors flex items-center justify-between"
            >
              <div>
                <div className="text-sm font-bold text-[#343D35] font-arabic">متابعة رمضان</div>
                <div className="text-[11px] text-[#879087] font-arabic">الختمة والقيام</div>
              </div>
              <Moon className="w-5 h-5 text-[#D6B779]" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      {/* Daily Revision Tasks */}
      <section className="nour-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#343D35] font-arabic flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#2E5A36]" aria-hidden="true" />
              <span>مهام المراجعة اليومية المقترحة</span>
            </h2>
            <p className="text-xs font-arabic text-[#879087]">
              مبنية على أدائك الفعلي في جلسات التسميع السابقة.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('mastery')}
            className="text-xs font-arabic font-semibold text-[#2E5A36] hover:underline"
          >
            عرض مؤشر الإتقان الكامل
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {recommendations.slice(0, 3).map((rec) => (
            <div
              key={rec.id}
              className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="text-xs font-arabic font-semibold text-[#8A6D2E]">
                  {rec.priority === 'high'
                    ? 'أولوية للمراجعة'
                    : rec.priority === 'medium'
                      ? 'ورد يومي'
                      : 'مقطع مقترح'}
                </div>
                <h3 className="text-sm font-bold text-[#343D35] font-arabic">
                  {rec.title}
                </h3>
                <p className="text-xs font-arabic text-[#6B746B] leading-relaxed">
                  {rec.reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onStartPractice(rec.surahId, rec.startingVerse, rec.endingVerse)
                }
                className="w-full py-2 rounded-xl nour-btn-primary text-xs font-arabic font-semibold"
              >
                بدء تسميع الآيات {rec.startingVerse}–{rec.endingVerse}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Daily Verified Islamic Content */}
      {dailyContent && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#D6B779]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#343D35] font-arabic">
              الزاد الإيماني اليومي الموثق
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Ayah of the Day */}
            <div className="nour-card p-5 space-y-3 bg-gradient-to-b from-white to-[#DDEBDD]/25">
              <div className="flex items-center justify-between text-xs font-arabic">
                <span className="font-bold text-[#2E5A36]">آية اليوم</span>
                <span className="text-[#879087]">
                  {dailyContent.ayah.surahName} · آية {dailyContent.ayah.verseNumber}
                </span>
              </div>
              <p className="font-quran text-xl leading-[2] text-[#343D35]">
                {dailyContent.ayah.uthmaniText}
              </p>
              <button
                type="button"
                onClick={() =>
                  onStartPractice(
                    dailyContent.ayah.surahId,
                    dailyContent.ayah.verseNumber,
                    dailyContent.ayah.verseNumber
                  )
                }
                className="text-xs font-arabic font-semibold text-[#2E5A36] hover:underline"
              >
                تدرب على تسميع هذه الآية
              </button>
            </div>

            {/* Hadith of the Day */}
            <div className="nour-card p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-arabic">
                <span className="font-bold text-[#8A6D2E]">حديث اليوم</span>
                <span className="text-[#879087]">{dailyContent.hadith.narrator}</span>
              </div>
              <p className="text-sm font-arabic leading-relaxed text-[#343D35]">
                «{dailyContent.hadith.text}»
              </p>
              <div className="text-[11px] font-arabic text-[#879087]">
                المصدر: {dailyContent.hadith.reference}
              </div>
            </div>

            {/* Dua of the Day */}
            <div className="nour-card p-5 space-y-3 bg-gradient-to-b from-white to-[#F3EBDD]/40">
              <div className="flex items-center justify-between text-xs font-arabic">
                <span className="font-bold text-[#8A6D2E]">دعاء اليوم</span>
                <span className="text-[#879087]">{dailyContent.dua.title}</span>
              </div>
              <p className="font-quran text-lg leading-[1.95] text-[#343D35]">
                {dailyContent.dua.text}
              </p>
              <div className="text-[11px] font-arabic text-[#879087]">
                المصدر: {dailyContent.dua.reference}
              </div>
            </div>

            {/* Dhikr of the Day */}
            <div className="nour-card p-5 space-y-3 md:col-span-1 lg:col-span-2">
              <div className="flex items-center justify-between text-xs font-arabic">
                <span className="font-bold text-[#2E5A36]">ذكر اليوم</span>
                <span className="text-[#879087]">
                  {dailyContent.dhikr.title} ({dailyContent.dhikr.repetitionCount} مرة)
                </span>
              </div>
              <p className="font-quran text-lg leading-[2] text-[#343D35]">
                {dailyContent.dhikr.arabicText}
              </p>
              <div className="flex items-center justify-between text-[11px] font-arabic text-[#879087]">
                <span>المصدر: {dailyContent.dhikr.reference}</span>
                <button
                  type="button"
                  onClick={() => onNavigate('adhkar')}
                  className="font-semibold text-[#2E5A36] hover:underline"
                >
                  تصفح جميع الأذكار
                </button>
              </div>
            </div>

            {/* Memorization Tip of the Day */}
            <div className="nour-card p-5 space-y-2.5 bg-[#F3EBDD]/45">
              <div className="text-xs font-bold font-arabic text-[#8A6D2E]">
                نصيحة اليوم لحفظ القرآن
              </div>
              <div className="text-sm font-bold font-arabic text-[#343D35]">
                {dailyContent.memorizationTip.title}
              </div>
              <p className="text-xs font-arabic leading-relaxed text-[#5E655E]">
                {dailyContent.memorizationTip.body}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
