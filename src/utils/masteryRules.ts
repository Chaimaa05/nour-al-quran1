import type { MasteryStatus, VerseMasteryDoc } from '../types/quran.ts';

export interface MasteryConfig {
  passingAccuracyThreshold: number; // default 85%
  learningStreakRequired: number;   // default 2
  memorizedStreakRequired: number;  // default 3
}

export const DEFAULT_MASTERY_CONFIG: MasteryConfig = {
  passingAccuracyThreshold: 85,
  learningStreakRequired: 2,
  memorizedStreakRequired: 3,
};

/**
 * Computes next verse mastery state based on longitudinal recitation attempts.
 * Never marks a verse permanently memorized after a single attempt.
 */
export function computeUpdatedVerseMastery(params: {
  existing: VerseMasteryDoc | null;
  userId: string;
  surahId: number;
  verseNumber: number;
  accuracy: number;
  hadErrors: boolean;
  nowMs: number;
  config?: MasteryConfig;
}): VerseMasteryDoc {
  const {
    existing,
    userId,
    surahId,
    verseNumber,
    accuracy,
    hadErrors,
    nowMs,
    config = DEFAULT_MASTERY_CONFIG,
  } = params;

  const verseId = `${surahId}_${verseNumber}`;
  const isSuccess = !hadErrors && accuracy >= config.passingAccuracyThreshold;

  const prevSuccess = existing?.successCount ?? 0;
  const prevFail = existing?.failCount ?? 0;
  const prevStreak = existing?.consecutiveSuccesses ?? 0;
  const prevStatus: MasteryStatus = existing?.masteryStatus ?? 'not_started';
  const prevDate = existing?.lastRevisionDateMs ?? 0;

  // Check if this is a distinct session (> 10 minutes apart or first attempt)
  const isDistinctPracticeInterval = prevDate === 0 || nowMs - prevDate > 10 * 60 * 1000;

  const successCount = isSuccess ? prevSuccess + 1 : prevSuccess;
  const failCount = isSuccess ? prevFail : prevFail + 1;
  const consecutiveSuccesses = isSuccess
    ? isDistinctPracticeInterval || prevStreak === 0
      ? prevStreak + 1
      : prevStreak
    : 0;

  let masteryStatus: MasteryStatus = prevStatus;

  if (isSuccess) {
    if (consecutiveSuccesses >= config.memorizedStreakRequired && successCount >= 3) {
      masteryStatus = 'memorized';
    } else if (consecutiveSuccesses >= config.learningStreakRequired || successCount >= 2) {
      masteryStatus = 'learning';
    } else {
      masteryStatus = 'practiced';
    }
  } else {
    // Failed or had errors
    if (prevStatus === 'memorized' || prevStatus === 'learning') {
      masteryStatus = 'needs_revision';
    } else if (prevStatus === 'not_started') {
      masteryStatus = 'practiced';
    } else {
      masteryStatus = 'needs_revision';
    }
  }

  return {
    userId,
    surahId,
    verseNumber,
    verseId,
    successCount,
    failCount,
    consecutiveSuccesses,
    lastAccuracy: Math.round(accuracy),
    lastRevisionDateMs: nowMs,
    masteryStatus,
  };
}

export function getMasteryLabel(status: MasteryStatus): {
  ar: string;
  en: string;
} {
  switch (status) {
    case 'memorized':
      return { ar: 'متقن / محفوظ', en: 'Memorized' };
    case 'learning':
      return { ar: 'قيد التثبيت', en: 'Learning' };
    case 'practiced':
      return { ar: 'تم التدرب عليه', en: 'Practiced' };
    case 'needs_revision':
      return { ar: 'يحتاج مراجعة', en: 'Needs Revision' };
    default:
      return { ar: 'لم يُبدأ بعد', en: 'Not Started' };
  }
}
