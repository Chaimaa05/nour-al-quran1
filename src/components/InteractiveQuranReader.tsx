import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Eye, HelpCircle, X } from 'lucide-react';
import type {
  AlignmentResult,
  DetectedError,
  ErrorCategory,
  QuranVerse,
  WordTokenEvaluation,
} from '../types/quran.ts';

interface InteractiveQuranReaderProps {
  surahName: string;
  surahNumber: number;
  bismillahUthmani?: string;
  showBismillah: boolean;
  verses: QuranVerse[];
  alignment: AlignmentResult | null;
  blindMode: boolean;
  isReciting: boolean;
  onOverrideVerseCorrect?: (verseNumber: number) => void;
}

const ERROR_LABELS: Record<ErrorCategory, { ar: string; hint: string }> = {
  missing: {
    ar: 'كلمة مفقودة',
    hint: 'لم يتم التقاط هذه الكلمة أثناء التلاوة.',
  },
  replaced: {
    ar: 'كلمة مستبدلة',
    hint: 'الكلمة المسموعة تختلف عن الكلمة القرآنية الموثقة.',
  },
  repeated: {
    ar: 'كلمة مكررة',
    hint: 'تم تكرار هذه الكلمة أثناء التلاوة.',
  },
  order: {
    ar: 'اختلاف ترتيب الآيات',
    hint: 'تم تخطي هذه الآية والانتقال إلى آية تالية.',
  },
  incomplete_stop: {
    ar: 'توقف قبل إتمام الآية',
    hint: 'توقفت التلاوة قبل إكمال بقية كلمات الآية.',
  },
  hesitation: {
    ar: 'صعوبة مواصلة التلاوة',
    hint: 'لوحظ توقف أو تردد في هذه الكلمة.',
  },
};

function toArabicIndicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((d) => digits[Number(d)] ?? d)
    .join('');
}

