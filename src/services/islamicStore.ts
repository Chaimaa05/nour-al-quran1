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
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';
import type {
  PrayerSettingsDoc,
  RamadanProgressDoc,
  TasbihSessionDoc,
  UserAdhkarProgressDoc,
} from '../types/islamic.ts';
import { PRESET_CITIES } from '../utils/prayerTimes.ts';

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultPrayerSettings(uid = 'guest'): PrayerSettingsDoc {
  return {
    userId: uid,
    location: PRESET_CITIES[0], // Makkah default until GPS or city picked
    calculationMethod: 'UmmAlQura',
    asrMadhab: 'Shafi',
    hijriOffsetDays: 0,
    notifications: {
      enabled: false,
      playAdhanAudio: false,
      reminderMinutesBefore: 10,
      prayers: {
        fajr: true,
        dhuhr: true,
        asr: true,
        maghrib: true,
        isha: true,
      },
    },
    updatedAtMs: Date.now(),
  };
}

export function getDefaultRamadanProgress(
  hijriYear: number,
  uid = 'guest'
): RamadanProgressDoc {
  return {
    userId: uid,
    hijriYear,
    completedJuz: [],
    dailyReadingTargetPages: 20,
    goals: [
      { id: 'g1', title: 'إتمام ختمة القرآن الكريم (جزء يومياً)', completed: false },
      { id: 'g2', title: 'المحافظة على صلاة التراويح والوتر', completed: false },
      { id: 'g3', title: 'أذكار الصباح والمساء يومياً', completed: false },
      { id: 'g4', title: 'إفطار صائم أو صدقة يومية ولو يسيرة', completed: false },
    ],
    charityTotalAmount: 0,
    charityCurrency: 'ر.س',
    charityCount: 0,
    days: {},
    updatedAtMs: Date.now(),
  };
}

