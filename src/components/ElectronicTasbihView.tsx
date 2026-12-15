import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, RotateCcw, Save, Smartphone, Volume2, VolumeX } from 'lucide-react';
import type { TasbihPreset, TasbihSessionDoc } from '../types/islamic.ts';
import { getTodayDateKey } from '../services/islamicStore.ts';

interface ElectronicTasbihViewProps {
  history: TasbihSessionDoc[];
  onSaveSession: (session: Omit<TasbihSessionDoc, 'id'>) => Promise<void>;
}

const TASBIH_PRESETS: TasbihPreset[] = [
  { id: 'subhan', arabicText: 'سُبْحَانَ اللَّهِ', defaultTarget: 33 },
  { id: 'hamd', arabicText: 'الْحَمْدُ لِلَّهِ', defaultTarget: 33 },
  { id: 'akbar', arabicText: 'اللَّهُ أَكْبَرُ', defaultTarget: 34 },
  { id: 'tahlil', arabicText: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ', defaultTarget: 100 },
  { id: 'istighfar', arabicText: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ', defaultTarget: 100 },
  { id: 'subhan_bihamdihi', arabicText: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', defaultTarget: 100 },
  { id: 'salawat', arabicText: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', defaultTarget: 100 },
];

export function ElectronicTasbihView({
  history,
  onSaveSession,
}: ElectronicTasbihViewProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(TASBIH_PRESETS[0].id);
  const [customDhikr, setCustomDhikr] = useState<string>('');
  const [target, setTarget] = useState<number>(33);
  const [count, setCount] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [vibrateEnabled, setVibrateEnabled] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);

  const activeDhikrText =
    selectedPresetId === 'custom'
      ? customDhikr.trim() || 'سبحان الله'
      : TASBIH_PRESETS.find((p) => p.id === selectedPresetId)?.arabicText ??
        TASBIH_PRESETS[0].arabicText;

  const playClickTone = (isTargetReached: boolean) => {
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = isTargetReached ? 660 : 520;
      gain.gain.setValueAtTime(isTargetReached ? 0.14 : 0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isTargetReached ? 0.35 : 0.08));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (isTargetReached ? 0.36 : 0.09));
    } catch {
      // ignore audio context failures
    }
  };

  const handleIncrement = () => {
    const next = count + 1;
    setCount(next);
    setSavedToast(null);
    const reached = next === target;
    playClickTone(reached);

    if (vibrateEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(reached ? [40, 40, 60] : 20);
      } catch {
        // ignore
      }
    }
  };

  const handleSaveAndReset = async () => {
    if (count <= 0 || saving) return;
    setSaving(true);
    try {
      await onSaveSession({
        userId: 'current',
        dhikrText: activeDhikrText,
        count,
        target,
        dateKey: getTodayDateKey(),
        completedTarget: count >= target,
        timestampMs: Date.now(),
      });
      setCount(0);
      setSavedToast('تم حفظ التسبيح في السجل اليومي.');
    } finally {
      setSaving(false);
    }
  };

  const todayKey = getTodayDateKey();
  const todayTotal = useMemo(() => {
    const savedToday = history
      .filter((h) => h.dateKey === todayKey)
      .reduce((sum, h) => sum + h.count, 0);
    return savedToday + count;
  }, [history, todayKey, count]);

  const totalAllTime = useMemo(
    () => history.reduce((sum, h) => sum + h.count, 0) + count,
    [history, count]
  );

  const progressRatio = Math.min(1, count / Math.max(1, target));
  const circumference = 2 * Math.PI * 108;
  const strokeDashoffset = circumference * (1 - progressRatio);

  const supportsVibration =
    typeof navigator !== 'undefined' && 'vibrate' in navigator;

  return (
    <div className="space-y-6" dir="rtl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Circular Counter Card */}
        <div className="lg:col-span-7 nour-card p-6 sm:p-8 flex flex-col items-center text-center space-y-6">
          <div className="w-full flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-bold text-[#343D35] font-arabic">
              المسبحة الإلكترونية
            </h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-arabic ${
                  soundEnabled
                    ? 'bg-[#DDEBDD] border-[#A5C9A8] text-[#213023]'
                    : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#879087]'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>الصوت</span>
              </button>

              {supportsVibration && (
                <button
                  type="button"
                  onClick={() => setVibrateEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-arabic ${
                    vibrateEnabled
                      ? 'bg-[#DDEBDD] border-[#A5C9A8] text-[#213023]'
                      : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#879087]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>الاهتزاز</span>
                </button>
              )}
            </div>
          </div>

          <p className="font-quran text-2xl sm:text-3xl text-[#343D35] bg-[#F3EBDD]/65 px-6 py-3 rounded-2xl w-full">
            {activeDhikrText}
          </p>

          {/* Interactive Circular Tasbih Ring */}
          <button
            type="button"
            onClick={handleIncrement}
            aria-label="اضغط للتسبيح"
            className="relative w-64 h-64 rounded-full flex items-center justify-center bg-[#FAF9F6] border border-[#E7E4DC] shadow-[0_10px_35px_-10px_rgba(165,201,168,0.45)] hover:bg-[#DDEBDD]/35 active:scale-[0.98] transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#A5C9A8]"
          >
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 240 240">
              <circle
                cx="120"
                cy="120"
                r="108"
                stroke="#F3EBDD"
                strokeWidth="12"
                fill="none"
              />
              <circle
                cx="120"
                cy="120"
                r="108"
                stroke={count >= target ? '#D6B779' : '#A5C9A8'}
                strokeWidth="12"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-150"
              />
            </svg>
            <div className="relative z-10 flex flex-col items-center">
              <span className="font-mono-nums text-5xl font-bold text-[#343D35]">
                {count}
              </span>
              <span className="text-xs font-arabic text-[#879087] mt-2">
                الهدف: <span className="font-mono-nums">{target}</span>
              </span>
              {count >= target && (
                <span className="inline-flex items-center gap-1 text-xs font-arabic font-semibold text-[#8A6D2E] mt-1">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>أتممت الهدف</span>
                </span>
              )}
            </div>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleSaveAndReset()}
              disabled={count === 0 || saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl nour-btn-primary text-sm font-arabic font-semibold disabled:opacity-50"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ في السجل وتصفير'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCount(0);
                setSavedToast(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E7E4DC] bg-white text-xs font-arabic font-medium text-[#343D35] hover:bg-[#FAF9F6]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>تصفير فقط</span>
            </button>
          </div>

          {savedToast && (
            <p className="text-xs font-arabic font-medium text-[#2E5A36]">
              {savedToast}
            </p>
          )}
        </div>

        {/* Configuration & Daily Stats */}
        <div className="lg:col-span-5 space-y-6">
          <div className="nour-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#343D35] font-arabic">
              إعداد الذكر والهدف
            </h2>

            <label className="block space-y-1.5">
              <span className="text-xs font-arabic text-[#879087]">اختر الذكر</span>
              <select
                value={selectedPresetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedPresetId(id);
                  const found = TASBIH_PRESETS.find((p) => p.id === id);
                  if (found) setTarget(found.defaultTarget);
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm font-arabic text-[#343D35]"
              >
                {TASBIH_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.arabicText}
                  </option>
                ))}
                <option value="custom">ذكر مخصص...</option>
              </select>
            </label>

            {selectedPresetId === 'custom' && (
              <label className="block space-y-1.5">
                <span className="text-xs font-arabic text-[#879087]">أدخل الذكر المخصص</span>
                <input
                  type="text"
                  value={customDhikr}
                  onChange={(e) => setCustomDhikr(e.target.value)}
                  placeholder="اكتب الذكر هنا..."
                  className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm font-arabic text-[#343D35]"
                />
              </label>
            )}

            <div className="space-y-1.5">
              <span className="text-xs font-arabic text-[#879087]">الهدف المطلوب</span>
              <div className="flex flex-wrap gap-2">
                {[33, 99, 100, 1000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTarget(val)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono-nums border ${
                      target === val
                        ? 'bg-[#A5C9A8] border-[#93BC97] text-[#213023] font-semibold'
                        : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#343D35]'
                    }`}
                  >
                    {val}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={target}
                  onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 33))}
                  aria-label="هدف مخصص"
                  className="w-20 h-8 px-2 rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] text-xs font-mono-nums text-[#343D35]"
                />
              </div>
            </div>
          </div>

          {/* Daily Stats */}
          <div className="grid grid-cols-2 gap-4">
            <div className="nour-card p-5">
              <div className="text-xs font-arabic text-[#879087]">تسبيحات اليوم</div>
              <div className="text-2xl font-bold font-mono-nums text-[#343D35] mt-1">
                {todayTotal}
              </div>
            </div>
            <div className="nour-card p-5">
              <div className="text-xs font-arabic text-[#879087]">الإجمالي المحفوظ</div>
              <div className="text-2xl font-bold font-mono-nums text-[#343D35] mt-1">
                {totalAllTime}
              </div>
            </div>
          </div>

          {/* Saved History */}
          <div className="nour-card p-6 space-y-3">
            <h2 className="text-base font-bold text-[#343D35] font-arabic">
              سجل جلسات التسبيح
            </h2>
            {history.length === 0 ? (
              <p className="text-xs font-arabic text-[#879087]">
                لم تُحفظ جلسات تسبيح بعد. اضغط «حفظ في السجل» بعد إتمام ذكرك.
              </p>
            ) : (
              <div className="divide-y divide-[#F3EBDD] max-h-64 overflow-y-auto">
                {history.slice(0, 15).map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs font-arabic"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#343D35] truncate">
                        {item.dhikrText}
                      </div>
                      <div className="text-[#879087]">
                        {new Date(item.timestampMs).toLocaleString('ar-SA', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </div>
                    </div>
                    <span className="font-mono-nums font-bold text-[#2E5A36] shrink-0">
                      {item.count} / {item.target}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
