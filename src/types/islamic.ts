export type AdhkarCategory =
  | 'morning'
  | 'evening'
  | 'sleeping'
  | 'waking'
  | 'after_prayer'
  | 'home'
  | 'eating'
  | 'general';

export interface DhikrItem {
  id: string;
  category: AdhkarCategory;
  title: string;
  arabicText: string;
  repetitionCount: number;
  reference: string;
  virtue?: string;
}

export interface UserAdhkarProgressDoc {
  userId: string;
  dateKey: string; // YYYY-MM-DD
  counts: Record<string, number>;
  completedIds: string[];
  updatedAtMs: number;
}

export interface TasbihPreset {
  id: string;
  arabicText: string;
  defaultTarget: number;
}

export interface TasbihSessionDoc {
  id: string;
  userId: string;
  dhikrText: string;
  count: number;
  target: number;
  dateKey: string; // YYYY-MM-DD
  completedTarget: boolean;
  timestampMs: number;
}

export type CalculationMethodId =
  | 'UmmAlQura'
  | 'MuslimWorldLeague'
  | 'Egyptian'
  | 'Karachi'
  | 'NorthAmerica'
  | 'Dubai'
  | 'Qatar'
  | 'Kuwait'
  | 'Turkey'
  | 'MoonsightingCommittee';

export type AsrMadhabId = 'Shafi' | 'Hanafi';

export type PrayerNameKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface UserLocationConfig {
  cityName: string;
  countryName: string;
  latitude: number;
  longitude: number;
  source: 'gps' | 'manual';
}

export interface PrayerNotificationPrefs {
  enabled: boolean;
  playAdhanAudio: boolean;
  reminderMinutesBefore: number;
  prayers: {
    fajr: boolean;
    dhuhr: boolean;
    asr: boolean;
    maghrib: boolean;
    isha: boolean;
  };
}

export interface PrayerSettingsDoc {
  userId: string;
  location: UserLocationConfig;
  calculationMethod: CalculationMethodId;
  asrMadhab: AsrMadhabId;
  hijriOffsetDays: number; // -2..+2 for local moon sighting
  notifications: PrayerNotificationPrefs;
  updatedAtMs: number;
}

export interface IslamicCalendarEventItem {
  id: string;
  hijriMonth: number;
  hijriDay: number;
  titleAr: string;
  descriptionAr: string;
  category: 'major' | 'fasting' | 'season';
}

export interface DailyIslamicContentPayload {
  dateKey: string;
  ayah: {
    surahId: number;
    surahName: string;
    verseNumber: number;
    uthmaniText: string;
  };
  hadith: {
    text: string;
    narrator: string;
    reference: string;
  };
  dua: {
    title: string;
    text: string;
    reference: string;
  };
  dhikr: DhikrItem;
  memorizationTip: {
    title: string;
    body: string;
  };
}

export interface RamadanDayLog {
  day: number; // 1..30
  fasted: boolean;
  tarawihPrayed: boolean;
  qiyamPrayed: boolean;
  quranPages: number;
  adhkarCompleted: boolean;
  charityNote?: string;
}

export interface RamadanProgressDoc {
  userId: string;
  hijriYear: number;
  completedJuz: number[]; // 1..30
  dailyReadingTargetPages: number;
  goals: Array<{
    id: string;
    title: string;
    completed: boolean;
  }>;
  charityTotalAmount: number;
  charityCurrency: string;
  charityCount: number;
  days: Record<string, RamadanDayLog>; // keyed by "1".."30"
  updatedAtMs: number;
}
