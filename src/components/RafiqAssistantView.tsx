import React, { useState } from 'react';
import { Send } from 'lucide-react';
import type {
  RecitationErrorDoc,
  RecitationSessionDoc,
  RecitationStatisticsDoc,
  VerseMasteryDoc,
} from '../types/quran.ts';

interface RafiqAssistantViewProps {
  displayName: string;
  statistics: RecitationStatisticsDoc | null;
  sessions: RecitationSessionDoc[];
  masteryList: VerseMasteryDoc[];
  recentErrors: RecitationErrorDoc[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTED_PROMPTS = [
  'ما هي الآيات التي أحتاج إلى مراجعتها؟',
  'اختبرني في الآيات التي أخطأت فيها',
  'كيف أحسن حفظي لسورة الملك؟',
  'لخص لي تقدمي في التسميع واقترح خطة مراجعة لليوم',
];

export function RafiqAssistantView({
  displayName,
  statistics,
  sessions,
  masteryList,
  recentErrors,
}: RafiqAssistantViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'السلام عليكم ورحمة الله وبركاته. أنا «رفيق القرآن» — مستشارك الشخصي للحفظ والمراجعة. أقرأ سجل تسميعك الفعلي والآيات التي أخطأت فيها لأقترح عليك خطة مراجعة دقيقة أو أختبرك فيها.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const weakVerses = masteryList
    .filter(
      (m) =>
        m.masteryStatus === 'needs_revision' ||
        m.failCount > 0 ||
        m.lastAccuracy < 85
    )
    .sort((a, b) => b.failCount - a.failCount || a.lastAccuracy - b.lastAccuracy)
    .slice(0, 15);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setSending(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextMessages
            .filter((m) => m.id !== 'welcome')
            .map((m) => ({ role: m.role, content: m.content })),
          userContext: {
            displayName,
            statistics: statistics ?? null,
            recentSessions: sessions.slice(0, 10).map((s) => ({
              surahId: s.surahId,
              surahName: s.surahName,
              startingVerse: s.startingVerse,
              endingVerse: s.endingVerse,
              accuracy: s.accuracy,
              durationSeconds: s.durationSeconds,
              versesWithErrors: s.versesWithErrors,
              dateIso: new Date(s.startTimeMs).toISOString(),
            })),
            weakVerses: weakVerses.map((w) => ({
              surahId: w.surahId,
              verseNumber: w.verseNumber,
              masteryStatus: w.masteryStatus,
              failCount: w.failCount,
              successCount: w.successCount,
              lastAccuracy: w.lastAccuracy,
            })),
            recentErrors: recentErrors.slice(0, 20).map((e) => ({
              surahId: e.surahId,
              verseNumber: e.verseNumber,
              expectedWord: e.expectedWord,
              recognizedWord: e.recognizedWord,
              errorType: e.errorType,
            })),
          },
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر الاتصال برفيق القرآن.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.reply || '',
        },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'حدث خطأ أثناء المحادثة.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="nour-card overflow-hidden flex flex-col min-h-[640px]" dir="rtl">
      {/* Assistant Header with Geometric Islamic Rosette SVG */}
      <div className="px-6 py-4 border-b border-[#F3EBDD] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#DDEBDD] border border-[#A5C9A8] flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 40 40"
              className="w-7 h-7 text-[#8A6D2E]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <polygon points="20,4 24,13 34,10 27,18 36,24 26,26 28,36 20,29 12,36 14,26 4,24 13,18 6,10 16,13" />
              <circle cx="20" cy="20" r="5" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#343D35] font-arabic">
              رفيق القرآن
            </h1>
            <p className="text-xs text-[#6B746B] font-arabic">
              مرشد حفظ مبني على جلسات تسميعك الحقيقية وأخطائك المسجلة
            </p>
          </div>
        </div>

        {/* Grounded Data Context Summary */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-arabic text-[#879087]">
          <span className="tabular-nums">
            {statistics?.totalSessions ?? sessions.length} جلسة
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {weakVerses.length} آيات للمراجعة
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            متوسط الدقة {statistics?.averageAccuracy ?? 0}%
          </span>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="px-6 py-3 border-b border-[#F3EBDD] flex flex-wrap gap-2 bg-white">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending}
            onClick={() => void sendMessage(prompt)}
            className="px-3 py-1.5 text-xs font-arabic text-[#343D35] bg-[#FAF9F6] border border-[#E7E4DC] rounded-lg hover:bg-[#DDEBDD]/50 hover:border-[#A5C9A8] transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 p-6 space-y-4 overflow-y-auto max-h-[460px] bg-white">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}
          >
            <div
              className={`max-w-2xl rounded-2xl px-4 py-3 text-sm font-arabic leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#DDEBDD] border border-[#A5C9A8] text-[#213023]'
                  : 'bg-[#FAF9F6] border border-[#E7E4DC] text-[#343D35]'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-end">
            <div className="rounded-2xl px-4 py-3 text-xs font-arabic bg-[#FAF9F6] border border-[#E7E4DC] text-[#879087]">
              جاري تحليل سجل تسميعك وإعداد الإجابة...
            </div>
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-arabic text-rose-800">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="p-4 border-t border-[#F3EBDD] bg-[#FAF9F6] flex items-center gap-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="اسأل رفيق القرآن عن حفظك أو اطلب اختباراً في الآيات التي أخطأت فيها..."
          className="flex-1 h-11 px-4 rounded-xl border border-[#E7E4DC] bg-white text-sm font-arabic text-[#343D35] focus:outline-none focus:ring-2 focus:ring-[#A5C9A8]"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="inline-flex items-center gap-2 h-11 px-5 nour-btn-primary text-sm font-arabic font-semibold rounded-xl disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <span>إرسال</span>
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
