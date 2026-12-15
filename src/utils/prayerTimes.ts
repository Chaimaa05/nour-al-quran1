import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  Madhab,
  Prayer,
  PrayerTimes,
  Qibla,
} from 'adhan';
import type {
  AsrMadhabId,
  CalculationMethodId,
  PrayerNameKey,
  UserLocationConfig,
} from '../types/islamic.ts';

export const PRESET_CITIES: UserLocationConfig[] = [
  { cityName: 'مكة المكرمة', countryName: 'السعودية', latitude: 21.4225, longitude: 39.8262, source: 'manual' },
  { cityName: 'المدينة المنورة', countryName: 'السعودية', latitude: 24.4672, longitude: 39.6111, source: 'manual' },
  { cityName: 'الرياض', countryName: 'السعودية', latitude: 24.7136, longitude: 46.6753, source: 'manual' },
  { cityName: 'القاهرة', countryName: 'مصر', latitude: 30.0444, longitude: 31.2357, source: 'manual' },
  { cityName: 'الرباط', countryName: 'المغرب', latitude: 34.0209, longitude: -6.8416, source: 'manual' },
  { cityName: 'الدار البيضاء', countryName: 'المغرب', latitude: 33.5731, longitude: -7.5898, source: 'manual' },
  { cityName: 'عمّان', countryName: 'الأردن', latitude: 31.9454, longitude: 35.9284, source: 'manual' },
  { cityName: 'دبي', countryName: 'الإمارات', latitude: 25.2048, longitude: 55.2708, source: 'manual' },
  { cityName: 'إسطنبول', countryName: 'تركيا', latitude: 41.0082, longitude: 28.9784, source: 'manual' },
  { cityName: 'كوالالمبور', countryName: 'ماليزيا', latitude: 3.139, longitude: 101.6869, source: 'manual' },
  { cityName: 'لندن', countryName: 'المملكة المتحدة', latitude: 51.5072, longitude: -0.1276, source: 'manual' },
  { cityName: 'باريس', countryName: 'فرنسا', latitude: 48.8566, longitude: 2.3522, source: 'manual' },
];

export const CALCULATION_METHOD_OPTIONS: Array<{
  id: CalculationMethodId;
  labelAr: string;
}> = [
  { id: 'UmmAlQura', labelAr: 'تقويم أم القرى (مكة المكرمة)' },
  { id: 'MuslimWorldLeague', labelAr: 'رابطة العالم الإسلامي' },
  { id: 'Egyptian', labelAr: 'الهيئة المصرية العامة للمساحة' },
  { id: 'Karachi', labelAr: 'جامعة العلوم الإسلامية بكراتشي' },
  { id: 'NorthAmerica', labelAr: 'الجمعية الإسلامية لأمريكا الشمالية (ISNA)' },
  { id: 'Dubai', labelAr: 'دائرة الشؤون الإسلامية بدبي' },
  { id: 'Qatar', labelAr: 'تقويم قطر' },
  { id: 'Kuwait', labelAr: 'وزارة الأوقاف الكويتية' },
  { id: 'Turkey', labelAr: 'رئاسة الشؤون الدينية التركية' },
  { id: 'MoonsightingCommittee', labelAr: 'لجنة تحري الهلال' },
];

export const PRAYER_LABELS_AR: Record<PrayerNameKey, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

function getAdhanParams(
  methodId: CalculationMethodId,
  asrMadhab: AsrMadhabId
): CalculationParameters {
  let params: CalculationParameters;
  switch (methodId) {
    case 'UmmAlQura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'Egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'Karachi':
      params = CalculationMethod.Karachi();
      break;
    case 'NorthAmerica':
      params = CalculationMethod.NorthAmerica();
      break;
    case 'Dubai':
      params = CalculationMethod.Dubai();
      break;
    case 'Qatar':
      params = CalculationMethod.Qatar();
      break;
    case 'Kuwait':
      params = CalculationMethod.Kuwait();
      break;
    case 'Turkey':
      params = CalculationMethod.Turkey();
      break;
    case 'MoonsightingCommittee':
      params = CalculationMethod.MoonsightingCommittee();
      break;
    case 'MuslimWorldLeague':
    default:
      params = CalculationMethod.MuslimWorldLeague();
      break;
  }
  params.madhab = asrMadhab === 'Hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  return params;
}

