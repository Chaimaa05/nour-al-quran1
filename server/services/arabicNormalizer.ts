/**
 * Arabic Quranic text normalization utilities.
 * Normalizes diacritics, Quranic annotation marks, and Uthmani vs Imla'i
 * orthographic variations ONLY for phonetic/word matching, never modifying
 * the displayed verified Uthmani Quranic text.
 */

const TASHKEEL_AND_QURAN_MARKS =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\uFEFF]/g;
const PUNCTUATION = /[.,،؛؟!«»"'\(\)\[\]{}:؛\-–—۝۞]/g;

// Common Uthmani Rasm -> standard Imla'i Arabic spellings produced by ASR
const UTHMANI_LEXICAL_MAP: Record<string, string> = {
  الصلوه: 'الصلاه',
  والصلوه: 'والصلاه',
  الزكوه: 'الزكاه',
  والزكوه: 'والزكاه',
  الحيوه: 'الحياه',
  والحيوه: 'والحياه',
  الربوا: 'الربا',
  مشكوه: 'مشكاه',
  النجوه: 'النجاه',
  غدوه: 'غداه',
  منوه: 'مناه',
  كمشكوه: 'كمشكاه',
  ملك: 'مالك',
  الصرط: 'الصراط',
  صرط: 'صراط',
  الرحمن: 'الرحمان',
  سموت: 'سماوات',
  السموت: 'السماوات',
  والسموت: 'والسماوات',
  ذالك: 'ذلك',
  ذلك: 'ذلك',
  هذا: 'هذا',
  هؤلاء: 'هؤلاء',
  اولئك: 'اولئك',
  اولائك: 'اولئك',
  اولايك: 'اولئك',
  للكن: 'لكن',
  لكن: 'لكن',
  اليله: 'الليله',
  ابرهيم: 'ابراهيم',
  اسمعيل: 'اسماعيل',
  اسحق: 'اسحاق',
  يعقوب: 'يعقوب',
  يوسف: 'يوسف',
  داود: 'داوود',
  سليمن: 'سليمان',
  يحيى: 'يحيي',
  عيسي: 'عيسى',
  موسي: 'موسى',
  يايها: 'ياايها',
  ياأيها: 'ياايها',
  تبرك: 'تبارك',
  سبحن: 'سبحان',
  العلمين: 'العالمين',
  علمين: 'عالمين',
  شي: 'شيء',
  شيا: 'شيئا',
  هئولا: 'هؤلاء',
  انا: 'انا',
  ان: 'ان',
  لاكن: 'لكن',
};

export function normalizeArabicWord(raw: string): string {
  if (!raw) return '';
  let s = raw.trim();
  // Remove diacritics, tatweel, and Quranic symbols
  s = s.replace(TASHKEEL_AND_QURAN_MARKS, '');
  s = s.replace(PUNCTUATION, '');
  // Normalize Alef variants (including Alef Wasla \u0671)
  s = s.replace(/[\u0622\u0623\u0625\u0671]/g, 'ا');
  // Normalize Teh Marbuta & Alef Maksura
  s = s.replace(/ة/g, 'ه');
  s = s.replace(/ى/g, 'ي');
  // Normalize Hamza carriers for ASR robustness
  s = s.replace(/ؤ/g, 'و');
  s = s.replace(/ئ/g, 'ي');
  // Remove standalone hamza at edges if minor ASR artifact
  s = s.replace(/ء/g, '');
  // Keep only Arabic letters
  s = s.replace(/[^\u0621-\u064A]/g, '');

  if (UTHMANI_LEXICAL_MAP[s]) {
    s = UTHMANI_LEXICAL_MAP[s];
  }
  return s;
}

export function tokenizeArabicWords(text: string): string[] {
  return text
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && normalizeArabicWord(w).length > 0);
}

/**
 * Strip optional leading Isti'adhah or Basmalah spoken before Surah > 1 Ayah 1.
 */
export function stripOptionalOpeningPhrases(
  recognizedTokens: string[],
  allowStripBasmalah: boolean
): string[] {
  const norm = recognizedTokens.map(normalizeArabicWord);
  let startIdx = 0;

  // Check for "اعوذ بالله من الشيطان الرجيم" (up to 5 tokens)
  const istiadhah = ['اعوذ', 'بالله', 'من', 'الشيطان', 'الرجيم'];
  if (norm.length >= 4 && norm[0] === 'اعوذ' && norm[1] === 'بالله') {
    let matched = 0;
    for (let i = 0; i < Math.min(5, norm.length); i++) {
      if (istiadhah.includes(norm[i])) matched++;
    }
    if (matched >= 4) {
      startIdx = Math.min(5, norm.length);
    }
  }

  if (allowStripBasmalah && norm.length - startIdx >= 4) {
    const basmalah = ['بسم', 'الله', 'الرحمن', 'الرحيم'];
    const basmalahAlt = ['بسم', 'الله', 'الرحمان', 'الرحيم'];
    const slice = norm.slice(startIdx, startIdx + 4);
    const isBasmalah =
      slice.every((w, i) => w === basmalah[i] || w === basmalahAlt[i]);
    if (isBasmalah) {
      startIdx += 4;
    }
  }

  return recognizedTokens.slice(startIdx);
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

export function wordSimilarity(expectedRaw: string, recognizedRaw: string): number {
  const a = normalizeArabicWord(expectedRaw);
  const b = normalizeArabicWord(recognizedRaw);
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;

  // Handle common Uthmani "ا" omission differences (e.g. تبرك / تبارك, سمع / سماع)
  const aNoAlef = a.replace(/ا/g, '');
  const bNoAlef = b.replace(/ا/g, '');
  if (aNoAlef.length >= 2 && aNoAlef === bNoAlef) {
    return 0.92;
  }

  const maxLen = Math.max(a.length, b.length);
  const dist = levenshteinDistance(a, b);
  return Math.max(0, 1 - dist / maxLen);
}
