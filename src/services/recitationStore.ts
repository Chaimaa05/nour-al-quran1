import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';
import type {
  AlignmentResult,
  RecitationErrorDoc,
  RecitationSegmentDoc,
  RecitationSessionDoc,
  RecitationStatisticsDoc,
  RecognitionProvider,
  VerseMasteryDoc,
} from '../types/quran.ts';
import { computeUpdatedVerseMastery } from '../utils/masteryRules.ts';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export async function ensureUserProfile(
  user: User,
  preferredProvider: RecognitionProvider = 'gemini-asr'
): Promise<void> {
  const uid = user.uid;
  const profileRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      await setDoc(profileRef, {
        uid,
        displayName: (user.displayName || 'قارئ القرآن').slice(0, 120),
        preferredProvider,
        saveAudioConsent: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (user.email) {
      const privSnap = await getDoc(privateRef);
      if (!privSnap.exists()) {
        await setDoc(privateRef, {
          uid,
          email: user.email.slice(0, 254),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function loadUserRecitationDashboard(uid: string): Promise<{
  sessions: RecitationSessionDoc[];
  masteryList: VerseMasteryDoc[];
  statistics: RecitationStatisticsDoc | null;
  recentErrors: RecitationErrorDoc[];
}> {
  const sessionsPath = `users/${uid}/recitationSessions`;
  const masteryPath = `users/${uid}/verseMastery`;
  const statsPath = `users/${uid}/statistics/summary`;

  try {
    const [sessionsSnap, masterySnap, statsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, sessionsPath),
          orderBy('startTimeMs', 'desc'),
          limit(50)
        )
      ),
      getDocs(query(collection(db, masteryPath), limit(500))),
      getDoc(doc(db, statsPath)),
    ]);

    const sessions: RecitationSessionDoc[] = sessionsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RecitationSessionDoc, 'id'>),
    }));

    const masteryList: VerseMasteryDoc[] = masterySnap.docs.map(
      (d) => d.data() as VerseMasteryDoc
    );

    const statistics = statsSnap.exists()
      ? (statsSnap.data() as RecitationStatisticsDoc)
      : null;

    // Fetch errors from the 5 most recent sessions for assistant context & recommendations
    const recentErrors: RecitationErrorDoc[] = [];
    const topSessions = sessions.slice(0, 5);
    await Promise.all(
      topSessions.map(async (sess) => {
        const errPath = `${sessionsPath}/${sess.id}/errors`;
        try {
          const errSnap = await getDocs(query(collection(db, errPath), limit(40)));
          errSnap.docs.forEach((d) => {
            recentErrors.push({
              id: d.id,
              ...(d.data() as Omit<RecitationErrorDoc, 'id'>),
            });
          });
        } catch (e) {
          handleFirestoreError(e, OperationType.LIST, errPath);
        }
      })
    );

    return { sessions, masteryList, statistics, recentErrors };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, sessionsPath);
  }
}

export async function loadSessionDetails(
  uid: string,
  sessionId: string
): Promise<{
  segments: RecitationSegmentDoc[];
  errors: RecitationErrorDoc[];
}> {
  const segPath = `users/${uid}/recitationSessions/${sessionId}/segments`;
  const errPath = `users/${uid}/recitationSessions/${sessionId}/errors`;
  try {
    const [segSnap, errSnap] = await Promise.all([
      getDocs(query(collection(db, segPath), limit(300))),
      getDocs(query(collection(db, errPath), limit(300))),
    ]);
    const segments = segSnap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RecitationSegmentDoc, 'id'>),
      }))
      .sort((a, b) => a.verseNumber - b.verseNumber);

    const errors = errSnap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RecitationErrorDoc, 'id'>),
      }))
      .sort((a, b) => a.verseNumber - b.verseNumber || a.wordIndex - b.wordIndex);

    return { segments, errors };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, segPath);
  }
}