export function InteractiveQuranReader({
  surahName,
  surahNumber,
  bismillahUthmani,
  showBismillah,
  verses,
  alignment,
  blindMode,
  isReciting,
  onOverrideVerseCorrect,
}: InteractiveQuranReaderProps) {
  const [selectedWord, setSelectedWord] = useState<{
    word: WordTokenEvaluation;
    error?: DetectedError;
  } | null>(null);
  const [revealedVerses, setRevealedVerses] = useState<Set<number>>(new Set());

  const toggleRevealVerse = (verseNumber: number) => {
    setRevealedVerses((prev) => {
      const next = new Set(prev);
      if (next.has(verseNumber)) next.delete(verseNumber);
      else next.add(verseNumber);
      return next;
    });
  };

  return (
    <div className="nour-card overflow-hidden">
      {/* Mushaf Header & Accessible Color+Icon Legend */}
      <div className="px-6 py-4 border-b border-[#F3EBDD] flex flex-wrap items-center justify-between gap-4 bg-[#FAF9F6]">
        <div className="flex items-center gap-3" dir="rtl">
          <h2 className="font-quran text-2xl text-[#343D35]">{surahName}</h2>
          <span className="text-xs text-[#879087] font-arabic">
            {verses.length > 0
              ? `الآيات ${toArabicIndicDigits(verses[0].numberInSurah)} – ${toArabicIndicDigits(
                  verses[verses.length - 1].numberInSurah
                )}`
              : ''}
          </span>
        </div>

        {/* Non-hue-only Legend (color + icon + text) */}
        <div
          className="flex flex-wrap items-center gap-4 text-xs text-[#6B746B] font-arabic"
          dir="rtl"
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-[#2E5A36]" aria-hidden="true" />
            <span className="w-2.5 h-2.5 rounded-sm bg-[#DDEBDD] border border-[#A5C9A8]" />
            <span>صحيحة</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5 text-[#8A6D2E]" aria-hidden="true" />
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F3EBDD] border border-[#D6B779]" />
            <span>قيد التلاوة / تحتاج تأكيداً</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-100 border border-rose-500" />
            <span>خطأ أو نقص (اضغط للتفاصيل)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#FAF9F6] border border-[#879087]" />
            <span>لم تُتْلَ بعد</span>
          </span>
        </div>
      </div>

      {/* Mushaf Body */}
      <div className="p-6 sm:p-10 space-y-6 bg-white" dir="rtl">
        {showBismillah && bismillahUthmani && (
          <div className="text-center pb-4 border-b border-[#F3EBDD]">
            <p className="font-quran text-2xl sm:text-3xl text-[#343D35] tracking-wide">
              {bismillahUthmani}
            </p>
          </div>
        )}

        <div className="space-y-6">
          {verses.map((verse) => {
            const alignedVerse = alignment?.verses.find(
              (av) => av.verseNumber === verse.numberInSurah
            );
            const isCurrentVerse =
              isReciting && alignment?.currentVerseNumber === verse.numberInSurah;
            const isRevealed = revealedVerses.has(verse.numberInSurah);

            const tokens: WordTokenEvaluation[] = alignedVerse
              ? alignedVerse.words
              : (() => {
                  const raw = verse.uthmani.split(/\s+/).filter(Boolean);
                  const merged: string[] = [];
                  for (const tok of raw) {
                    const hasLetters = /[\u0621-\u064A\u0671]/.test(tok);
                    if (!hasLetters && merged.length > 0) {
                      merged[merged.length - 1] = `${merged[merged.length - 1]} ${tok}`;
                    } else if (hasLetters) {
                      merged.push(tok);
                    }
                  }
                  return merged.map((w, idx) => ({
                    wordIndex: idx,
                    surahId: surahNumber,
                    verseNumber: verse.numberInSurah,
                    uthmaniWord: w,
                    simpleWord: w,
                    normalizedExpected: w,
                    state: 'pending' as const,
                    confidence: 1,
                  }));
                })();

            return (
              <div
                key={verse.numberInSurah}
                className={`rounded-xl px-4 py-3 transition-colors ${
                  isCurrentVerse
                    ? 'bg-[#F3EBDD]/60 border border-[#D6B779]'
                    : 'border border-transparent hover:bg-[#FAF9F6]'
                }`}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-3 leading-[2.4]">
                  {tokens.map((word) => {
                    const matchedErr = alignment?.errors.find(
                      (e) =>
                        e.verseNumber === verse.numberInSurah &&
                        e.wordIndex === word.wordIndex
                    );

                    const hidePending =
                      blindMode && word.state === 'pending' && !isRevealed;

                    let stateClasses = 'text-[#5E655E]';
                    if (word.state === 'correct') {
                      stateClasses =
                        'bg-[#DDEBDD]/75 text-[#213023] border-b-2 border-[#76A87B] rounded px-1';
                    } else if (word.state === 'active') {
                      stateClasses =
                        'bg-[#F3EBDD] text-[#6B501B] border-b-2 border-[#D6B779] rounded px-1';
                    } else if (word.state === 'error') {
                      stateClasses =
                        'bg-rose-50 text-rose-900 border-b-2 border-rose-500 rounded px-1 cursor-pointer hover:bg-rose-100';
                    }

                    const isSelected =
                      selectedWord?.word.verseNumber === word.verseNumber &&
                      selectedWord?.word.wordIndex === word.wordIndex;

                    return (
                      <button
                        key={`${verse.numberInSurah}_${word.wordIndex}`}
                        type="button"
                        onClick={() => {
                          if (word.state === 'error' || word.state === 'active' || blindMode) {
                            setSelectedWord({ word, error: matchedErr });
                          }
                        }}
                        title={
                          word.state === 'error'
                            ? `اضغط لعرض الكلمة الصحيحة: ${word.uthmaniWord}`
                            : word.state === 'active'
                              ? 'كلمة قيد التلاوة أو تحتاج تأكيداً'
                              : undefined
                        }
                        className={`font-quran text-2xl sm:text-[1.75rem] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A5C9A8] ${stateClasses} ${
                          isSelected ? 'ring-2 ring-rose-500' : ''
                        } ${hidePending ? 'blur-[5px] select-none opacity-45' : ''}`}
                      >
                        {word.uthmaniWord}
                      </button>
                    );
                  })}

                  {/* Authentic Quranic Verse End Ornament */}
                  <span
                    className="inline-flex items-center justify-center font-quran text-xl text-[#8A6D2E] px-1.5 select-none"
                    aria-label={`الآية ${verse.numberInSurah}`}
                  >
                    ﴿{toArabicIndicDigits(verse.numberInSurah)}﴾
                  </span>

                  {blindMode && (
                    <button
                      type="button"
                      onClick={() => toggleRevealVerse(verse.numberInSurah)}
                      className="mr-auto inline-flex items-center gap-1 text-xs font-arabic text-[#6B746B] hover:text-[#343D35] px-2.5 py-1 rounded-lg border border-[#E7E4DC] bg-[#FAF9F6]"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isRevealed ? 'إخفاء' : 'كشف الآية'}</span>
                    </button>
                  )}
                </div>

                {/* Per-verse quick status line when evaluated */}
                {alignedVerse && alignedVerse.evaluationStatus !== 'incomplete' && (
                  <div className="mt-2 pt-2 border-t border-[#F3EBDD] flex flex-wrap items-center justify-between gap-2 text-xs font-arabic text-[#6B746B]">
                    <div className="flex items-center gap-2">
                      {alignedVerse.evaluationStatus === 'correct' ||
                      alignedVerse.evaluationStatus === 'corrected_by_user' ? (
                        <span className="inline-flex items-center gap-1 text-[#2E5A36] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>الآية متقنة</span>
                        </span>
                      ) : alignedVerse.evaluationStatus === 'needs_review' ? (
                        <span className="inline-flex items-center gap-1 text-[#8A6D2E] font-medium">
                          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تحتاج تأكيداً (عدم يقين صوتي)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تحتوي على ملاحظات حفظ</span>
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">الدقة: {alignedVerse.accuracy}%</span>
                    </div>

                    {onOverrideVerseCorrect &&
                      alignedVerse.evaluationStatus !== 'correct' &&
                      alignedVerse.evaluationStatus !== 'corrected_by_user' && (
                        <button
                          type="button"
                          onClick={() => onOverrideVerseCorrect(verse.numberInSurah)}
                          className="text-xs text-[#2E5A36] hover:text-[#213023] font-semibold underline underline-offset-4"
                        >
                          تصحيح: قرأتها بشكل صحيح
                        </button>
                      )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Click-to-inspect Mistake Popover Card */}
        {selectedWord && (
          <div className="mt-4 p-5 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-arabic text-[#879087]">
                <span>الآية {toArabicIndicDigits(selectedWord.word.verseNumber)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {selectedWord.word.errorType
                    ? ERROR_LABELS[selectedWord.word.errorType].ar
                    : selectedWord.word.state === 'active'
                      ? 'عدم يقين في التعرف الصوتي'
                      : 'معاينة الكلمة'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <div>
                  <span className="block text-xs font-arabic text-[#879087]">
                    النص القرآني الموثق:
                  </span>
                  <span className="font-quran text-2xl text-[#2E5A36]">
                    {selectedWord.word.uthmaniWord}
                  </span>
                </div>

                <div>
                  <span className="block text-xs font-arabic text-[#879087]">
                    ما التقطه المحرك:
                  </span>
                  <span className="font-quran text-2xl text-rose-700">
                    {selectedWord.word.recognizedWord || '— (لم تُنطق / غير مسموعة)'}
                  </span>
                </div>
              </div>

              {selectedWord.word.errorType && (
                <p className="text-xs font-arabic text-[#6B746B] pt-1">
                  {ERROR_LABELS[selectedWord.word.errorType].hint}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onOverrideVerseCorrect && (
                <button
                  type="button"
                  onClick={() => {
                    onOverrideVerseCorrect(selectedWord.word.verseNumber);
                    setSelectedWord(null);
                  }}
                  className="px-3.5 py-2 text-xs font-arabic font-semibold nour-btn-primary rounded-lg whitespace-nowrap"
                >
                  اعتماد الآية كصحيحة
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedWord(null)}
                aria-label="إغلاق المعاينة"
                className="p-2 text-[#879087] hover:text-[#343D35] rounded-lg border border-[#E7E4DC] bg-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
