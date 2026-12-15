import {
  normalizeArabicWord,
  stripOptionalOpeningPhrases,
  tokenizeArabicWords,
  wordSimilarity,
} from './arabicNormalizer.ts';
import type {
  AlignmentResult,
  DetectedError,
  ErrorCategory,
  QuranVerse,
  SurahData,
  VerseAlignment,
  WordFeedbackState,
  WordTokenEvaluation,
} from '../../src/types/quran.ts';

interface ExpectedFlatWord {
  globalIdx: number;
  verseIdx: number;
  wordIndexInVerse: number;
  verseNumber: number;
  uthmaniWord: string;
  simpleWord: string;
  normalized: string;
}

export interface AlignmentInput {
  surah: SurahData;
  verses: QuranVerse[];
  recognizedTranscript: string;
  wordConfidences?: number[];
  isFinalSessionEvaluation?: boolean;
}

const RECOGNITION_DISCLAIMER =
  'Automated recitation alignment checks word-level memorization against verified Quranic text. It does not evaluate Tajweed rules, and low-confidence audio segments are marked for review rather than counted as mistakes.';

function mergeStandaloneWaqfTokens(uthmaniRaw: string): string[] {
  const rawTokens = uthmaniRaw.split(/\s+/).filter(Boolean);
  const merged: string[] = [];
  for (const tok of rawTokens) {
    if (normalizeArabicWord(tok).length === 0 && merged.length > 0) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${tok}`;
    } else if (normalizeArabicWord(tok).length > 0) {
      merged.push(tok);
    }
  }
  return merged;
}

export function alignRecitationToVerses(input: AlignmentInput): AlignmentResult {
  const {
    surah,
    verses,
    recognizedTranscript,
    wordConfidences,
    isFinalSessionEvaluation = false,
  } = input;

  const startingVerse = verses[0]?.numberInSurah ?? 1;
  const endingVerse = verses[verses.length - 1]?.numberInSurah ?? startingVerse;

  // Build flat word table preserving exact verified Uthmani words for UI rendering
  const expectedWords: ExpectedFlatWord[] = [];
  const verseWordCounts: number[] = [];

  verses.forEach((v, vIdx) => {
    const uthmaniTokens = mergeStandaloneWaqfTokens(v.uthmani);
    const simpleTokens = v.simple
      .split(/\s+/)
      .filter((tok) => normalizeArabicWord(tok).length > 0);
    verseWordCounts.push(uthmaniTokens.length);

    uthmaniTokens.forEach((uWord, wIdx) => {
      const sWord = simpleTokens[wIdx] ?? uWord;
      expectedWords.push({
        globalIdx: expectedWords.length,
        verseIdx: vIdx,
        wordIndexInVerse: wIdx,
        verseNumber: v.numberInSurah,
        uthmaniWord: uWord,
        simpleWord: sWord,
        normalized: normalizeArabicWord(sWord) || normalizeArabicWord(uWord),
      });
    });
  });

  const rawRecTokens = tokenizeArabicWords(recognizedTranscript);
  const allowStripBasmalah = surah.number !== 1 && surah.number !== 9 && startingVerse === 1;
  const recTokens = stripOptionalOpeningPhrases(rawRecTokens, allowStripBasmalah);

  // If nothing has been spoken yet, return all pending (GRAY)
  if (recTokens.length === 0) {
    const emptyVerses: VerseAlignment[] = verses.map((v, vIdx) => {
      const uthmaniTokens = mergeStandaloneWaqfTokens(v.uthmani);
      const simpleTokens = v.simple.split(/\s+/).filter(Boolean);
      return {
        surahId: surah.number,
        verseNumber: v.numberInSurah,
        verseId: `${surah.number}_${v.numberInSurah}`,
        uthmaniText: v.uthmani,
        simpleText: v.simple,
        recognizedText: '',
        confidence: 1,
        evaluationStatus: 'incomplete',
        accuracy: 0,
        words: uthmaniTokens.map((uWord, wIdx) => ({
          wordIndex: wIdx,
          surahId: surah.number,
          verseNumber: v.numberInSurah,
          uthmaniWord: uWord,
          simpleWord: simpleTokens[wIdx] ?? uWord,
          normalizedExpected: normalizeArabicWord(simpleTokens[wIdx] ?? uWord),
          state: vIdx === 0 && wIdx === 0 ? 'active' : 'pending',
          confidence: 1,
        })),
      };
    });

    return {
      surahId: surah.number,
      surahName: surah.name,
      startingVerse,
      endingVerse,
      currentVerseNumber: startingVerse,
      currentWordIndex: 0,
      versesAttempted: 0,
      versesCorrect: 0,
      versesWithErrors: 0,
      missedWordsCount: 0,
      accuracy: 0,
      verses: emptyVerses,
      errors: [],
      transcriptUsed: recognizedTranscript,
      uncertainWordsCount: 0,
      disclaimer: RECOGNITION_DISCLAIMER,
    };
  }

  // Semi-global Needleman-Wunsch alignment:
  // Aligns all recognized tokens R[0..M-1] to a prefix (or span) of expectedWords E[0..N-1]
  // Without penalizing trailing unrecited words in E after the reciter's current frontier!
  const N = expectedWords.length;
  const M = recTokens.length;

  const MATCH_SCORE = 4;
  const SOFT_MATCH_SCORE = 2.5;
  const MISMATCH_PENALTY = -2.2;
  const SKIP_EXPECTED_PENALTY = -2.5; // Missing word in recitation
  const EXTRA_REC_PENALTY = -1.6; // Repeated / extra word in recitation

  // DP tables
  const dp: number[][] = Array.from({ length: M + 1 }, () => new Array(N + 1).fill(0));
  const trace: number[][] = Array.from({ length: M + 1 }, () => new Array(N + 1).fill(0));
  // trace codes: 1 = diag (match/replace), 2 = up (extra spoken word), 3 = left (skipped expected word)

  for (let i = 1; i <= M; i++) {
    dp[i][0] = dp[i - 1][0] + EXTRA_REC_PENALTY;
    trace[i][0] = 2;
  }
  for (let j = 1; j <= N; j++) {
    // Allow starting at a later verse with mild penalty if user jumped order, or missing words from start
    dp[0][j] = dp[0][j - 1] + SKIP_EXPECTED_PENALTY * 0.7;
    trace[0][j] = 3;
  }

  for (let i = 1; i <= M; i++) {
    const recWord = recTokens[i - 1];
    for (let j = 1; j <= N; j++) {
      const expWord = expectedWords[j - 1].simpleWord;
      const sim = wordSimilarity(expWord, recWord);

      let diagScore = MISMATCH_PENALTY;
      if (sim >= 0.85) diagScore = MATCH_SCORE;
      else if (sim >= 0.68) diagScore = SOFT_MATCH_SCORE;

      const sDiag = dp[i - 1][j - 1] + diagScore;
      const sUp = dp[i - 1][j] + EXTRA_REC_PENALTY;
      const sLeft = dp[i][j - 1] + SKIP_EXPECTED_PENALTY;

      if (sDiag >= sUp && sDiag >= sLeft) {
        dp[i][j] = sDiag;
        trace[i][j] = 1;
      } else if (sUp >= sLeft) {
        dp[i][j] = sUp;
        trace[i][j] = 2;
      } else {
        dp[i][j] = sLeft;
        trace[i][j] = 3;
      }
    }
  }

  // Find best ending column jEnd in row M (semi-global: unrecited suffix after jEnd is not penalized!)
  let jEnd = 0;
  let bestScore = -Infinity;
  for (let j = 0; j <= N; j++) {
    if (dp[M][j] > bestScore) {
      bestScore = dp[M][j];
      jEnd = j;
    }
  }

  // Backtrack from (M, jEnd) to (0, 0)
  type Op =
    | { kind: 'match'; rIdx: number; eIdx: number; sim: number }
    | { kind: 'extra'; rIdx: number; nearEIdx: number }
    | { kind: 'skip'; eIdx: number };

  const ops: Op[] = [];
  let ci = M;
  let cj = jEnd;

  while (ci > 0 || cj > 0) {
    const t = trace[ci][cj];
    if (ci > 0 && cj > 0 && t === 1) {
      const sim = wordSimilarity(expectedWords[cj - 1].simpleWord, recTokens[ci - 1]);
      ops.push({ kind: 'match', rIdx: ci - 1, eIdx: cj - 1, sim });
      ci--;
      cj--;
    } else if (ci > 0 && (cj === 0 || t === 2)) {
      ops.push({ kind: 'extra', rIdx: ci - 1, nearEIdx: Math.max(0, cj - 1) });
      ci--;
    } else {
      ops.push({ kind: 'skip', eIdx: cj - 1 });
      cj--;
    }
  }
  ops.reverse();

  // Build per-expected-word evaluation
  const wordEvals: WordTokenEvaluation[] = expectedWords.map((ew) => ({
    wordIndex: ew.wordIndexInVerse,
    surahId: surah.number,
    verseNumber: ew.verseNumber,
    uthmaniWord: ew.uthmaniWord,
    simpleWord: ew.simpleWord,
    normalizedExpected: ew.normalized,
    state: 'pending',
    confidence: 1,
  }));

  const verseRecognizedTokens: string[][] = verses.map(() => []);
  const errors: DetectedError[] = [];
  let uncertainWordsCount = 0;

  // Detect repeated words or out-of-order jumps
  const skippedIndices = new Set<number>();

  for (const op of ops) {
    if (op.kind === 'match') {
      const ew = expectedWords[op.eIdx];
      const recWord = recTokens[op.rIdx];
      const conf = wordConfidences?.[op.rIdx] ?? (op.sim >= 0.85 ? 0.95 : op.sim >= 0.68 ? 0.72 : 0.82);

      verseRecognizedTokens[ew.verseIdx].push(recWord);
      wordEvals[op.eIdx].recognizedWord = recWord;
      wordEvals[op.eIdx].confidence = Number(conf.toFixed(2));

      if (op.sim >= 0.78) {
        wordEvals[op.eIdx].state = 'correct';
      } else if (op.sim >= 0.58 || conf < 0.62) {
        // Uncertain / partial pronunciation match -> YELLOW (needs confirmation, NOT automatic error)
        wordEvals[op.eIdx].state = 'active';
        uncertainWordsCount++;
      } else {
        wordEvals[op.eIdx].state = 'error';
        wordEvals[op.eIdx].errorType = 'replaced';
        errors.push({
          id: `${surah.number}_${ew.verseNumber}_${ew.wordIndexInVerse}_replaced`,
          surahId: surah.number,
          verseNumber: ew.verseNumber,
          verseId: `${surah.number}_${ew.verseNumber}`,
          wordIndex: ew.wordIndexInVerse,
          expectedWord: ew.uthmaniWord,
          recognizedWord: recWord,
          errorType: 'replaced',
          resolvedByUser: false,
        });
      }
    } else if (op.kind === 'skip') {
      skippedIndices.add(op.eIdx);
    } else if (op.kind === 'extra') {
      // Check if extra spoken word is a repetition of the previous expected word or an order jump
      const nearEw = expectedWords[op.nearEIdx];
      const recWord = recTokens[op.rIdx];
      if (nearEw) {
        verseRecognizedTokens[nearEw.verseIdx].push(recWord);
        const prevSim = wordSimilarity(nearEw.simpleWord, recWord);
        if (prevSim >= 0.75) {
          // Repeated word — record as repeated error without breaking flow
          errors.push({
            id: `${surah.number}_${nearEw.verseNumber}_${nearEw.wordIndexInVerse}_rep_${op.rIdx}`,
            surahId: surah.number,
            verseNumber: nearEw.verseNumber,
            verseId: `${surah.number}_${nearEw.verseNumber}`,
            wordIndex: nearEw.wordIndexInVerse,
            expectedWord: nearEw.uthmaniWord,
            recognizedWord: recWord,
            errorType: 'repeated',
            resolvedByUser: false,
          });
        }
      }
    }
  }

  // Evaluate skipped expected words (before jEnd)
  // If an entire verse was skipped before a later matched verse -> 'order' error
  const matchedVerseIndices = new Set<number>();
  for (const op of ops) {
    if (op.kind === 'match' && op.sim >= 0.68) {
      matchedVerseIndices.add(expectedWords[op.eIdx].verseIdx);
    }
  }

  for (const eIdx of skippedIndices) {
    const ew = expectedWords[eIdx];
    const verseHadAnyMatch = matchedVerseIndices.has(ew.verseIdx);
    const laterVerseMatched = Array.from(matchedVerseIndices).some((vi) => vi > ew.verseIdx);

    const errType: ErrorCategory =
      !verseHadAnyMatch && laterVerseMatched ? 'order' : 'missing';

    wordEvals[eIdx].state = 'error';
    wordEvals[eIdx].errorType = errType;
    wordEvals[eIdx].recognizedWord = '';
    wordEvals[eIdx].confidence = 0.9;

    errors.push({
      id: `${surah.number}_${ew.verseNumber}_${ew.wordIndexInVerse}_${errType}`,
      surahId: surah.number,
      verseNumber: ew.verseNumber,
      verseId: `${surah.number}_${ew.verseNumber}`,
      wordIndex: ew.wordIndexInVerse,
      expectedWord: ew.uthmaniWord,
      recognizedWord: '',
      errorType: errType,
      resolvedByUser: false,
    });
  }

  // Determine current frontier (active YELLOW word) during live recitation
  let currentVerseNumber = startingVerse;
  let currentWordIndex = 0;

  if (!isFinalSessionEvaluation && jEnd < N) {
    // Highlight the next expected word at jEnd as YELLOW ("currently being recited")
    wordEvals[jEnd].state = 'active';
    currentVerseNumber = expectedWords[jEnd].verseNumber;
    currentWordIndex = expectedWords[jEnd].wordIndexInVerse;
  } else if (jEnd > 0) {
    const lastReached = expectedWords[Math.min(jEnd - 1, N - 1)];
    currentVerseNumber = lastReached.verseNumber;
    currentWordIndex = lastReached.wordIndexInVerse;
  }

  // If final session evaluation, check if user stopped mid-verse (incomplete_stop) or stopped early (hesitation)
  if (isFinalSessionEvaluation) {
    verses.forEach((v, vIdx) => {
      const vWords = wordEvals.filter((w) => w.verseNumber === v.numberInSurah);
      const anyAttempted = vWords.some((w) => w.state === 'correct' || w.state === 'error' || w.state === 'active');
      const trailingPending = vWords.filter((w) => w.state === 'pending');

      if (anyAttempted && trailingPending.length > 0) {
        // User started this verse and stopped before completing it
        const firstPending = trailingPending[0];
        firstPending.state = 'error';
        firstPending.errorType = 'incomplete_stop';
        errors.push({
          id: `${surah.number}_${v.numberInSurah}_${firstPending.wordIndex}_incomplete_stop`,
          surahId: surah.number,
          verseNumber: v.numberInSurah,
          verseId: `${surah.number}_${v.numberInSurah}`,
          wordIndex: firstPending.wordIndex,
          expectedWord: firstPending.uthmaniWord,
          recognizedWord: '',
          errorType: 'incomplete_stop',
          resolvedByUser: false,
        });
        // Mark remaining trailing words in that incomplete verse as missing
        trailingPending.slice(1).forEach((pw) => {
          pw.state = 'error';
          pw.errorType = 'missing';
        });
      } else if (!anyAttempted && vIdx > 0 && matchedVerseIndices.has(vIdx - 1)) {
        // User stopped before reaching this verse in range
      }
    });
  }

  // Build per-verse summary
  const verseAlignments: VerseAlignment[] = [];
  let versesAttempted = 0;
  let versesCorrect = 0;
  let versesWithErrors = 0;
  let totalAttemptedWords = 0;
  let totalCorrectWords = 0;

  verses.forEach((v, vIdx) => {
    const vWords = wordEvals.filter((w) => w.verseNumber === v.numberInSurah);
    const verseErrors = errors.filter((e) => e.verseNumber === v.numberInSurah);
    const attemptedWords = vWords.filter((w) => w.state !== 'pending');
    const correctWords = vWords.filter((w) => w.state === 'correct');
    const uncertainWords = vWords.filter((w) => w.state === 'active');
    const errorWords = vWords.filter((w) => w.state === 'error');

    const isAttempted = attemptedWords.length > 0 || verseRecognizedTokens[vIdx].length > 0;
    const isComplete = vWords.every((w) => w.state !== 'pending');

    let evaluationStatus: VerseAlignment['evaluationStatus'] = 'incomplete';
    if (!isAttempted) {
      evaluationStatus = 'incomplete';
    } else if (errorWords.length > 0 || verseErrors.length > 0) {
      evaluationStatus = 'error';
    } else if (!isComplete) {
      evaluationStatus = 'incomplete';
    } else if (uncertainWords.length > 0) {
      evaluationStatus = 'needs_review';
    } else {
      evaluationStatus = 'correct';
    }

    const denom = isFinalSessionEvaluation && isAttempted ? vWords.length : Math.max(1, attemptedWords.length);
    // Give 0.75 credit to uncertain words so recognition uncertainty doesn't unfairly crush accuracy
    const score = correctWords.length + uncertainWords.length * 0.75;
    const verseAccuracy = isAttempted ? Math.min(100, Math.round((score / denom) * 100)) : 0;

    if (isAttempted) {
      versesAttempted++;
      totalAttemptedWords += denom;
      totalCorrectWords += score;
      if (evaluationStatus === 'correct') versesCorrect++;
      else if (evaluationStatus === 'error' || evaluationStatus === 'incomplete') versesWithErrors++;
    }

    const avgConf =
      vWords.reduce((acc, w) => acc + w.confidence, 0) / Math.max(1, vWords.length);

    verseAlignments.push({
      surahId: surah.number,
      verseNumber: v.numberInSurah,
      verseId: `${surah.number}_${v.numberInSurah}`,
      uthmaniText: v.uthmani,
      simpleText: v.simple,
      recognizedText: verseRecognizedTokens[vIdx].join(' '),
      confidence: Number(avgConf.toFixed(2)),
      evaluationStatus,
      words: vWords,
      accuracy: verseAccuracy,
    });
  });

  const missedWordsCount = errors.filter(
    (e) => e.errorType === 'missing' || e.errorType === 'incomplete_stop'
  ).length;

  const overallAccuracy =
    totalAttemptedWords > 0
      ? Math.min(100, Math.round((totalCorrectWords / totalAttemptedWords) * 100))
      : 0;

  return {
    surahId: surah.number,
    surahName: surah.name,
    startingVerse,
    endingVerse,
    currentVerseNumber,
    currentWordIndex,
    versesAttempted,
    versesCorrect,
    versesWithErrors,
    missedWordsCount,
    accuracy: overallAccuracy,
    verses: verseAlignments,
    errors,
    transcriptUsed: recTokens.join(' '),
    uncertainWordsCount,
    disclaimer: RECOGNITION_DISCLAIMER,
  };
}
