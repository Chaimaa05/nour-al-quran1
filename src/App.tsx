import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogIn, LogOut } from 'lucide-react';
import surahIndexData from './data/surah_index.json';
import { AdhkarModuleView } from './components/AdhkarModuleView.tsx';
import { DashboardView, type AppSectionId } from './components/DashboardView.tsx';
import { ElectronicTasbihView } from './components/ElectronicTasbihView.tsx';
import { HijriCalendarView } from './components/HijriCalendarView.tsx';
import { MasteryAndRecommendationsView } from './components/MasteryAndRecommendationsView.tsx';
import { PrayerAndAdhanView } from './components/PrayerAndAdhanView.tsx';
import { QiblaView } from './components/QiblaView.tsx';
import { RafiqAssistantView } from './components/RafiqAssistantView.tsx';
import { RamadanView } from './components/RamadanView.tsx';
import { RecitationHistoryView } from './components/RecitationHistoryView.tsx';
import { SmartRecitationWorkspace } from './components/SmartRecitationWorkspace.tsx';
import { useAuth } from './contexts/AuthContext.tsx';
import {
  getDefaultPrayerSettings,
  getDefaultRamadanProgress,
  getTodayDateKey,
  loadAdhkarProgress,
  loadPrayerSettings,
  loadRamadanProgress,
  loadTasbihHistory,
  saveAdhkarProgress,
  savePrayerSettings,
  saveRamadanProgress,
  saveTasbihSession,
} from './services/islamicStore.ts';
import {
  ensureUserProfile,
  loadUserRecitationDashboard,
  overrideVerseEvaluation,
  saveCompletedRecitationSession,
} from './services/recitationStore.ts';
import type {
  AdhkarCategory,
  DailyIslamicContentPayload,
  DhikrItem,
  IslamicCalendarEventItem,
  PrayerSettingsDoc,
  RamadanProgressDoc,
  TasbihSessionDoc,
  UserAdhkarProgressDoc,
} from './types/islamic.ts';
import type {
  AlignmentResult,
  RecitationErrorDoc,
  RecitationSegmentDoc,
  RecitationSessionDoc,
  RecitationStatisticsDoc,
  RecognitionProvider,
  SurahMeta,
  VerseMasteryDoc,
} from './types/quran.ts';
import {
  playAdhanCall,
  playReminderChime,
  stopAdhanCall,
} from './utils/adhanAudio.ts';
import { getHijriParts } from './utils/hijriCalendar.ts';
import { computeUpdatedVerseMastery } from './utils/masteryRules.ts';
import {
  computePrayerSchedule,
  PRAYER_LABELS_AR,
} from './utils/prayerTimes.ts';
import { buildPersonalizedRecommendations } from './utils/recommendations.ts';

type NavGroupId = 'home' | 'quran' | 'dhikr' | 'prayer' | 'calendar';

interface NavGroupConfig {
  id: NavGroupId;
  label: string;
  defaultTab: AppSectionId;
  items: Array<{ id: AppSectionId; label: string }>;
}

const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'home',
    label: 'الرئيسية',
    defaultTab: 'dashboard',
    items: [{ id: 'dashboard', label: 'الرئيسية' }],
  },
  {
    id: 'quran',
    label: 'القرآن والتسميع',
    defaultTab: 'recite',
    items: [
      { id: 'recite', label: 'التسميع المباشر' },
      { id: 'history', label: 'سجل التسميع' },
      { id: 'mastery', label: 'مؤشر الإتقان' },
      { id: 'rafiq', label: 'رفيق القرآن' },
    ],
  },
  {
    id: 'dhikr',
    label: 'الأذكار والتسبيح',
    defaultTab: 'adhkar',
    items: [
      { id: 'adhkar', label: 'الأذكار' },
      { id: 'tasbih', label: 'المسبحة الإلكترونية' },
    ],
  },
  {
    id: 'prayer',
    label: 'الصلاة والقبلة',
    defaultTab: 'prayers',
    items: [
      { id: 'prayers', label: 'مواقيت الصلاة' },
      { id: 'adhan', label: 'الأذان والتنبيهات' },
      { id: 'qibla', label: 'اتجاه القبلة' },
    ],
  },
  {
    id: 'calendar',
    label: 'التقويم ورمضان',
    defaultTab: 'hijri',
    items: [
      { id: 'hijri', label: 'التقويم الهجري' },
      { id: 'ramadan', label: 'رمضان' },
    ],
  },
];

