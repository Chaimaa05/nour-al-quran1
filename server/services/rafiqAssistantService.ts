import { GoogleGenAI } from '@google/genai';
import { getSurahById } from './quranRepository.ts';

let aiInstance: GoogleGenAI | null = null;
let aiKeyUsed: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'مفتاح GEMINI_API_KEY غير مُعدّ على الخادم. يرجى التحقق من Settings > Secrets.'
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!aiInstance || aiKeyUsed !== apiKey) {
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    aiKeyUsed = apiKey;
  }
  return aiInstance;
}

export interface RafiqUserContext {
  displayName?: string;
  statistics?: {
    totalSessions: number;
    totalDurationSeconds: number;
    averageAccuracy: number;
    memorizedCount: number;
    learningCount: number;
    practicedCount: number;
    needsRevisionCount: number;
  } | null;
  recentSessions?: Array<{
    surahId: number;
    surahName: string;
    startingVerse: number;
    endingVerse: number;
    accuracy: number;
    durationSeconds: number;
    versesWithErrors: number;
    dateIso: string;
  }>;
  weakVerses?: Array<{
    surahId: number;
    verseNumber: number;
    masteryStatus: string;
    failCount: number;
    successCount: number;
    lastAccuracy: number;
  }>;
  recentErrors?: Array<{
    surahId: number;
    verseNumber: number;
    expectedWord: string;
    recognizedWord: string;
    errorType: string;
  }>;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function askRafiqAssistant(params: {
  message: string;
  history?: ChatTurn[];
  userContext: RafiqUserContext;
}): Promise<string> {
  const ai = getAiClient();

  const { message, history = [], userContext } = params;

  // Enrich weak verses and recent sessions with verified Quranic text from repository
  const enrichedWeakVerses = (userContext.weakVerses ?? []).slice(0, 15).map((wv) => {
    const surah = getSurahById(wv.surahId);
    const ayah = surah?.ayahs.find((a) => a.numberInSurah === wv.verseNumber);
    return {
      ...wv,
      surahName: surah?.name ?? `Surah ${wv.surahId}`,
      verifiedArabicText: ayah?.uthmani ?? '',
    };
  });

  // Also check if user mentioned a specific Surah in Arabic/English (e.g. الملك / Al-Mulk)
  let mentionedSurahSummary = '';
  const allPossibleSurahs = [67, 1, 18, 36, 55, 56, 78, 112, 113, 114];
  for (const sid of allPossibleSurahs) {
    const s = getSurahById(sid);
    if (!s) continue;
    const shortAr = s.name.replace(/^سُورَةُ\s+/, '').replace(/[\u064B-\u065F\u0670]/g, '');
    if (
      message.includes(shortAr) ||
      message.toLowerCase().includes(s.englishName.toLowerCase())
    ) {
      const sessionsForSurah = (userContext.recentSessions ?? []).filter(
        (rs) => rs.surahId === sid
      );
      const weakForSurah = enrichedWeakVerses.filter((w) => w.surahId === sid);
      mentionedSurahSummary += `\nSurah Context (${s.name} / ${s.englishName}, ${s.numberOfAyahs} ayahs): Sessions=${JSON.stringify(
        sessionsForSurah
      )}, WeakVerses=${JSON.stringify(weakForSurah)}`;
    }
  }

  const systemInstruction = `You are "رفيق القرآن" (Rafiq Al-Quran), an encouraging, scholarly, and accurate Quran memorization mentor.

STRICT GROUNDING RULES:
1. You must ONLY reference the user's ACTUAL recitation data provided below. NEVER invent sessions, scores, verses, or progress that are not in the database context.
2. If the user has 0 sessions or no recorded errors yet, honestly state that they haven't recorded recitation sessions yet and invite them to start a session in "التسميع الذكي".
3. NEVER alter or invent Quranic verses. Quote only verified Quranic text provided in the context or advise opening the verified Mushaf reader.
4. Do NOT claim to evaluate Tajweed rules unless a Tajweed engine is present; focus on memorization accuracy, verse retention, common missing/replaced words, and structured revision plans.
5. Respond in the same language as the user (Arabic if they write in Arabic, English if in English, or clear Arabic with helpful English labels if mixed). Keep responses well-structured, concise, and actionable.
6. If the user asks "اختبرني في الآيات التي أخطأت فيها" (Test me on verses I made mistakes on), create a short interactive fill-in-the-blank or first-word prompt test using ONLY their actual weak verses or recent error verses from the database context (never revealing the full missed word immediately if testing them, or prompting them to recite the verse in Smart Recitation!).

USER ACTUAL DATABASE CONTEXT:
${JSON.stringify(
  {
    learner: userContext.displayName || 'Learner',
    statistics: userContext.statistics ?? null,
    recentSessions: (userContext.recentSessions ?? []).slice(0, 10),
    weakVerses: enrichedWeakVerses,
    recentErrors: (userContext.recentErrors ?? []).slice(0, 20),
  },
  null,
  2
)}
${mentionedSurahSummary}`;

  const conversationHistoryText = history
    .slice(-8)
    .map((t) => `${t.role === 'user' ? 'Learner' : 'Rafiq Al-Quran'}: ${t.content}`)
    .join('\n\n');

  const prompt = conversationHistoryText
    ? `Previous conversation:\n${conversationHistoryText}\n\nLearner: ${message}`
    : message;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: prompt,
    system_instruction: systemInstruction,
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  return (
    interaction.output_text?.trim() ||
    'عذراً، تعذر إتمام الرد حالياً. يرجى المحاولة مرة أخرى.'
  );
}
