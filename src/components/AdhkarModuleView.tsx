import React, { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type {
  AdhkarCategory,
  DhikrItem,
  UserAdhkarProgressDoc,
} from '../types/islamic.ts';

interface AdhkarModuleViewProps {
  categories: Array<{ id: AdhkarCategory; title: string; subtitle: string }>;
  items: DhikrItem[];
  progress: UserAdhkarProgressDoc;
  onUpdateProgress: (next: UserAdhkarProgressDoc) => void;
}

export function AdhkarModuleView({
  categories,
  items,
  progress,
  onUpdateProgress,
}: AdhkarModuleViewProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<AdhkarCategory>('morning');
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const categoryItems = useMemo(
    () => items.filter((it) => it.category === selectedCategory),
    [items, selectedCategory]
  );

  const activeCategoryMeta = categories.find((c) => c.id === selectedCategory);

  const completedInCategory = categoryItems.filter(
    (it) => (progress.counts[it.id] ?? 0) >= it.repetitionCount
  ).length;

  const progressPct =
    categoryItems.length > 0
      ? Math.round((completedInCategory / categoryItems.length) * 100)
      : 0;

  const handleTapDhikr = (item: DhikrItem) => {
    const current = progress.counts[item.id] ?? 0;
    if (current >= item.repetitionCount) return;

    const nextCount = current + 1;
    const nextCounts = { ...progress.counts, [item.id]: nextCount };
    const nextCompleted = new Set(progress.completedIds);
    if (nextCount >= item.repetitionCount) {
      nextCompleted.add(item.id);
    }

    onUpdateProgress({
      ...progress,
      counts: nextCounts,
      completedIds: Array.from(nextCompleted),
      updatedAtMs: Date.now(),
    });
  };

  const handleResetDhikr = (itemId: string) => {
    const nextCounts = { ...progress.counts };
    delete nextCounts[itemId];
    const nextCompleted = progress.completedIds.filter((id) => id !== itemId);
    onUpdateProgress({
      ...progress,
      counts: nextCounts,
      completedIds: nextCompleted,
      updatedAtMs: Date.now(),
    });
  };

  const handleResetCategory = () => {
    const idsInCat = new Set(categoryItems.map((i) => i.id));
    const nextCounts = { ...progress.counts };
    idsInCat.forEach((id) => delete nextCounts[id]);
    const nextCompleted = progress.completedIds.filter((id) => !idsInCat.has(id));
    onUpdateProgress({
      ...progress,
      counts: nextCounts,
      completedIds: nextCompleted,
      updatedAtMs: Date.now(),
    });
  };

  const toggleSpeak = (item: DhikrItem) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (speakingId === item.id) {
      setSpeakingId(null);
      return;
    }
    const utter = new SpeechSynthesisUtterance(item.arabicText);
    utter.lang = 'ar-SA';
    utter.rate = 0.85;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(item.id);
    window.speechSynthesis.speak(utter);
  };

  const canSpeak =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header & Category Progress */}
      <div className="nour-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#343D35] font-arabic">
              حصن المسلم – الأذكار اليومية الموثقة
            </h1>
            <p className="text-sm text-[#879087] font-arabic mt-1">
              نصوص شرعية موثقة من القرآن الكريم والسنة الصحيحة مع عداد تفاعلي وحفظ التقدم اليومي.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetCategory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-xs font-arabic font-medium text-[#343D35] hover:bg-[#F3EBDD] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>إعادة ضبط القسم</span>
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => {
            const catItems = items.filter((i) => i.category === cat.id);
            const done = catItems.filter(
              (i) => (progress.counts[i.id] ?? 0) >= i.repetitionCount
            ).length;
            const active = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-arabic font-medium transition-colors whitespace-nowrap border ${
                  active
                    ? 'bg-[#A5C9A8] text-[#213023] border-[#93BC97]'
                    : 'bg-[#FAF9F6] text-[#343D35] border-[#E7E4DC] hover:bg-[#DDEBDD]/60'
                }`}
              >
                <span>{cat.title}</span>
                <span className="mr-1.5 font-mono-nums opacity-75">
                  ({done}/{catItems.length})
                </span>
              </button>
            );
          })}
        </div>

        {/* Progress Bar */}
        {activeCategoryMeta && (
          <div className="pt-2 space-y-2">
            <div className="flex items-center justify-between text-xs font-arabic">
              <span className="text-[#879087]">{activeCategoryMeta.subtitle}</span>
              <span className="font-mono-nums font-semibold text-[#343D35]">
                {completedInCategory} / {categoryItems.length} مكتمل ({progressPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#F3EBDD] overflow-hidden">
              <div
                className="h-full bg-[#A5C9A8] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Dhikr Cards Grid */}
      <div className="grid grid-cols-1 gap-4">
        {categoryItems.map((item) => {
          const count = progress.counts[item.id] ?? 0;
          const isCompleted = count >= item.repetitionCount;
          const remaining = Math.max(0, item.repetitionCount - count);

          return (
            <div
              key={item.id}
              className={`nour-card p-6 transition-colors ${
                isCompleted ? 'bg-[#DDEBDD]/35 border-[#A5C9A8]' : 'bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F3EBDD]">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-bold text-[#343D35] font-arabic">
                    {item.title}
                  </h2>
                  {isCompleted && (
                    <span className="inline-flex items-center gap-1 text-xs font-arabic font-semibold text-[#2E5A36]">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>تم</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {canSpeak && (
                    <button
                      type="button"
                      onClick={() => toggleSpeak(item)}
                      aria-label={speakingId === item.id ? 'إيقاف الصوت' : 'استماع للذكر'}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] text-xs font-arabic text-[#343D35] hover:bg-[#F3EBDD]"
                    >
                      {speakingId === item.id ? (
                        <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{speakingId === item.id ? 'إيقاف' : 'استماع'}</span>
                    </button>
                  )}

                  {count > 0 && (
                    <button
                      type="button"
                      onClick={() => handleResetDhikr(item.id)}
                      aria-label="تصفير العداد"
                      className="p-1.5 rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] text-[#879087] hover:text-[#343D35]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <p className="font-quran text-xl sm:text-2xl leading-[2.2] text-[#343D35] py-4">
                {item.arabicText}
              </p>

              {item.virtue && (
                <p className="text-xs text-[#6B746B] font-arabic bg-[#F3EBDD]/55 rounded-xl px-3.5 py-2 mb-4">
                  الفضل: {item.virtue}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <span className="text-xs text-[#879087] font-arabic">
                  المصدر: {item.reference}
                </span>

                <button
                  type="button"
                  onClick={() => handleTapDhikr(item)}
                  disabled={isCompleted}
                  className={`min-w-[140px] px-5 py-2.5 rounded-xl text-sm font-arabic font-semibold transition-all active:scale-[0.98] ${
                    isCompleted
                      ? 'bg-[#DDEBDD] text-[#2E5A36] cursor-default'
                      : 'nour-btn-primary cursor-pointer'
                  }`}
                >
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>مكتمل ({item.repetitionCount})</span>
                    </span>
                  ) : (
                    <span className="font-mono-nums">
                      تكرار: {count} / {item.repetitionCount} (متبقي {remaining})
                    </span>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