const SURAH_LIST = surahIndexData as SurahMeta[];

export default function App() {
  const { user, authReady, authError, signingIn, signInWithGoogle, signOutUser } =
    useAuth();

  const [activeTab, setActiveTab] = useState<AppSectionId>('dashboard');
  const [selectedSurahId, setSelectedSurahId] = useState<number>(1);
  const [startingVerse, setStartingVerse] = useState<number>(1);
  const [endingVerse, setEndingVerse] = useState<number>(7);
  const [provider, setProvider] = useState<RecognitionProvider>('gemini-asr');
  const [providersInfo, setProvidersInfo] = useState<
    Array<{
      id: RecognitionProvider;
      label: string;
      description: string;
      configured: boolean;
    }>
  >([
    {
      id: 'gemini-asr',
      label: 'Arabic Acoustic ASR (Server Audio)',
      description: 'Server-side Arabic phonetic transcription paired with Quranic alignment.',
      configured: true,
    },
    {
      id: 'huggingface-whisper',
      label: 'Quranic Whisper (Tarteel / HF)',
      description: 'Dedicated Quranic Whisper endpoint.',
      configured: false,
    },
    {
      id: 'browser-webspeech',
      label: 'Live Browser Arabic Speech',
      description: 'Browser streaming Arabic speech recognition.',
      configured: true,
    },
  ]);

  // Existing Quran Recitation State
  const [sessions, setSessions] = useState<RecitationSessionDoc[]>([]);
  const [masteryList, setMasteryList] = useState<VerseMasteryDoc[]>([]);
  const [statistics, setStatistics] = useState<RecitationStatisticsDoc | null>(null);
  const [recentErrors, setRecentErrors] = useState<RecitationErrorDoc[]>([]);
  const [loadingDb, setLoadingDb] = useState<boolean>(false);
  const [lastSavedSession, setLastSavedSession] = useState<{
    session: RecitationSessionDoc;
    segments: RecitationSegmentDoc[];
    errors: RecitationErrorDoc[];
  } | null>(null);

  // Islamic Modules State
  const [adhkarCategories, setAdhkarCategories] = useState<
    Array<{ id: AdhkarCategory; title: string; subtitle: string }>
  >([]);
  const [adhkarItems, setAdhkarItems] = useState<DhikrItem[]>([]);
  const [dailyContent, setDailyContent] =
    useState<DailyIslamicContentPayload | null>(null);
  const [occasions, setOccasions] = useState<IslamicCalendarEventItem[]>([]);

  const [prayerSettings, setPrayerSettings] = useState<PrayerSettingsDoc>(() =>
    getDefaultPrayerSettings('guest')
  );
  const [adhkarProgress, setAdhkarProgress] = useState<UserAdhkarProgressDoc>(() => ({
    userId: 'guest',
    dateKey: getTodayDateKey(),
    counts: {},
    completedIds: [],
    updatedAtMs: Date.now(),
  }));
  const [tasbihHistory, setTasbihHistory] = useState<TasbihSessionDoc[]>([]);
  const [ramadanProgress, setRamadanProgress] = useState<RamadanProgressDoc>(() =>
    getDefaultRamadanProgress(getHijriParts(new Date()).year, 'guest')
  );

  // Adhan playback state
  const [isPlayingAdhan, setIsPlayingAdhan] = useState(false);
  const firedNotificationsRef = useRef<Set<string>>(new Set());

  // Fetch ASR providers & verified read-only Islamic datasets
  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.providers)) {
          setProvidersInfo(data.providers);
          setProvider((current) => {
            const found = data.providers.find(
              (p: { id: RecognitionProvider; configured: boolean }) => p.id === current
            );
            if (found && !found.configured) {
              const firstConfigured = data.providers.find(
                (p: { id: RecognitionProvider; configured: boolean }) => p.configured
              );
              return firstConfigured ? firstConfigured.id : current;
            }
            return current;
          });
        }
      })
      .catch(() => {});

    fetch('/api/adhkar')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.categories)) setAdhkarCategories(data.categories);
        if (Array.isArray(data?.items)) setAdhkarItems(data.items);
      })
      .catch(() => {});

    fetch('/api/islamic/daily')
      .then((res) => res.json())
      .then((data) => {
        if (data?.daily) setDailyContent(data.daily);
      })
      .catch(() => {});

    fetch('/api/islamic/events')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.events)) setOccasions(data.events);
      })
      .catch(() => {});
  }, []);

  const refreshDashboard = useCallback(async (uid: string) => {
    setLoadingDb(true);
    try {
      const dash = await loadUserRecitationDashboard(uid);
      setSessions(dash.sessions);
      setMasteryList(dash.masteryList);
      setStatistics(dash.statistics);
      setRecentErrors(dash.recentErrors);
    } finally {
      setLoadingDb(false);
    }
  }, []);

  // Load Quran + Islamic state whenever Auth state settles
  useEffect(() => {
    if (!authReady) return;
    const uid = user?.uid ?? null;
    const hijriYear = getHijriParts(new Date()).year;

    if (user) {
      void ensureUserProfile(user, provider).then(() => refreshDashboard(user.uid));
    } else {
      setSessions([]);
      setMasteryList([]);
      setStatistics(null);
      setRecentErrors([]);
      setLastSavedSession(null);
    }

    void Promise.all([
      loadPrayerSettings(uid).then(setPrayerSettings).catch(() => {}),
      loadAdhkarProgress(uid).then(setAdhkarProgress).catch(() => {}),
      loadTasbihHistory(uid).then(setTasbihHistory).catch(() => {}),
      loadRamadanProgress(uid, hijriYear).then(setRamadanProgress).catch(() => {}),
    ]);
  }, [authReady, user, provider, refreshDashboard]);

  // Foreground Prayer Notification & Adhan Checker (every 20 seconds while tab is active)
  useEffect(() => {
    const checkPrayers = () => {
      if (!prayerSettings.notifications.enabled) return;
      const now = new Date();
      const schedule = computePrayerSchedule(
        prayerSettings.location,
        prayerSettings.calculationMethod,
        prayerSettings.asrMadhab,
        now
      );
      const todayKey = getTodayDateKey();
      const prayerKeys = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

      for (const pKey of prayerKeys) {
        if (!prayerSettings.notifications.prayers[pKey]) continue;
        const pTime = schedule.times[pKey].getTime();
        const diffSec = Math.floor((pTime - now.getTime()) / 1000);

        // Pre-prayer reminder
        const remMins = prayerSettings.notifications.reminderMinutesBefore;
        if (remMins > 0) {
          const targetSec = remMins * 60;
          if (diffSec <= targetSec && diffSec > targetSec - 35) {
            const remFireId = `${todayKey}_${pKey}_rem`;
            if (!firedNotificationsRef.current.has(remFireId)) {
              firedNotificationsRef.current.add(remFireId);
              if (
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                new Notification(`اقترب موعد صلاة ${PRAYER_LABELS_AR[pKey]}`, {
                  body: `متبقي ${remMins} دقيقة على صلاة ${PRAYER_LABELS_AR[pKey]}.`,
                });
              }
              if (prayerSettings.notifications.playAdhanAudio) {
                playReminderChime();
              }
            }
          }
        }

        // Exact prayer time trigger
        if (diffSec <= 0 && diffSec > -45) {
          const exactFireId = `${todayKey}_${pKey}_exact`;
          if (!firedNotificationsRef.current.has(exactFireId)) {
            firedNotificationsRef.current.add(exactFireId);
            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              new Notification(`حان الآن موعد صلاة ${PRAYER_LABELS_AR[pKey]}`, {
                body: `${prayerSettings.location.cityName} · تقبل الله طاعاتكم.`,
              });
            }
            if (prayerSettings.notifications.playAdhanAudio) {
              setIsPlayingAdhan(true);
              playAdhanCall(PRAYER_LABELS_AR[pKey], () => setIsPlayingAdhan(false));
            }
          }
        }
      }
    };

    const id = window.setInterval(checkPrayers, 20000);
    return () => window.clearInterval(id);
  }, [prayerSettings]);

  const masteryMap = useMemo(() => {
    const map = new Map<string, VerseMasteryDoc>();
    masteryList.forEach((m) => map.set(m.verseId, m));
    return map;
  }, [masteryList]);

  const recommendations = useMemo(
    () =>
      buildPersonalizedRecommendations({
        surahs: SURAH_LIST,
        sessions,
        masteryList,
      }),
    [sessions, masteryList]
  );

  const handleChangeSelection = (surahId: number, start: number, end: number) => {
    setSelectedSurahId(surahId);
    setStartingVerse(start);
    setEndingVerse(end);
  };

  const handleStartPractice = (surahId: number, start: number, end: number) => {
    setSelectedSurahId(surahId);
    setStartingVerse(start);
    setEndingVerse(end);
    setActiveTab('recite');
  };

  const handlePersistSession = async (params: {
    alignment: AlignmentResult;
    startTimeMs: number;
    endTimeMs: number;
    durationSeconds: number;
  }) => {
    if (user) {
      const saved = await saveCompletedRecitationSession({
        user,
        alignment: params.alignment,
        startTimeMs: params.startTimeMs,
        endTimeMs: params.endTimeMs,
        durationSeconds: params.durationSeconds,
        recognitionProvider: provider,
        existingMasteryMap: masteryMap,
        existingStats: statistics,
      });

      setLastSavedSession({
        session: saved.session,
        segments: saved.segments,
        errors: saved.errors,
      });
      setSessions((prev) => [saved.session, ...prev]);
      setStatistics(saved.updatedStats);
      setRecentErrors((prev) => [...saved.errors, ...prev].slice(0, 40));
      setMasteryList((prev) => {
        const merged = new Map(prev.map((m) => [m.verseId, m]));
        saved.updatedMastery.forEach((u) => merged.set(u.verseId, u));
        return Array.from(merged.values());
      });
    } else {
      const localSessId = `local_${params.startTimeMs}`;
      const localSession: RecitationSessionDoc = {
        id: localSessId,
        userId: 'guest',
        surahId: params.alignment.surahId,
        surahName: params.alignment.surahName,
        startingVerse: params.alignment.startingVerse,
        endingVerse: params.alignment.endingVerse,
        startTimeMs: params.startTimeMs,
        endTimeMs: params.endTimeMs,
        durationSeconds: params.durationSeconds,
        accuracy: params.alignment.accuracy,
        status: 'completed',
        versesAttempted: params.alignment.versesAttempted,
        versesCorrect: params.alignment.versesCorrect,
        versesWithErrors: params.alignment.versesWithErrors,
        missedWordsCount: params.alignment.missedWordsCount,
        recognitionProvider: provider,
        userCorrected: false,
      };
      setSessions((prev) => [localSession, ...prev]);
      setMasteryList((prev) => {
        const merged = new Map(prev.map((m) => [m.verseId, m]));
        params.alignment.verses
          .filter((v) => v.words.some((w) => w.state !== 'pending'))
          .forEach((v) => {
            const nextM = computeUpdatedVerseMastery({
              existing: merged.get(v.verseId) ?? null,
              userId: 'guest',
              surahId: v.surahId,
              verseNumber: v.verseNumber,
              accuracy: v.accuracy,
              hadErrors:
                v.evaluationStatus === 'error' ||
                v.evaluationStatus === 'incomplete',
              nowMs: params.endTimeMs,
            });
            merged.set(v.verseId, nextM);
          });
        return Array.from(merged.values());
      });
    }
  };

  const handleOverrideVerseInLastSession = async (verseNumber: number) => {
    if (!user || !lastSavedSession) return;
    const seg = lastSavedSession.segments.find(
      (s) => s.verseNumber === verseNumber
    );
    if (!seg) return;
    const verseErrors = lastSavedSession.errors.filter(
      (e) => e.verseNumber === verseNumber && !e.resolvedByUser
    );
    await overrideVerseEvaluation({
      uid: user.uid,
      session: lastSavedSession.session,
      segment: seg,
      errorsForVerse: verseErrors,
      existingMastery: masteryMap.get(seg.verseId) ?? null,
    });
    await refreshDashboard(user.uid);
  };

  const handleManualOverrideSegmentFromHistory = async (
    session: RecitationSessionDoc,
    segment: RecitationSegmentDoc,
    errorsForVerse: RecitationErrorDoc[]
  ) => {
    if (!user) return;
    await overrideVerseEvaluation({
      uid: user.uid,
      session,
      segment,
      errorsForVerse,
      existingMastery: masteryMap.get(segment.verseId) ?? null,
    });
    await refreshDashboard(user.uid);
  };

  // Handlers for new Islamic modules
  const handleUpdatePrayerSettings = (next: PrayerSettingsDoc) => {
    setPrayerSettings(next);
    void savePrayerSettings(user?.uid ?? null, next);
  };

  const handleUpdateAdhkarProgress = (next: UserAdhkarProgressDoc) => {
    setAdhkarProgress(next);
    void saveAdhkarProgress(user?.uid ?? null, next);
  };

  const handleSaveTasbihSession = async (session: Omit<TasbihSessionDoc, 'id'>) => {
    const saved = await saveTasbihSession(user?.uid ?? null, session);
    setTasbihHistory((prev) => [saved, ...prev].slice(0, 40));
  };

  const handleUpdateRamadanProgress = (next: RamadanProgressDoc) => {
    setRamadanProgress(next);
    void saveRamadanProgress(user?.uid ?? null, next);
  };

  const activeGroup =
    NAV_GROUPS.find((g) => g.items.some((item) => item.id === activeTab)) ??
    NAV_GROUPS[0];

  return (
    <div className="min-h-screen islamic-pattern-bg text-[#343D35] flex flex-col">
      {/* Light Top Bar */}
      <header className="bg-white/95 backdrop-blur-sm border-b border-[#E7E4DC] sticky top-0 z-30">
        <div
          className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4"
          dir="rtl"
        >
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#343D35] font-arabic whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-xl bg-[#DDEBDD] border border-[#A5C9A8] flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 32 32"
                className="w-5 h-5 text-[#8A6D2E]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <polygon points="16,3 19,11 27,8 21,15 29,19 21,21 23,29 16,23 9,29 11,21 3,19 11,15 5,8 13,11" />
                <circle cx="16" cy="16" r="3.5" />
              </svg>
            </span>
            <span>نور القرآن</span>
          </button>

          {/* Clean Grouped Desktop Nav */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium font-arabic">
            {NAV_GROUPS.map((group) => {
              const isGroupActive = activeGroup.id === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setActiveTab(group.defaultTab)}
                  className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isGroupActive
                      ? 'text-[#213023] border-[#A5C9A8] font-bold'
                      : 'text-[#879087] border-transparent hover:text-[#343D35]'
                  }`}
                >
                  {group.label}
                </button>
              );
            })}
          </nav>

          {/* Primary Account Action */}
          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <span className="text-xs text-[#879087] font-arabic whitespace-nowrap">
                جاري التحميل...
              </span>
            ) : user ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-arabic font-medium text-[#343D35] bg-[#FAF9F6] border border-[#E7E4DC] rounded-xl hover:bg-[#F3EBDD] transition-colors whitespace-nowrap shrink-0"
              >
                <span>{user.displayName?.split(' ')[0] || 'حسابي'}</span>
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-arabic font-semibold nour-btn-primary rounded-xl disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{signingIn ? 'جاري الدخول...' : 'تسجيل الدخول'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Group Switcher */}
        <div
          className="lg:hidden border-t border-[#F3EBDD] px-3 py-2 flex items-center gap-1.5 overflow-x-auto text-xs font-arabic"
          dir="rtl"
        >
          {NAV_GROUPS.map((group) => {
            const isGroupActive = activeGroup.id === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => setActiveTab(group.defaultTab)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 ${
                  isGroupActive
                    ? 'bg-[#DDEBDD] text-[#213023] font-semibold'
                    : 'text-[#6B746B] hover:bg-[#FAF9F6]'
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </div>

        {/* Secondary Sub-Navigation Bar when Group has >1 module */}
        {activeGroup.items.length > 1 && (
          <div
            className="bg-[#FAF9F6] border-t border-[#F3EBDD] px-4 sm:px-6"
            dir="rtl"
          >
            <div className="max-w-[1200px] mx-auto flex items-center gap-2 sm:gap-5 overflow-x-auto py-2 text-xs font-arabic">
              {activeGroup.items.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-white border border-[#A5C9A8] text-[#213023] font-bold shadow-xs'
                        : 'text-[#6B746B] hover:text-[#343D35] hover:bg-white/70'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {authError && (
          <div
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-arabic text-rose-800"
            dir="rtl"
          >
            {authError}
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            displayName={user?.displayName?.split(' ')[0] || 'أهلاً بك'}
            surahs={SURAH_LIST}
            selectedSurahId={selectedSurahId}
            startingVerse={startingVerse}
            endingVerse={endingVerse}
            sessions={sessions}
            masteryList={masteryList}
            statistics={statistics}
            recommendations={recommendations}
            prayerSettings={prayerSettings}
            adhkarItems={adhkarItems}
            adhkarProgress={adhkarProgress}
            tasbihHistory={tasbihHistory}
            dailyContent={dailyContent}
            onNavigate={setActiveTab}
            onStartPractice={handleStartPractice}
          />
        )}

        {activeTab === 'recite' && (
          <SmartRecitationWorkspace
            surahs={SURAH_LIST}
            selectedSurahId={selectedSurahId}
            startingVerse={startingVerse}
            endingVerse={endingVerse}
            onChangeSelection={handleChangeSelection}
            provider={provider}
            onChangeProvider={setProvider}
            providersInfo={providersInfo}
            masteryMap={masteryMap}
            isAuthenticated={Boolean(user)}
            onSignInPrompt={() => void signInWithGoogle()}
            onPersistSession={handlePersistSession}
            onOverrideVerseInLastSession={handleOverrideVerseInLastSession}
          />
        )}

        {activeTab === 'history' && (
          <RecitationHistoryView
            uid={user?.uid ?? null}
            sessions={sessions}
            statistics={statistics}
            loading={loadingDb}
            onSignInPrompt={() => void signInWithGoogle()}
            onStartPractice={handleStartPractice}
            onManualOverrideSegment={handleManualOverrideSegmentFromHistory}
          />
        )}

        {activeTab === 'mastery' && (
          <MasteryAndRecommendationsView
            surahs={SURAH_LIST}
            masteryList={masteryList}
            statistics={statistics}
            recommendations={recommendations}
            onStartPractice={handleStartPractice}
          />
        )}

        {activeTab === 'rafiq' && (
          <RafiqAssistantView
            displayName={user?.displayName || 'القارئ'}
            statistics={statistics}
            sessions={sessions}
            masteryList={masteryList}
            recentErrors={recentErrors}
          />
        )}

        {activeTab === 'adhkar' && (
          <AdhkarModuleView
            categories={adhkarCategories}
            items={adhkarItems}
            progress={adhkarProgress}
            onUpdateProgress={handleUpdateAdhkarProgress}
          />
        )}

        {activeTab === 'tasbih' && (
          <ElectronicTasbihView
            history={tasbihHistory}
            onSaveSession={handleSaveTasbihSession}
          />
        )}

        {(activeTab === 'prayers' || activeTab === 'adhan') && (
          <PrayerAndAdhanView
            settings={prayerSettings}
            onUpdateSettings={handleUpdatePrayerSettings}
            initialSubTab={activeTab === 'adhan' ? 'adhan' : 'times'}
            isPlayingAdhan={isPlayingAdhan}
            onPlayTestAdhan={() => {
              setIsPlayingAdhan(true);
              playAdhanCall(undefined, () => setIsPlayingAdhan(false));
            }}
            onStopAdhan={() => {
              stopAdhanCall(() => setIsPlayingAdhan(false));
            }}
          />
        )}

        {activeTab === 'qibla' && (
          <QiblaView
            settings={prayerSettings}
            onUpdateSettings={handleUpdatePrayerSettings}
          />
        )}

        {activeTab === 'hijri' && (
          <HijriCalendarView
            settings={prayerSettings}
            onUpdateSettings={handleUpdatePrayerSettings}
            occasions={occasions}
          />
        )}

        {activeTab === 'ramadan' && (
          <RamadanView
            progress={ramadanProgress}
            onUpdateProgress={handleUpdateRamadanProgress}
            prayerSettings={prayerSettings}
          />
        )}
      </main>

      {/* Quiet Light Footer */}
      <footer className="border-t border-[#E7E4DC] bg-white py-5 px-6" dir="rtl">
        <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[#879087] font-arabic">
          <span>نور القرآن · النص القرآني الموثق برواية حفص والأذكار من مصادرها المعتمدة</span>
          <span>لا تُخزن التسجيلات الصوتية بشكل دائم لحماية خصوصية صوتك.</span>
        </div>
      </footer>
    </div>
  );
}