export interface ComputedPrayerSchedule {
  times: Record<PrayerNameKey, Date>;
  currentPrayer: PrayerNameKey | null;
  nextPrayer: PrayerNameKey;
  nextPrayerTime: Date;
  countdownSeconds: number;
}

function mapAdhanPrayer(p: (typeof Prayer)[keyof typeof Prayer]): PrayerNameKey | null {
  switch (p) {
    case Prayer.Fajr:
      return 'fajr';
    case Prayer.Sunrise:
      return 'sunrise';
    case Prayer.Dhuhr:
      return 'dhuhr';
    case Prayer.Asr:
      return 'asr';
    case Prayer.Maghrib:
      return 'maghrib';
    case Prayer.Isha:
      return 'isha';
    default:
      return null;
  }
}

export function computePrayerSchedule(
  location: UserLocationConfig,
  methodId: CalculationMethodId,
  asrMadhab: AsrMadhabId,
  now = new Date()
): ComputedPrayerSchedule {
  const coords = new Coordinates(location.latitude, location.longitude);
  const params = getAdhanParams(methodId, asrMadhab);
  const pt = new PrayerTimes(coords, now, params);

  const times: Record<PrayerNameKey, Date> = {
    fajr: pt.fajr,
    sunrise: pt.sunrise,
    dhuhr: pt.dhuhr,
    asr: pt.asr,
    maghrib: pt.maghrib,
    isha: pt.isha,
  };

  const currentPrayer = mapAdhanPrayer(pt.currentPrayer(now));
  let nextPrayer = mapAdhanPrayer(pt.nextPrayer(now));
  let nextPrayerTime: Date | null = nextPrayer ? pt.timeForPrayer(pt.nextPrayer(now)) : null;

  if (!nextPrayer || !nextPrayerTime) {
    // After Isha: next prayer is tomorrow's Fajr
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowPt = new PrayerTimes(coords, tomorrow, params);
    nextPrayer = 'fajr';
    nextPrayerTime = tomorrowPt.fajr;
  }

  const countdownSeconds = Math.max(
    0,
    Math.floor((nextPrayerTime.getTime() - now.getTime()) / 1000)
  );

  return {
    times,
    currentPrayer,
    nextPrayer,
    nextPrayerTime,
    countdownSeconds,
  };
}

export function formatTimeArabic(date: Date): string {
  return date.toLocaleTimeString('ar-SA', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatCountdown(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Exact Qibla angle (degrees clockwise from True North) & distance to Kaaba in km.
 */
export function calculateQiblaInfo(latitude: number, longitude: number): {
  angleDegrees: number;
  distanceKm: number;
  cardinalAr: string;
} {
  const coords = new Coordinates(latitude, longitude);
  const angleDegrees = Number(Qibla(coords).toFixed(1));

  const kaabaLat = 21.4225;
  const kaabaLng = 39.8262;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(kaabaLat - latitude);
  const dLon = toRad(kaabaLng - longitude);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(latitude)) *
      Math.cos(toRad(kaabaLat)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = Math.round(R * c);

  const dirs = [
    'الشمال',
    'الشمال الشرقي',
    'الشرق',
    'الجنوب الشرقي',
    'الجنوب',
    'الجنوب الغربي',
    'الغرب',
    'الشمال الغربي',
  ];
  const cardinalAr = dirs[Math.round(angleDegrees / 45) % 8];

  return { angleDegrees, distanceKm, cardinalAr };
}
