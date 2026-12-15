import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Award, BookOpen, RefreshCw, Target } from 'lucide-react';
import type {
  MasteryStatus,
  PersonalizedRecommendation,
  RecitationStatisticsDoc,
  SurahMeta,
  VerseMasteryDoc,
} from '../types/quran.ts';
import { getMasteryLabel } from '../utils/masteryRules.ts';

interface MasteryAndRecommendationsViewProps {
  surahs: SurahMeta[];
  masteryList: VerseMasteryDoc[];
  statistics: RecitationStatisticsDoc | null;
  recommendations: PersonalizedRecommendation[];
  onStartPractice: (surahId: number, start: number, end: number) => void;
}

export function MasteryAndRecommendationsView({
  surahs,
  masteryList,
  statistics,
  recommendations,
  onStartPractice,
}: MasteryAndRecommendationsViewProps) {
  const [statusFilter, setStatusFilter] = useState<MasteryStatus | 'all'>('all');

  const surahMap = useMemo(
    () => new Map(surahs.map((s) => [s.number, s])),
    [surahs]
  );

  const filteredMastery = useMemo(() => {
    const list =
      statusFilter === 'all'
        ? masteryList
        : masteryList.filter((m) => m.masteryStatus === statusFilter);
    return [...list].sort(
      (a, b) => a.surahId - b.surahId || a.verseNumber - b.verseNumber
    );
  }, [masteryList, statusFilter]);

  return (
    <div className="space-y-8" dir="rtl">
      {/* Header & Longitudinal Mastery System Explanation */}
      <div className="nour-card p-6 space-y-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#343D35] font-arabic">
            نظام الإتقان التدريجي والتوصيات الذكية
          </h1>
          <p className="text-sm text-[#6B746B] font-arabic mt-1">
            لا تُعتمد الآية محفوظةً بعد محاولة واحدة؛ يتدرج الحفظ تلقائياً بناءً على التسميع المتكرر عبر جلسات متباعدة.
          </p>
        </div>

        {/* 4 Progression Stages */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC] space-y-1">
            <div className="text-xs font-semibold text-[#343D35] font-arabic">
              ١. تم التدرب عليه (Practiced)
            </div>
            <p className="text-xs text-[#6B746B] font-arabic">
              أول تسميع ناجح للآية بدقة ٨٥٪ فأعلى.
            </p>
            <div className="font-mono-nums text-lg font-bold text-[#343D35] pt-1">
              {statistics?.practicedCount ??
                masteryList.filter((m) => m.masteryStatus === 'practiced').length}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F3EBDD]/55 border border-[#D6B779]/60 space-y-1">
            <div className="text-xs font-semibold text-[#8A6D2E] font-arabic">
              ٢. قيد التثبيت (Learning)
            </div>
            <p className="text-xs text-[#6B746B] font-arabic">
              تسميعان متتاليان صحيحان عبر جلسات منفصلة.
            </p>
            <div className="font-mono-nums text-lg font-bold text-[#8A6D2E] pt-1">
              {statistics?.learningCount ??
                masteryList.filter((m) => m.masteryStatus === 'learning').length}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#DDEBDD]/55 border border-[#A5C9A8] space-y-1">
            <div className="text-xs font-semibold text-[#2E5A36] font-arabic">
              ٣. متقن / محفوظ (Memorized)
            </div>
            <p className="text-xs text-[#2E5A36]/80 font-arabic">
              ثلاث جلسات تسميع متتالية متقنة ومستقرة.
            </p>
            <div className="font-mono-nums text-lg font-bold text-[#213023] pt-1">
              {statistics?.memorizedCount ??
                masteryList.filter((m) => m.masteryStatus === 'memorized').length}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1">
            <div className="text-xs font-semibold text-rose-800 font-arabic">
              ٤. يحتاج مراجعة (Needs Revision)
            </div>
            <p className="text-xs text-rose-800/80 font-arabic">
              أخطاء متكررة أثناء المراجعة اللاحقة تستدعي التثبيت.
            </p>
            <div className="font-mono-nums text-lg font-bold text-rose-800 pt-1">
              {statistics?.needsRevisionCount ??
                masteryList.filter((m) => m.masteryStatus === 'needs_revision').length}
            </div>
          </div>
        </div>
      </div>

      {/* Personalized Recommendations Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#343D35] font-arabic">
            توصيات المراجعة والحفظ المخصصة لك
          </h2>
          <span className="text-xs text-[#879087] font-arabic">
            تُرتب الأولوية للآيات الأضعف والسور ذات التراجع الملحوظ
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recommendations.map((rec) => {
            const Icon =
              rec.type === 'weak_verse'
                ? RefreshCw
                : rec.type === 'declining_surah'
                  ? Target
                  : rec.type === 'daily_revision'
                    ? BookOpen
                    : Award;

            return (
              <div
                key={rec.id}
                className="nour-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-arabic text-[#879087]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#343D35]">
                      <Icon className="w-3.5 h-3.5 text-[#2E5A36]" aria-hidden="true" />
                      <span>
                        {rec.priority === 'high'
                          ? 'أولوية عالية'
                          : rec.priority === 'medium'
                            ? 'ورد يومي'
                            : 'هدف مقترح'}
                      </span>
                    </span>
                    <span className="font-mono-nums">
                      الآيات {rec.startingVerse}–{rec.endingVerse}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-[#343D35] font-arabic">
                    {rec.title}
                  </h3>
                  <p className="text-xs text-[#6B746B] font-arabic leading-relaxed">
                    {rec.reason}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#F3EBDD] flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onStartPractice(rec.surahId, rec.startingVerse, rec.endingVerse)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 nour-btn-primary text-xs font-arabic font-semibold rounded-xl"
                  >
                    <span>ابدأ تسميع هذا المقطع</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Verse Mastery Table */}
      <section className="nour-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F3EBDD] flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-[#343D35] font-arabic">
            سجل إتقان الآيات
          </h2>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#FAF9F6] border border-[#E7E4DC] rounded-xl">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'needs_revision', label: 'تحتاج مراجعة' },
                { id: 'practiced', label: 'تم التدرب' },
                { id: 'learning', label: 'قيد التثبيت' },
                { id: 'memorized', label: 'متقن' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-arabic font-medium rounded-lg transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-[#A5C9A8] text-[#213023]'
                    : 'text-[#879087] hover:text-[#343D35]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredMastery.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#879087] font-arabic">
            لا توجد آيات في هذا التصنيف حالياً.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm font-arabic">
              <thead className="bg-[#FAF9F6] border-b border-[#F3EBDD] text-xs text-[#879087]">
                <tr>
                  <th className="py-3 px-4 font-medium">السورة والآية</th>
                  <th className="py-3 px-4 font-medium">الحالة</th>
                  <th className="py-3 px-4 font-medium">محاولات صحيحة</th>
                  <th className="py-3 px-4 font-medium">أخطاء</th>
                  <th className="py-3 px-4 font-medium">آخر دقة</th>
                  <th className="py-3 px-4 font-medium">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EBDD]">
                {filteredMastery.map((m) => {
                  const surah = surahMap.get(m.surahId);
                  const label = getMasteryLabel(m.masteryStatus);
                  return (
                    <tr key={m.verseId} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-medium text-[#343D35]">
                        {surah?.name ?? `سورة ${m.surahId}`} · آية {m.verseNumber}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-medium ${
                            m.masteryStatus === 'memorized'
                              ? 'text-[#2E5A36]'
                              : m.masteryStatus === 'learning'
                                ? 'text-[#8A6D2E]'
                                : m.masteryStatus === 'needs_revision'
                                  ? 'text-rose-700'
                                  : 'text-[#6B746B]'
                          }`}
                        >
                          {label.ar}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-nums text-[#343D35]">
                        {m.successCount}
                      </td>
                      <td className="py-3 px-4 font-mono-nums text-[#343D35]">
                        {m.failCount}
                      </td>
                      <td className="py-3 px-4 font-mono-nums text-[#343D35]">
                        {m.lastAccuracy}%
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            onStartPractice(m.surahId, m.verseNumber, m.verseNumber)
                          }
                          className="text-xs text-[#2E5A36] hover:underline font-semibold"
                        >
                          تسميع الآية
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