// --- Prayer Settings ---
export async function loadPrayerSettings(uid: string | null): Promise<PrayerSettingsDoc> {
  if (!uid) {
    try {
      const raw = localStorage.getItem('nour_prayer_settings');
      if (raw) return JSON.parse(raw) as PrayerSettingsDoc;
    } catch {
      // ignore
    }
    return getDefaultPrayerSettings('guest');
  }

  const path = `users/${uid}/settings/prayer`;
  try {
    const snap = await getDoc(doc(db, path));
    if (snap.exists()) {
      return snap.data() as PrayerSettingsDoc;
    }
    return getDefaultPrayerSettings(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function savePrayerSettings(
  uid: string | null,
  settings: PrayerSettingsDoc
): Promise<void> {
  const updated: PrayerSettingsDoc = {
    ...settings,
    userId: uid || 'guest',
    updatedAtMs: Date.now(),
  };
  try {
    localStorage.setItem('nour_prayer_settings', JSON.stringify(updated));
  } catch {
    // ignore
  }
  if (!uid) return;

  const path = `users/${uid}/settings/prayer`;
  const ref = doc(db, path);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        location: updated.location,
        calculationMethod: updated.calculationMethod,
        asrMadhab: updated.asrMadhab,
        hijriOffsetDays: updated.hijriOffsetDays,
        notifications: updated.notifications,
        updatedAtMs: updated.updatedAtMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...updated,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Adhkar Daily Progress ---
export async function loadAdhkarProgress(
  uid: string | null,
  dateKey = getTodayDateKey()
): Promise<UserAdhkarProgressDoc> {
  if (!uid) {
    try {
      const raw = localStorage.getItem(`nour_adhkar_${dateKey}`);
      if (raw) return JSON.parse(raw) as UserAdhkarProgressDoc;
    } catch {
      // ignore
    }
    return {
      userId: 'guest',
      dateKey,
      counts: {},
      completedIds: [],
      updatedAtMs: Date.now(),
    };
  }

  const path = `users/${uid}/adhkarProgress/${dateKey}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (snap.exists()) {
      return snap.data() as UserAdhkarProgressDoc;
    }
    return {
      userId: uid,
      dateKey,
      counts: {},
      completedIds: [],
      updatedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAdhkarProgress(
  uid: string | null,
  progress: UserAdhkarProgressDoc
): Promise<void> {
  const updated: UserAdhkarProgressDoc = {
    ...progress,
    userId: uid || 'guest',
    completedIds: progress.completedIds.slice(0, 100),
    updatedAtMs: Date.now(),
  };
  try {
    localStorage.setItem(`nour_adhkar_${updated.dateKey}`, JSON.stringify(updated));
  } catch {
    // ignore
  }
  if (!uid) return;

  const path = `users/${uid}/adhkarProgress/${updated.dateKey}`;
  const ref = doc(db, path);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        counts: updated.counts,
        completedIds: updated.completedIds,
        updatedAtMs: updated.updatedAtMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...updated,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Tasbih Sessions ---
export async function loadTasbihHistory(uid: string | null): Promise<TasbihSessionDoc[]> {
  if (!uid) {
    try {
      const raw = localStorage.getItem('nour_tasbih_history');
      if (raw) return JSON.parse(raw) as TasbihSessionDoc[];
    } catch {
      // ignore
    }
    return [];
  }

  const path = `users/${uid}/tasbihSessions`;
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('timestampMs', 'desc'), limit(40))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TasbihSessionDoc, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveTasbihSession(
  uid: string | null,
  session: Omit<TasbihSessionDoc, 'id'>
): Promise<TasbihSessionDoc> {
  const id = `tasbih_${session.timestampMs}_${Math.random().toString(36).slice(2, 7)}`;
  const fullDoc: TasbihSessionDoc = {
    id,
    ...session,
    userId: uid || 'guest',
    dhikrText: session.dhikrText.slice(0, 300),
  };

  if (!uid) {
    try {
      const existing = await loadTasbihHistory(null);
      const next = [fullDoc, ...existing].slice(0, 40);
      localStorage.setItem('nour_tasbih_history', JSON.stringify(next));
    } catch {
      // ignore
    }
    return fullDoc;
  }

  const path = `users/${uid}/tasbihSessions/${id}`;
  try {
    const { id: _ignoreId, ...payload } = fullDoc;
    await setDoc(doc(db, path), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return fullDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// --- Ramadan Progress ---
export async function loadRamadanProgress(
  uid: string | null,
  hijriYear: number
): Promise<RamadanProgressDoc> {
  const yearKey = String(hijriYear);
  if (!uid) {
    try {
      const raw = localStorage.getItem(`nour_ramadan_${yearKey}`);
      if (raw) return JSON.parse(raw) as RamadanProgressDoc;
    } catch {
      // ignore
    }
    return getDefaultRamadanProgress(hijriYear, 'guest');
  }

  const path = `users/${uid}/ramadanProgress/${yearKey}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (snap.exists()) {
      return snap.data() as RamadanProgressDoc;
    }
    return getDefaultRamadanProgress(hijriYear, uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveRamadanProgress(
  uid: string | null,
  progress: RamadanProgressDoc
): Promise<void> {
  const yearKey = String(progress.hijriYear);
  const updated: RamadanProgressDoc = {
    ...progress,
    userId: uid || 'guest',
    completedJuz: progress.completedJuz.slice(0, 30),
    goals: progress.goals.slice(0, 25),
    updatedAtMs: Date.now(),
  };

  try {
    localStorage.setItem(`nour_ramadan_${yearKey}`, JSON.stringify(updated));
  } catch {
    // ignore
  }
  if (!uid) return;

  const path = `users/${uid}/ramadanProgress/${yearKey}`;
  const ref = doc(db, path);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        completedJuz: updated.completedJuz,
        dailyReadingTargetPages: updated.dailyReadingTargetPages,
        goals: updated.goals,
        charityTotalAmount: updated.charityTotalAmount,
        charityCurrency: updated.charityCurrency,
        charityCount: updated.charityCount,
        days: updated.days,
        updatedAtMs: updated.updatedAtMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...updated,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
