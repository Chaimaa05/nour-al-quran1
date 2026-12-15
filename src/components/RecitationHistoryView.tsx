import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, CheckCircle2, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { loadSessionDetails } from '../services/recitationStore.ts';
import type {
  RecitationErrorDoc,
  RecitationSegmentDoc,
  RecitationSessionDoc,
  RecitationStatisticsDoc,
} from '../types/quran.ts';

interface RecitationHistoryViewProps {
  uid: string | null;
  sessions: RecitationSessionDoc[];
  statistics: RecitationStatisticsDoc | null;
  loading: boolean;
  onSignInPrompt: () => void;
  onStartPractice: (surahId: number, start: number, end: number) => void;
  onManualOverrideSegment: (
    session: RecitationSessionDoc,
    segment: RecitationSegmentDoc,
    errorsForVerse: RecitationErrorDoc[]
  ) => Promise<void>;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m} د ${s} ث`;
}

export function RecitationHistoryView({
  uid,
  sessions,
  statistics,
  loading,
  onSignInPrompt,
  onStartPractice,
  onManualOverrideSegment,
}: RecitationHistoryViewProps) {
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [detailsCache, setDetailsCache] = useState<
    Record<
      string,
      { segments: RecitationSegmentDoc[]; errors: RecitationErrorDoc[] }
    >
  >({});
  const [loadingDetailsId, setLoadingDetailsId] = useState<string | null>(null);

  const chartData = useMemo(() => {
    return [...sessions]
      .slice(0, 15)
      .reverse()
      .map((s, idx) => ({
        name: `#${idx + 1} ${s.surahName.replace(/^سُورَةُ\s+/, '')}`,
        accuracy: Math.round(s.accuracy),
        correct: s.versesCorrect,
        errors: s.versesWithErrors,
        date: new Date(s.startTimeMs).toLocaleDateString('ar-SA', {
          month: 'short',
          day: 'numeric',
        }),
      }));
  }, [sessions]);

  const toggleExpand = async (session: RecitationSessionDoc) => {
    if (expandedSessionId === session.id) {
      setExpandedSessionId(null);
      return;
    }
    setExpandedSessionId(session.id);
    if (!detailsCache[session.id] && uid) {
      setLoadingDetailsId(session.id);
      try {
        const res = await loadSessionDetails(uid, session.id);
        setDetailsCache((prev) => ({ ...prev, [session.id]: res }));
      } finally {
        setLoadingDetailsId(null);
      }
    }
  };

  if (loading) {
    return (
      <div className="space-y-4" dir="rtl">
        <div className="h-28 nour-card animate-pulse" />
        <div className="h-72 nour-card animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#343D35] font-arabic">
            سجل التسميع والتطور
          </h1>
          <p className="text-sm text-[#6B746B] font-arabic mt-1">
            متابعة الجلسات السابقة، تطور الدقة عبر الزمن، ومراجعة الأخطاء المسجلة.
          </p>
        </div>
        {!uid && (
          <button
            type="button"
            onClick={onSignInPrompt}
            className="px-4 py-2 nour-btn-primary text-xs font-arabic font-semibold rounded-xl"
          >
            تسجيل الدخول لمزامنة السجل
          </button>
        )}
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="nour-card p-5">
          <div className="text-xs text-[#879087] font-arabic">إجمالي الجلسات</div>
          <div className="text-2xl font-bold text-[#343D35] font-mono-nums mt-1">
            {statistics?.totalSessions ?? sessions.length}
          </div>
        </div>
        <div className="nour-card p-5 bg-[#DDEBDD]/35">
          <div className="text-xs text-[#2E5A36] font-arabic">متوسط الدقة العام</div>
          <div className="text-2xl font-bold text-[#213023] font-mono-nums mt-1">
            {statistics?.averageAccuracy ?? 0}%
          </div>
        </div>
        <div className="nour-card p-5">
          <div className="text-xs text-[#879087] font-arabic">الوقت المستغرق</div>
          <div className="text-2xl font-bold text-[#343D35] font-mono-nums mt-1">
            {formatDuration(statistics?.totalDurationSeconds ?? 0)}
          </div>
        </div>
        <div className="nour-card p-5 bg-[#F3EBDD]/45">
          <div className="text-xs text-[#8A6D2E] font-arabic">آيات متقنة</div>
          <div className="text-2xl font-bold text-[#343D35] font-mono-nums mt-1">
            {statistics?.memorizedCount ?? 0}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {sessions.length === 0 ? (
        <div className="nour-card p-10 text-center space-y-3">
          <h2 className="text-base font-semibold text-[#343D35] font-arabic">
            لا توجد جلسات تسميع مسجلة بعد
          </h2>
          <p className="text-sm text-[#6B746B] font-arabic max-w-md mx-auto">
            ابدأ أول جلسة تسميع صوتي ليقوم النظام بتحليل تلاوتك تلقائياً وبناء منحنى تقدمك.
          </p>
          <button
            type="button"
            onClick={() => onStartPractice(1, 1, 7)}
            className="mt-2 px-5 py-2.5 nour-btn-primary text-sm font-arabic font-semibold rounded-xl"
          >
            ابدأ التسميع بسورة الفاتحة
          </button>
        </div>
      ) : (
        <>
          {/* Progress Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="nour-card p-6 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-[#343D35] font-arabic">
                  تطور نسبة الدقة عبر الجلسات
                </h2>
                <p className="text-xs text-[#879087] font-arabic">
                  نسبة الكلمات الصحيحة في آخر {chartData.length} جلسات
                </p>
              </div>
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3EBDD" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#879087' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#879087' }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="accuracy"
                      name="الدقة %"
                      stroke="#76A87B"
                      fill="#DDEBDD"
                      strokeWidth={2.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="nour-card p-6 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-[#343D35] font-arabic">
                  توزيع الآيات الصحيحة مقابل الملاحظات
                </h2>
                <p className="text-xs text-[#879087] font-arabic">
                  مقارنة الآيات المتقنة والآيات التي احتوت على أخطاء
                </p>
              </div>
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3EBDD" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#879087' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#879087' }} />
                    <Tooltip />
                    <Bar dataKey="correct" name="آيات صحيحة" fill="#A5C9A8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="errors" name="آيات بأخطاء" fill="#D6B779" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Sessions Table / List */}
          <div className="nour-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F3EBDD]">
              <h2 className="text-base font-semibold text-[#343D35] font-arabic">
                سجل الجلسات التفصيلي
              </h2>
            </div>
            <div className="divide-y divide-[#F3EBDD]">
              {sessions.map((s) => {
                const isExpanded = expandedSessionId === s.id;
                const details = detailsCache[s.id];

                return (
                  <div key={s.id} className="p-5 hover:bg-[#FAF9F6] transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span className="font-quran text-xl text-[#343D35]">
                            {s.surahName}
                          </span>
                          <span className="text-xs font-arabic text-[#879087]">
                            الآيات {s.startingVerse}–{s.endingVerse}
                          </span>
                          {s.userCorrected && (
                            <span className="text-xs font-arabic text-[#2E5A36]">
                              · تم تعديل التقييم يدوياً
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-[#879087] font-arabic">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                            {new Date(s.startTimeMs).toLocaleString('ar-SA', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            {formatDuration(s.durationSeconds)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {s.versesWithErrors} آية بملاحظات · {s.missedWordsCount} كلمات مفقودة
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`font-mono-nums text-base font-bold ${
                            s.accuracy >= 85
                              ? 'text-[#2E5A36]'
                              : s.accuracy >= 65
                                ? 'text-[#8A6D2E]'
                                : 'text-rose-700'
                          }`}
                        >
                          {Math.round(s.accuracy)}%
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onStartPractice(s.surahId, s.startingVerse, s.endingVerse)
                          }
                          className="px-3 py-1.5 text-xs font-arabic font-medium border border-[#E7E4DC] bg-white rounded-xl hover:bg-[#F3EBDD] text-[#343D35]"
                        >
                          إعادة التسميع
                        </button>
                        {uid && (
                          <button
                            type="button"
                            onClick={() => void toggleExpand(s)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-arabic font-medium text-[#2E5A36] hover:bg-[#DDEBDD]/50 rounded-xl"
                          >
                            <span>التفاصيل</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t border-[#F3EBDD] space-y-3">
                        {loadingDetailsId === s.id ? (
                          <p className="text-xs text-[#879087] font-arabic">
                            جاري تحميل تفاصيل الآيات والأخطاء...
                          </p>
                        ) : details ? (
                          <div className="space-y-3">
                            {details.segments.map((seg) => {
                              const verseErrors = details.errors.filter(
                                (e) => e.verseNumber === seg.verseNumber && !e.resolvedByUser
                              );
                              return (
                                <div
                                  key={seg.id}
                                  className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC] flex flex-wrap items-center justify-between gap-3"
                                >
                                  <div className="space-y-1 max-w-2xl">
                                    <div className="flex items-center gap-2 text-xs text-[#879087] font-arabic">
                                      <span className="font-semibold text-[#343D35]">
                                        الآية {seg.verseNumber}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {seg.evaluationStatus === 'correct' ||
                                        seg.evaluationStatus === 'corrected_by_user'
                                          ? 'صحيحة'
                                          : seg.evaluationStatus === 'needs_review'
                                            ? 'تحتاج تأكيد'
                                            : 'بها ملاحظات'}
                                      </span>
                                    </div>
                                    <p className="font-quran text-lg text-[#343D35]">
                                      {seg.expectedText}
                                    </p>
                                    {verseErrors.length > 0 && (
                                      <p className="text-xs text-rose-700 font-arabic">
                                        الأخطاء المرصودة:{' '}
                                        {verseErrors
                                          .map(
                                            (e) =>
                                              `المتوقع "${e.expectedWord}" (المسموع "${
                                                e.recognizedWord || '—'
                                              }")`
                                          )
                                          .join(' · ')}
                                      </p>
                                    )}
                                  </div>

                                  {seg.evaluationStatus !== 'correct' &&
                                    seg.evaluationStatus !== 'corrected_by_user' && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await onManualOverrideSegment(
                                            s,
                                            seg,
                                            verseErrors
                                          );
                                          const refreshed = await loadSessionDetails(
                                            uid!,
                                            s.id
                                          );
                                          setDetailsCache((prev) => ({
                                            ...prev,
                                            [s.id]: refreshed,
                                          }));
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-arabic font-semibold nour-btn-primary rounded-lg"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>تصحيح: نُطقت بشكل صحيح</span>
                                      </button>
                                    )}
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
