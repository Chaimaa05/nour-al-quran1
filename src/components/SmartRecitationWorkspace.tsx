import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { useQuranRecitationAudio } from '../hooks/useQuranRecitationAudio.ts';
import type {
  AlignmentResult,
  RecognitionProvider,
  SurahData,
  SurahMeta,
  VerseMasteryDoc,
} from '../types/quran.ts';
import { getMasteryLabel } from '../utils/masteryRules.ts';
import { InteractiveQuranReader } from './InteractiveQuranReader.tsx';

interface SmartRecitationWorkspaceProps {
  surahs: SurahMeta[];
  selectedSurahId: number;
  startingVerse: number;
  endingVerse: number;
  onChangeSelection: (surahId: number, start: number, end: number) => void;
  provider: RecognitionProvider;
  onChangeProvider: (p: RecognitionProvider) => void;
  providersInfo: Array<{
    id: RecognitionProvider;
    label: string;
    description: string;
    configured: boolean;
  }>;
  masteryMap: Map<string, VerseMasteryDoc>;
  isAuthenticated: boolean;
  onSignInPrompt: () => void;
  onPersistSession: (params: {
    alignment: AlignmentResult;
    startTimeMs: number;
    endTimeMs: number;
    durationSeconds: number;
  }) => Promise<void>;
  onOverrideVerseInLastSession: (verseNumber: number) => Promise<void>;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SmartRecitationWorkspace({
  surahs,
  selectedSurahId,
  startingVerse,
  endingVerse,
  onChangeSelection,
  provider,
  onChangeProvider,
  providersInfo,
  masteryMap,
  isAuthenticated,
  onSignInPrompt,
  onPersistSession,
  onOverrideVerseInLastSession,
}: SmartRecitationWorkspaceProps) {
  const [surahData, setSurahData] = useState<SurahData | null>(null);
  const [loadingSurah, setLoadingSurah] = useState<boolean>(false);
  const [surahLoadError, setSurahLoadError] = useState<string | null>(null);
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [alignment, setAlignment] = useState<AlignmentResult | null>(null);
  const [savingSession, setSavingSession] = useState<boolean>(false);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [lastDuration, setLastDuration] = useState<number>(0);

  // Fetch verified Surah text from backend repository
  useEffect(() => {
    let active = true;
    setLoadingSurah(true);
    setSurahLoadError(null);
    fetch(`/api/quran/surah/${selectedSurahId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('تعذر تحميل نص السورة الموثق.');
        return (await res.json()) as { surah: SurahData };
      })
      .then((data) => {
        if (!active) return;
        setSurahData(data.surah);
        setAlignment(null);
        setSavedSuccess(false);
      })
      .catch((err) => {
        if (!active) return;
        setSurahLoadError(
          err instanceof Error ? err.message : 'تعذر تحميل نص السورة.'
        );
      })
      .finally(() => {
        if (active) setLoadingSurah(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSurahId]);

  const visibleVerses = useMemo(() => {
    if (!surahData) return [];
    const s = Math.max(1, Math.min(startingVerse, surahData.numberOfAyahs));
    const e = Math.max(s, Math.min(endingVerse, surahData.numberOfAyahs));
    return surahData.ayahs.filter(
      (v) => v.numberInSurah >= s && v.numberInSurah <= e
    );
  }, [surahData, startingVerse, endingVerse]);

  const handleAlignmentUpdate = useCallback((next: AlignmentResult) => {
    setAlignment(next);
  }, []);

  const handleSessionCompleted = useCallback(
    async (params: {
      alignment: AlignmentResult;
      startTimeMs: number;
      endTimeMs: number;
      durationSeconds: number;
    }) => {
      setAlignment(params.alignment);
      setLastDuration(params.durationSeconds);
      setSavingSession(true);
      setSavedSuccess(false);
      try {
        await onPersistSession(params);
        setSavedSuccess(true);
      } finally {
        setSavingSession(false);
      }
    },
    [onPersistSession]
  );

  const {
    lifecycle,
    micPermission,
    errorMessage,
    audioLevel,
    elapsedSeconds,
    liveTranscript,
    statusNote,
    startRecitation,
    pauseRecitation,
    resumeRecitation,
    stopRecitation,
    resetRecitation,
  } = useQuranRecitationAudio({
    surahId: selectedSurahId,
    startingVerse,
    endingVerse,
    provider,
    onAlignmentUpdate: handleAlignmentUpdate,
    onSessionCompleted: handleSessionCompleted,
  });

  const isActiveSession = lifecycle === 'recording' || lifecycle === 'paused';

  const handleOverrideVerse = async (verseNumber: number) => {
    if (!alignment) return;
    // Optimistically update local alignment view immediately
    const updatedVerses = alignment.verses.map((v) => {
      if (v.verseNumber !== verseNumber) return v;
      return {
        ...v,
        evaluationStatus: 'corrected_by_user' as const,
        accuracy: 100,
        words: v.words.map((w) => ({
          ...w,
          state: 'correct' as const,
          errorType: undefined,
        })),
      };
    });
    const remainingErrors = alignment.errors.filter(
      (e) => e.verseNumber !== verseNumber
    );
    const versesCorrect = updatedVerses.filter(
      (v) =>
        v.evaluationStatus === 'correct' ||
        v.evaluationStatus === 'corrected_by_user'
    ).length;
    const versesWithErrors = updatedVerses.filter(
      (v) => v.evaluationStatus === 'error' || v.evaluationStatus === 'incomplete'
    ).length;
    const nextAccuracy =
      alignment.versesAttempted > 0
        ? Math.min(
            100,
            Math.round((versesCorrect / alignment.versesAttempted) * 100)
          )
        : 100;

    setAlignment({
      ...alignment,
      verses: updatedVerses,
      errors: remainingErrors,
      versesCorrect,
      versesWithErrors,
      missedWordsCount: remainingErrors.filter(
        (e) => e.errorType === 'missing' || e.errorType === 'incomplete_stop'
      ).length,
      accuracy: nextAccuracy,
    });

    await onOverrideVerseInLastSession(verseNumber);
  };

  const currentSurahMeta = surahs.find((s) => s.number === selectedSurahId);
  const maxAyahs = currentSurahMeta?.numberOfAyahs ?? surahData?.numberOfAyahs ?? 7;

  return (
    <div className="space-y-6">
      {/* Control & Configuration Deck */}
      <section className="nour-card p-6 space-y-5" dir="rtl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#343D35] font-arabic">
              التسميع الذكي
            </h1>
            <p className="text-sm text-[#6B746B] font-arabic mt-1">
              اختر السورة ونطاق الآيات ثم ابدأ التلاوة بصوتك لتتبع الحفظ كلمة بكلمة.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Display mode segmented switch */}
            <div className="inline-flex items-center p-1 bg-[#FAF9F6] rounded-xl border border-[#E7E4DC]">
              <button
                type="button"
                onClick={() => setBlindMode(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-arabic font-medium rounded-lg transition-colors whitespace-nowrap ${
                  !blindMode
                    ? 'bg-[#A5C9A8] text-[#213023]'
                    : 'text-[#879087] hover:text-[#343D35]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إظهار المصحف</span>
              </button>
              <button
                type="button"
                onClick={() => setBlindMode(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-arabic font-medium rounded-lg transition-colors whitespace-nowrap ${
                  blindMode
                    ? 'bg-[#A5C9A8] text-[#213023]'
                    : 'text-[#879087] hover:text-[#343D35]'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>الاختبار الغيبي</span>
              </button>
            </div>
          </div>
        </div>

        {/* Selectors Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#6B746B] font-arabic">
              السورة
            </span>
            <select
              disabled={isActiveSession}
              value={selectedSurahId}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                const meta = surahs.find((s) => s.number === nextId);
                const count = meta?.numberOfAyahs ?? 7;
                onChangeSelection(nextId, 1, Math.min(10, count));
              }}
              className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm text-[#343D35] font-arabic focus:outline-none focus:ring-2 focus:ring-[#A5C9A8] disabled:opacity-60"
            >
              {surahs.map((s) => (
                <option key={s.number} value={s.number}>
                  {s.number}. {s.name} ({s.englishName}) — {s.numberOfAyahs} آية
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#6B746B] font-arabic">
              من الآية
            </span>
            <select
              disabled={isActiveSession}
              value={startingVerse}
              onChange={(e) => {
                const nextStart = Number(e.target.value);
                onChangeSelection(
                  selectedSurahId,
                  nextStart,
                  Math.max(nextStart, endingVerse)
                );
              }}
              className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm text-[#343D35] font-mono-nums focus:outline-none focus:ring-2 focus:ring-[#A5C9A8] disabled:opacity-60"
            >
              {Array.from({ length: maxAyahs }, (_, i) => i + 1).map((num) => (
                <option key={num} value={num}>
                  الآية {num}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#6B746B] font-arabic">
              إلى الآية
            </span>
            <select
              disabled={isActiveSession}
              value={endingVerse}
              onChange={(e) => {
                const nextEnd = Number(e.target.value);
                onChangeSelection(selectedSurahId, startingVerse, nextEnd);
              }}
              className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm text-[#343D35] font-mono-nums focus:outline-none focus:ring-2 focus:ring-[#A5C9A8] disabled:opacity-60"
            >
              {Array.from(
                { length: maxAyahs - startingVerse + 1 },
                (_, i) => startingVerse + i
              ).map((num) => (
                <option key={num} value={num}>
                  الآية {num}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#6B746B] font-arabic">
              محرك التعرف الصوتي
            </span>
            <select
              disabled={isActiveSession}
              value={provider}
              onChange={(e) =>
                onChangeProvider(e.target.value as RecognitionProvider)
              }
              className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm text-[#343D35] font-arabic focus:outline-none focus:ring-2 focus:ring-[#A5C9A8] disabled:opacity-60"
            >
              {providersInfo.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                  {!p.configured ? ' (يتطلب إعداد مفتاح)' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Voice Controls & Live Meter Bar */}
        <div className="pt-3 border-t border-[#F3EBDD] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {lifecycle === 'idle' || lifecycle === 'completed' ? (
              <button
                type="button"
                onClick={() => {
                  setAlignment(null);
                  setSavedSuccess(false);
                  void startRecitation();
                }}
                disabled={loadingSurah}
                className="inline-flex items-center gap-2 px-5 py-2.5 nour-btn-primary text-sm font-arabic font-semibold rounded-xl disabled:opacity-50 whitespace-nowrap"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>
                  {lifecycle === 'completed' ? 'بدء جلسة جديدة' : 'بدء التسميع'}
                </span>
              </button>
            ) : lifecycle === 'requesting_mic' ? (
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F3EBDD] text-[#343D35] text-sm font-arabic font-semibold rounded-xl opacity-85 whitespace-nowrap"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>جاري طلب إذن الميكروفون...</span>
              </button>
            ) : lifecycle === 'processing' ? (
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F3EBDD] text-[#343D35] text-sm font-arabic font-semibold rounded-xl opacity-85 whitespace-nowrap"
              >
                <span>جاري تحليل التلاوة...</span>
              </button>
            ) : (
              <>
                {lifecycle === 'recording' ? (
                  <button
                    type="button"
                    onClick={pauseRecitation}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F3EBDD] border border-[#D6B779] text-[#6B501B] text-sm font-arabic font-semibold rounded-xl hover:bg-[#EAE0CE] transition-colors whitespace-nowrap"
                  >
                    <Pause className="w-4 h-4" aria-hidden="true" />
                    <span>إيقاف مؤقت</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resumeRecitation}
                    className="inline-flex items-center gap-2 px-4 py-2.5 nour-btn-primary text-sm font-arabic font-semibold rounded-xl whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>استئناف</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void stopRecitation()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-rose-100 border border-rose-300 text-rose-900 text-sm font-arabic font-semibold rounded-xl hover:bg-rose-200 transition-colors whitespace-nowrap"
                >
                  <Square className="w-4 h-4" aria-hidden="true" />
                  <span>إنهاء وحفظ الجلسة</span>
                </button>
              </>
            )}

            {(alignment || lifecycle === 'completed') && !isActiveSession && (
              <button
                type="button"
                onClick={() => {
                  resetRecitation();
                  setAlignment(null);
                  setSavedSuccess(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#E7E4DC] bg-white text-[#343D35] text-xs font-arabic font-medium rounded-xl hover:bg-[#FAF9F6] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>إعادة التهيئة</span>
              </button>
            )}
          </div>

          {/* Acoustic Meter & Timer */}
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-2.5" aria-label="مستوى الصوت">
              <Volume2 className="w-4 h-4 text-[#879087]" aria-hidden="true" />
              <div className="flex items-end gap-0.5 h-5 w-24">
                {Array.from({ length: 12 }, (_, idx) => {
                  const threshold = ((idx + 1) / 12) * 100;
                  const active = isActiveSession && audioLevel >= threshold * 0.65;
                  return (
                    <span
                      key={idx}
                      style={{ height: `${30 + ((idx * 17) % 70)}%` }}
                      className={`w-1.5 rounded-sm transition-colors ${
                        active ? 'bg-[#76A87B]' : 'bg-[#E7E4DC]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="font-mono-nums text-lg font-semibold text-[#343D35] px-3 py-1 bg-[#FAF9F6] border border-[#E7E4DC] rounded-xl">
              {formatTimer(elapsedSeconds)}
            </div>
          </div>
        </div>

        {/* Status / Permission Feedback */}
        {(errorMessage || statusNote || micPermission === 'denied') && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-arabic flex items-center justify-between gap-3 ${
              errorMessage || micPermission === 'denied'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#343D35]'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage || statusNote}</span>
            </div>
            {alignment && (
              <span className="font-mono-nums text-[#879087] shrink-0">
                الآية الحالية: {alignment.currentVerseNumber} · الدقة: {alignment.accuracy}%
              </span>
            )}
          </div>
        )}

        {/* Live Recognized Transcript Preview */}
        {liveTranscript && (
          <div className="px-4 py-2.5 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC] text-xs font-arabic text-[#343D35] flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#2E5A36]">النص الملتقط:</span>
            <span className="font-quran text-base text-[#343D35]">{liveTranscript}</span>
          </div>
        )}
      </section>

      {/* Verified Interactive Quran Reader */}
      {loadingSurah ? (
        <div className="nour-card p-10 text-center text-sm text-[#879087] font-arabic">
          جاري تحميل الآيات القرآنية الموثقة...
        </div>
      ) : surahLoadError ? (
        <div className="nour-card border-rose-200 p-8 text-center text-sm text-rose-800 font-arabic">
          {surahLoadError}
        </div>
      ) : surahData ? (
        <InteractiveQuranReader
          surahName={surahData.name}
          surahNumber={surahData.number}
          bismillahUthmani={surahData.bismillahUthmani}
          showBismillah={Boolean(surahData.hasBismillah && startingVerse === 1)}
          verses={visibleVerses}
          alignment={alignment}
          blindMode={blindMode}
          isReciting={lifecycle === 'recording'}
          onOverrideVerseCorrect={
            lifecycle === 'completed' ? handleOverrideVerse : undefined
          }
        />
      ) : null}

      {/* Post-Session Evaluation Summary */}
      {lifecycle === 'completed' && alignment && (
        <section
          className="nour-card p-6 space-y-6"
          dir="rtl"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F3EBDD] pb-4">
            <div>
              <h2 className="text-lg font-bold text-[#343D35] font-arabic">
                ملخص تقييم الجلسة
              </h2>
              <p className="text-xs text-[#879087] font-arabic mt-0.5">
                {alignment.surahName} · الآيات {alignment.startingVerse}–{alignment.endingVerse} · المدة {formatTimer(lastDuration)}
              </p>
            </div>

            <div className="flex items-center gap-3">
              {savingSession ? (
                <span className="text-xs text-[#879087] font-arabic">
                  جاري حفظ التقدم في ملف الحفظ...
                </span>
              ) : savedSuccess && isAuthenticated ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2E5A36] font-arabic">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>تم حفظ الجلسة وتحديث مستوى الإتقان</span>
                </span>
              ) : !isAuthenticated ? (
                <button
                  type="button"
                  onClick={onSignInPrompt}
                  className="px-3.5 py-1.5 text-xs font-arabic font-semibold nour-btn-primary rounded-lg"
                >
                  سجّل الدخول لحفظ السجل وتقدم الحفظ
                </button>
              ) : null}
            </div>
          </div>

          {/* 5 Quantitative Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="p-4 rounded-xl bg-[#DDEBDD]/45 border border-[#A5C9A8]">
              <div className="text-xs text-[#2E5A36] font-arabic">نسبة الدقة</div>
              <div className="text-2xl font-bold text-[#213023] font-mono-nums mt-1">
                {alignment.accuracy}%
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-xs text-[#879087] font-arabic">الآيات المتلوة</div>
              <div className="text-2xl font-bold text-[#343D35] font-mono-nums mt-1">
                {alignment.versesAttempted}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-xs text-[#879087] font-arabic">آيات صحيحة</div>
              <div className="text-2xl font-bold text-[#2E5A36] font-mono-nums mt-1">
                {alignment.versesCorrect}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-xs text-[#879087] font-arabic">آيات بملاحظات</div>
              <div className="text-2xl font-bold text-rose-700 font-mono-nums mt-1">
                {alignment.versesWithErrors}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-xs text-[#879087] font-arabic">كلمات مفقودة</div>
              <div className="text-2xl font-bold text-[#343D35] font-mono-nums mt-1">
                {alignment.missedWordsCount}
              </div>
            </div>
          </div>

          {/* Mastery Status Progression for Practiced Verses */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#343D35] font-arabic">
              تحديث حالة الحفظ للآيات المتلوة
            </h3>
            <div className="flex flex-wrap gap-2">
              {alignment.verses
                .filter((v) => v.words.some((w) => w.state !== 'pending'))
                .map((v) => {
                  const m = masteryMap.get(v.verseId);
                  const label = getMasteryLabel(m?.masteryStatus ?? 'practiced');
                  return (
                    <div
                      key={v.verseId}
                      className="px-3 py-1.5 rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] text-xs font-arabic text-[#343D35] flex items-center gap-2"
                    >
                      <span className="font-mono-nums font-semibold text-[#343D35]">
                        آية {v.verseNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{label.ar}</span>
                      {m && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-nums text-[#879087]">
                            {m.consecutiveSuccesses}/3 جلسات
                          </span>
                        </>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Disclaimer */}
          <p className="text-xs text-[#879087] font-arabic leading-relaxed border-t border-[#F3EBDD] pt-4">
            {alignment.disclaimer}
          </p>
        </section>
      )}
    </div>
  );
}
