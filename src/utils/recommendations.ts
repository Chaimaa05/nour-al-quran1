import type {
  PersonalizedRecommendation,
  RecitationSessionDoc,
  SurahMeta,
  VerseMasteryDoc,
} from '../types/quran.ts';

/**
 * Generates personalized revision & memorization recommendations from real
 * database records, prioritizing weak verses and declining Surahs.
 */
export function buildPersonalizedRecommendations(params: {
  surahs: SurahMeta[];
  sessions: RecitationSessionDoc[];
  masteryList: VerseMasteryDoc[];
}): PersonalizedRecommendation[] {
  const { surahs, sessions, masteryList } = params;
  const surahMap = new Map(surahs.map((s) => [s.number, s]));
  const recs: PersonalizedRecommendation[] = [];

  // 1. Weak verses & verses marked needs_revision (highest priority)
  const weakVerses = masteryList
    .filter((m) => m.masteryStatus === 'needs_revision' || m.failCount > m.successCount)
    .sort((a, b) => b.failCount - a.failCount || a.lastAccuracy - b.lastAccuracy);

  if (weakVerses.length > 0) {
    // Group weak verses by Surah to create actionable practice ranges
    const bySurah = new Map<number, VerseMasteryDoc[]>();
    for (const wv of weakVerses) {
      const list = bySurah.get(wv.surahId) ?? [];
      list.push(wv);
      bySurah.set(wv.surahId, list);
    }

    for (const [surahId, items] of Array.from(bySurah.entries()).slice(0, 3)) {
      const surah = surahMap.get(surahId);
      const minV = Math.min(...items.map((i) => i.verseNumber));
      const maxV = Math.max(...items.map((i) => i.verseNumber));
      const verseListStr = items
        .slice(0, 4)
        .map((i) => i.verseNumber)
        .join('، ');
      recs.push({
        id: `weak_${surahId}_${minV}_${maxV}`,
        type: 'weak_verse',
        surahId,
        surahName: surah?.name ?? `سورة ${surahId}`,
        startingVerse: Math.max(1, minV),
        endingVerse: Math.min(surah?.numberOfAyahs ?? maxV, Math.max(maxV, minV + 2)),
        title: `مراجعة الآيات المتعثرة في ${surah?.name ?? surahId}`,
        reason: `رُصدت أخطاء متكررة في الآيات (${verseListStr}) بمتوسط دقة ${Math.round(
          items.reduce((a, b) => a + b.lastAccuracy, 0) / items.length
        )}%.`,
        priority: 'high',
      });
    }
  }

  // 2. Surahs with declining performance across recent sessions
  const sessionsBySurah = new Map<number, RecitationSessionDoc[]>();
  for (const s of sessions) {
    const arr = sessionsBySurah.get(s.surahId) ?? [];
    arr.push(s);
    sessionsBySurah.set(s.surahId, arr);
  }

  for (const [surahId, list] of sessionsBySurah.entries()) {
    if (list.length >= 2) {
      const sorted = [...list].sort((a, b) => a.startTimeMs - b.startTimeMs);
      const latest = sorted[sorted.length - 1];
      const prev = sorted[sorted.length - 2];
      if (latest.accuracy < prev.accuracy - 5 || latest.accuracy < 80) {
        const surah = surahMap.get(surahId);
        recs.push({
          id: `declining_${surahId}`,
          type: 'declining_surah',
          surahId,
          surahName: surah?.name ?? latest.surahName,
          startingVerse: latest.startingVerse,
          endingVerse: latest.endingVerse,
          title: `تراجع أداء التسميع في ${surah?.name ?? latest.surahName}`,
          reason: `انخفضت الدقة من ${Math.round(prev.accuracy)}% إلى ${Math.round(
            latest.accuracy
          )}% في الجلسة الأخيرة. يُنصح بإعادة تثبيت هذا المقطع.`,
          priority: 'high',
        });
      }
    }
  }

  // 3. Daily revision task: verses in 'learning' or 'practiced' state ready for second/third confirmation
  const reinforcement = masteryList
    .filter((m) => m.masteryStatus === 'learning' || m.masteryStatus === 'practiced')
    .sort((a, b) => a.lastRevisionDateMs - b.lastRevisionDateMs);

  if (reinforcement.length > 0) {
    const first = reinforcement[0];
    const surah = surahMap.get(first.surahId);
    const sameSurah = reinforcement.filter((r) => r.surahId === first.surahId);
    const minV = Math.min(...sameSurah.map((i) => i.verseNumber));
    const maxV = Math.min(
      surah?.numberOfAyahs ?? minV + 5,
      Math.max(...sameSurah.map((i) => i.verseNumber))
    );
    recs.push({
      id: `daily_${first.surahId}_${minV}`,
      type: 'daily_revision',
      surahId: first.surahId,
      surahName: surah?.name ?? `سورة ${first.surahId}`,
      startingVerse: minV,
      endingVerse: Math.max(minV, Math.min(maxV, minV + 7)),
      title: `ورد التثبيت اليومي: ${surah?.name ?? first.surahId}`,
      reason: `آيات في مرحلة التثبيت تحتاج تسميعاً متكرراً عبر جلسات متباعدة للانتقال إلى مرحلة الإتقان.`,
      priority: 'medium',
    });
  }

  // 4. Suitable new memorization target if user has few/no weak items
  if (recs.length < 3) {
    const practicedSurahs = new Set(sessions.map((s) => s.surahId));
    const suggestedTargets = [67, 78, 112, 113, 114, 1, 87, 93];
    const nextSurahId =
      suggestedTargets.find((id) => !practicedSurahs.has(id)) ?? 67;
    const surah = surahMap.get(nextSurahId);
    if (surah) {
      recs.push({
        id: `target_${surah.number}`,
        type: 'new_target',
        surahId: surah.number,
        surahName: surah.name,
        startingVerse: 1,
        endingVerse: Math.min(10, surah.numberOfAyahs),
        title: `هدف حفظ مقترح: ${surah.name}`,
        reason:
          sessions.length === 0
            ? `ابدأ رحلتك بتسميع الآيات الأولى من ${surah.name} لبناء سجل حفظك.`
            : `مقطع جديد متوازن (١–${Math.min(10, surah.numberOfAyahs)}) لتوسيع رصيدك من السور.`,
        priority: 'low',
      });
    }
  }

  return recs.slice(0, 5);
}
