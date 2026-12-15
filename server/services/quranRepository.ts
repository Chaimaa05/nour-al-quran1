import fs from 'fs';
import path from 'path';
import type { SurahData, SurahMeta, QuranVerse } from '../../src/types/quran.ts';

let cachedSurahs: SurahData[] | null = null;

function loadVerifiedQuran(): SurahData[] {
  if (cachedSurahs) return cachedSurahs;
  const filePath = path.resolve(process.cwd(), 'server', 'data', 'quran_verified.json');
  const raw = fs.readFileSync(filePath, 'utf8');
  cachedSurahs = JSON.parse(raw) as SurahData[];
  return cachedSurahs;
}

export function getSurahList(): SurahMeta[] {
  return loadVerifiedQuran().map(({ ayahs: _ayahs, hasBismillah: _hb, bismillahUthmani: _bu, ...meta }) => meta);
}

export function getSurahById(surahId: number): SurahData | null {
  if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) {
    return null;
  }
  const surahs = loadVerifiedQuran();
  return surahs.find((s) => s.number === surahId) ?? null;
}

export function getVerseRange(
  surahId: number,
  startingVerse: number,
  endingVerse: number
): { surah: SurahData; verses: QuranVerse[] } | null {
  const surah = getSurahById(surahId);
  if (!surah) return null;
  const start = Math.max(1, Math.min(startingVerse, surah.numberOfAyahs));
  const end = Math.max(start, Math.min(endingVerse, surah.numberOfAyahs));
  const verses = surah.ayahs.filter(
    (v) => v.numberInSurah >= start && v.numberInSurah <= end
  );
  return { surah, verses };
}
