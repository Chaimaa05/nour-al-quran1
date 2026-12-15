export interface SurahMeta {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  revelationType: 'Meccan' | 'Medinan' | string;
  numberOfAyahs: number;
}

export interface QuranVerse {
  number: number;
  numberInSurah: number;
  uthmani: string;
  simple: string;
  juz: number;
  page: number;
}

export interface SurahData extends SurahMeta {
  hasBismillah?: boolean;
  bismillahUthmani?: string;
  ayahs: QuranVerse[];
}

export type WordFeedbackState = 'correct' | 'active' | 'error' | 'pending';

export type ErrorCategory =
  | 'missing'
  | 'replaced'
  | 'repeated'
  | 'order'
  | 'incomplete_stop'
  | 'hesitation';

export type RecognitionProvider =
  | 'gemini-asr'
  | 'huggingface-whisper'
  | 'browser-webspeech';

export type MasteryStatus =
  | 'not_started'
  | 'practiced'
  | 'learning'
  | 'memorized'
  | 'needs_revision';

export type SegmentEvaluationStatus =
  | 'correct'
  | 'needs_review'
  | 'error'
  | 'incomplete'
  | 'corrected_by_user';

export interface WordTokenEvaluation {
  wordIndex: number;
  surahId: number;
  verseNumber: number;
  uthmaniWord: string;
  simpleWord: string;
  normalizedExpected: string;
  recognizedWord?: string;
  state: WordFeedbackState;
  errorType?: ErrorCategory;
  confidence: number;
}

export interface DetectedError {
  id: string;
  surahId: number;
  verseNumber: number;
  verseId: string;
  wordIndex: number;
  expectedWord: string;
  recognizedWord: string;
  errorType: ErrorCategory;
  resolvedByUser: boolean;
}

export interface VerseAlignment {
  surahId: number;
  verseNumber: number;
  verseId: string;
  uthmaniText: string;
  simpleText: string;
  recognizedText: string;
  confidence: number;
  evaluationStatus: SegmentEvaluationStatus;
  words: WordTokenEvaluation[];
  accuracy: number;
}

export interface AlignmentResult {
  surahId: number;
  surahName: string;
  startingVerse: number;
  endingVerse: number;
  currentVerseNumber: number;
  currentWordIndex: number;
  versesAttempted: number;
  versesCorrect: number;
  versesWithErrors: number;
  missedWordsCount: number;
  accuracy: number;
  verses: VerseAlignment[];
  errors: DetectedError[];
  transcriptUsed: string;
  uncertainWordsCount: number;
  disclaimer: string;
}

export interface RecitationSessionDoc {
  id: string;
  userId: string;
  surahId: number;
  surahName: string;
  startingVerse: number;
  endingVerse: number;
  startTimeMs: number;
  endTimeMs: number;
  durationSeconds: number;
  accuracy: number;
  status: 'active' | 'paused' | 'completed' | 'abandoned';
  versesAttempted: number;
  versesCorrect: number;
  versesWithErrors: number;
  missedWordsCount: number;
  recognitionProvider: string;
  userCorrected: boolean;
}

export interface RecitationSegmentDoc {
  id: string;
  sessionId: string;
  userId: string;
  surahId: number;
  verseNumber: number;
  verseId: string;
  recognizedText: string;
  expectedText: string;
  confidence: number;
  evaluationStatus: SegmentEvaluationStatus;
}

export interface RecitationErrorDoc {
  id: string;
  sessionId: string;
  userId: string;
  surahId: number;
  verseNumber: number;
  verseId: string;
  wordIndex: number;
  expectedWord: string;
  recognizedWord: string;
  errorType: ErrorCategory;
  resolvedByUser: boolean;
}

export interface VerseMasteryDoc {
  userId: string;
  surahId: number;
  verseNumber: number;
  verseId: string;
  successCount: number;
  failCount: number;
  consecutiveSuccesses: number;
  lastAccuracy: number;
  lastRevisionDateMs: number;
  masteryStatus: MasteryStatus;
}

export interface RecitationStatisticsDoc {
  userId: string;
  totalSessions: number;
  totalDurationSeconds: number;
  totalVersesAttempted: number;
  totalVersesCorrect: number;
  averageAccuracy: number;
  memorizedCount: number;
  learningCount: number;
  practicedCount: number;
  needsRevisionCount: number;
}

export interface PersonalizedRecommendation {
  id: string;
  type: 'weak_verse' | 'declining_surah' | 'daily_revision' | 'new_target';
  surahId: number;
  surahName: string;
  startingVerse: number;
  endingVerse: number;
  title: string;
  reason: string;
  priority: 'high' | 'medium' | 'low';
}