export async function saveCompletedRecitationSession(params: {
  user: User;
  alignment: AlignmentResult;
  startTimeMs: number;
  endTimeMs: number;
  durationSeconds: number;
  recognitionProvider: RecognitionProvider;
  existingMasteryMap: Map<string, VerseMasteryDoc>;
  existingStats: RecitationStatisticsDoc | null;
}): Promise<{
  session: RecitationSessionDoc;
  segments: RecitationSegmentDoc[];
  errors: RecitationErrorDoc[];
  updatedMastery: VerseMasteryDoc[];
  updatedStats: RecitationStatisticsDoc;
}> {
  const {
    user,
    alignment,
    startTimeMs,
    endTimeMs,
    durationSeconds,
    recognitionProvider,
    existingMasteryMap,
    existingStats,
  } = params;

  const uid = user.uid;
  const sessionId = sanitizeId(`sess_${startTimeMs}_${Math.random().toString(36).slice(2, 8)}`);

  await ensureUserProfile(user, recognitionProvider);

  const sessionPayload: Omit<RecitationSessionDoc, 'id'> = {
    userId: uid,
    surahId: alignment.surahId,
    surahName: alignment.surahName.slice(0, 100),
    startingVerse: alignment.startingVerse,
    endingVerse: alignment.endingVerse,
    startTimeMs,
    endTimeMs,
    durationSeconds: Math.max(1, Math.round(durationSeconds)),
    accuracy: Number(alignment.accuracy),
    status: 'completed',
    versesAttempted: alignment.versesAttempted,
    versesCorrect: alignment.versesCorrect,
    versesWithErrors: alignment.versesWithErrors,
    missedWordsCount: alignment.missedWordsCount,
    recognitionProvider: recognitionProvider.slice(0, 64),
    userCorrected: false,
  };

  const sessionRef = doc(db, 'users', uid, 'recitationSessions', sessionId);
  const segmentsOut: RecitationSegmentDoc[] = [];
  const errorsOut: RecitationErrorDoc[] = [];
  const updatedMasteryOut: VerseMasteryDoc[] = [];

  // Build batch writes (Firestore batch cap = 500 ops; chunk if large)
  const batch = writeBatch(db);
  batch.set(sessionRef, {
    ...sessionPayload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 1. Segments & VerseMastery updates
  const nextMasteryMap = new Map(existingMasteryMap);

  for (const v of alignment.verses) {
    const segId = sanitizeId(`seg_${v.surahId}_${v.verseNumber}`);
    const segRef = doc(db, 'users', uid, 'recitationSessions', sessionId, 'segments', segId);
    const segDoc: Omit<RecitationSegmentDoc, 'id'> = {
      sessionId,
      userId: uid,
      surahId: v.surahId,
      verseNumber: v.verseNumber,
      verseId: v.verseId,
      recognizedText: (v.recognizedText || '').slice(0, 4000),
      expectedText: v.uthmaniText.slice(0, 4000),
      confidence: Math.min(1, Math.max(0, Number(v.confidence))),
      evaluationStatus: v.evaluationStatus,
    };
    segmentsOut.push({ id: segId, ...segDoc });
    batch.set(segRef, {
      ...segDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Only update VerseMastery for verses that were actually attempted in this session
    const wasAttempted = v.words.some((w) => w.state !== 'pending');
    if (wasAttempted) {
      const prevMastery = existingMasteryMap.get(v.verseId) ?? null;
      const hadErrors = v.evaluationStatus === 'error' || v.evaluationStatus === 'incomplete';
      const nextMastery = computeUpdatedVerseMastery({
        existing: prevMastery,
        userId: uid,
        surahId: v.surahId,
        verseNumber: v.verseNumber,
        accuracy: v.accuracy,
        hadErrors,
        nowMs: endTimeMs,
      });

      nextMasteryMap.set(v.verseId, nextMastery);
      updatedMasteryOut.push(nextMastery);

      const masteryRef = doc(db, 'users', uid, 'verseMastery', v.verseId);
      if (prevMastery) {
        batch.update(masteryRef, {
          successCount: nextMastery.successCount,
          failCount: nextMastery.failCount,
          consecutiveSuccesses: nextMastery.consecutiveSuccesses,
          lastAccuracy: nextMastery.lastAccuracy,
          lastRevisionDateMs: nextMastery.lastRevisionDateMs,
          masteryStatus: nextMastery.masteryStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(masteryRef, {
          ...nextMastery,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  // 2. Errors
  for (let i = 0; i < alignment.errors.length && i < 150; i++) {
    const err = alignment.errors[i];
    const errId = sanitizeId(`err_${err.surahId}_${err.verseNumber}_${err.wordIndex}_${i}`);
    const errRef = doc(db, 'users', uid, 'recitationSessions', sessionId, 'errors', errId);
    const errDoc: Omit<RecitationErrorDoc, 'id'> = {
      sessionId,
      userId: uid,
      surahId: err.surahId,
      verseNumber: err.verseNumber,
      verseId: err.verseId,
      wordIndex: err.wordIndex,
      expectedWord: (err.expectedWord || '').slice(0, 200),
      recognizedWord: (err.recognizedWord || '').slice(0, 200),
      errorType: err.errorType,
      resolvedByUser: false,
    };
    errorsOut.push({ id: errId, ...errDoc });
    batch.set(errRef, {
      ...errDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3. Recompute RecitationStatistics summary
  const allMastery = Array.from(nextMasteryMap.values());
  const totalSessions = (existingStats?.totalSessions ?? 0) + 1;
  const totalDurationSeconds =
    (existingStats?.totalDurationSeconds ?? 0) + sessionPayload.durationSeconds;
  const totalVersesAttempted =
    (existingStats?.totalVersesAttempted ?? 0) + sessionPayload.versesAttempted;
  const totalVersesCorrect =
    (existingStats?.totalVersesCorrect ?? 0) + sessionPayload.versesCorrect;
  const prevAccTotal =
    (existingStats?.averageAccuracy ?? 0) * (existingStats?.totalSessions ?? 0);
  const averageAccuracy = Number(
    ((prevAccTotal + sessionPayload.accuracy) / totalSessions).toFixed(1)
  );

  const statsPayload: RecitationStatisticsDoc = {
    userId: uid,
    totalSessions,
    totalDurationSeconds,
    totalVersesAttempted,
    totalVersesCorrect,
    averageAccuracy,
    memorizedCount: allMastery.filter((m) => m.masteryStatus === 'memorized').length,
    learningCount: allMastery.filter((m) => m.masteryStatus === 'learning').length,
    practicedCount: allMastery.filter((m) => m.masteryStatus === 'practiced').length,
    needsRevisionCount: allMastery.filter((m) => m.masteryStatus === 'needs_revision').length,
  };

  const statsRef = doc(db, 'users', uid, 'statistics', 'summary');
  if (existingStats) {
    batch.update(statsRef, {
      ...statsPayload,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(statsRef, {
      ...statsPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/recitationSessions/${sessionId}`);
  }

  return {
    session: { id: sessionId, ...sessionPayload },
    segments: segmentsOut,
    errors: errorsOut,
    updatedMastery: updatedMasteryOut,
    updatedStats: statsPayload,
  };
}

/**
 * Allows the user to manually review and override a verse evaluation
 * (e.g., if speech recognition misheard a properly memorized word).
 */
export async function overrideVerseEvaluation(params: {
  uid: string;
  session: RecitationSessionDoc;
  segment: RecitationSegmentDoc;
  errorsForVerse: RecitationErrorDoc[];
  existingMastery: VerseMasteryDoc | null;
}): Promise<void> {
  const { uid, session, segment, errorsForVerse, existingMastery } = params;
  const sessionRef = doc(db, 'users', uid, 'recitationSessions', session.id);
  const segmentRef = doc(
    db,
    'users',
    uid,
    'recitationSessions',
    session.id,
    'segments',
    segment.id
  );

  try {
    await updateDoc(segmentRef, {
      evaluationStatus: 'corrected_by_user',
      updatedAt: serverTimestamp(),
    });

    for (const err of errorsForVerse) {
      const errRef = doc(
        db,
        'users',
        uid,
        'recitationSessions',
        session.id,
        'errors',
        err.id
      );
      await updateDoc(errRef, {
        resolvedByUser: true,
        updatedAt: serverTimestamp(),
      });
    }

    const nextVersesCorrect = Math.min(
      session.versesAttempted,
      session.versesCorrect + (segment.evaluationStatus !== 'correct' ? 1 : 0)
    );
    const nextVersesWithErrors = Math.max(
      0,
      session.versesWithErrors - (segment.evaluationStatus === 'error' || segment.evaluationStatus === 'incomplete' ? 1 : 0)
    );
    const nextAccuracy =
      session.versesAttempted > 0
        ? Math.min(100, Math.round((nextVersesCorrect / session.versesAttempted) * 100))
        : 100;

    await updateDoc(sessionRef, {
      versesCorrect: nextVersesCorrect,
      versesWithErrors: nextVersesWithErrors,
      missedWordsCount: Math.max(0, session.missedWordsCount - errorsForVerse.length),
      accuracy: nextAccuracy,
      userCorrected: true,
      updatedAt: serverTimestamp(),
    });

    const masteryRef = doc(db, 'users', uid, 'verseMastery', segment.verseId);
    const nextMastery = computeUpdatedVerseMastery({
      existing: existingMastery,
      userId: uid,
      surahId: segment.surahId,
      verseNumber: segment.verseNumber,
      accuracy: 100,
      hadErrors: false,
      nowMs: Date.now(),
    });

    if (existingMastery) {
      await updateDoc(masteryRef, {
        successCount: nextMastery.successCount,
        failCount: nextMastery.failCount,
        consecutiveSuccesses: nextMastery.consecutiveSuccesses,
        lastAccuracy: nextMastery.lastAccuracy,
        lastRevisionDateMs: nextMastery.lastRevisionDateMs,
        masteryStatus: nextMastery.masteryStatus,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(masteryRef, {
        ...nextMastery,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/recitationSessions/${session.id}`);
  }
}
