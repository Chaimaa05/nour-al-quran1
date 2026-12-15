import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Compass, MapPin, Volume2, VolumeX } from 'lucide-react';
import type {
  AsrMadhabId,
  CalculationMethodId,
  PrayerNameKey,
  PrayerSettingsDoc,
} from '../types/islamic.ts';
import { getHijriParts } from '../utils/hijriCalendar.ts';
import {
  CALCULATION_METHOD_OPTIONS,
  computePrayerSchedule,
  formatCountdown,
  formatTimeArabic,
  PRAYER_LABELS_AR,
  PRESET_CITIES,
} from '../utils/prayerTimes.ts';

interface PrayerAndAdhanViewProps {
  settings: PrayerSettingsDoc;
  onUpdateSettings: (next: PrayerSettingsDoc) => void;
  initialSubTab?: 'times' | 'adhan';
  onPlayTestAdhan: () => void;
  isPlayingAdhan: boolean;
  onStopAdhan: () => void;
}

const PRAYER_ROWS: PrayerNameKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const NOTIFIABLE_PRAYERS: Array<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'> = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
];

export function PrayerAndAdhanView({
  settings,
  onUpdateSettings,
  initialSubTab = 'times',
  onPlayTestAdhan,
  isPlayingAdhan,
  onStopAdhan,
}: PrayerAndAdhanViewProps) {
  const [subTab, setSubTab] = useState<'times' | 'adhan'>(initialSubTab);
  const [now, setNow] = useState<Date>(() => new Date());
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const lastPreviewedRef = useRef(initialSubTab);

  useEffect(() => {
    if (lastPreviewedRef.current !== initialSubTab) {
      setSubTab(initialSubTab);
      lastPreviewedRef.current = initialSubTab;
    }
  }, [initialSubTab]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const schedule = computePrayerSchedule(
    settings.location,
    settings.calculationMethod,
    settings.asrMadhab,
    now
  );
  const hijriToday = getHijriParts(now, settings.hijriOffsetDays);
  const gregorianToday = now.toLocaleDateString('ar-SA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const handleDetectLocation = () => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError('المتصفح لا يدعم تحديد الموقع الجغرافي تلقائياً.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onUpdateSettings({
          ...settings,
          location: {
            cityName: 'موقعي الحالي',
            countryName: `${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`,
            latitude: Number(pos.coords.latitude.toFixed(4)),
            longitude: Number(pos.coords.longitude.toFixed(4)),
            source: 'gps',
          },
        });
      },
      () => {
        setLocating(false);
        setLocationError('تعذر الحصول على إذن الموقع. يمكنك اختيار المدينة يدوياً.');
      },
      { timeout: 10000 }
    );
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPerm('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      onUpdateSettings({
        ...settings,
        notifications: { ...settings.notifications, enabled: true },
      });
      new Notification('نور القرآن – تنبيهات الصلاة', {
        body: `تم تفعيل تنبيهات الصلاة. الصلاة القادمة: ${PRAYER_LABELS_AR[schedule.nextPrayer]}.`,
      });
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Sub-navigation + Next Prayer Banner */}
      <div className="nour-card p-6 space-y-5 bg-gradient-to-l from-[#FFFFFF] to-[#F3EBDD]/55">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#343D35] font-arabic">
              مواقيت الصلاة والأذان
            </h1>
            <p className="text-xs sm:text-sm text-[#879087] font-arabic mt-1">
              {hijriToday.formattedAr} · {gregorianToday}
            </p>
          </div>

          <div className="inline-flex items-center p-1 bg-[#FAF9F6] border border-[#E7E4DC] rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('times')}
              className={`px-4 py-1.5 rounded-lg text-xs font-arabic font-medium transition-colors ${
                subTab === 'times'
                  ? 'bg-[#A5C9A8] text-[#213023]'
                  : 'text-[#879087] hover:text-[#343D35]'
              }`}
            >
              مواقيت اليوم والإعدادات
            </button>
            <button
              type="button"
              onClick={() => setSubTab('adhan')}
              className={`px-4 py-1.5 rounded-lg text-xs font-arabic font-medium transition-colors ${
                subTab === 'adhan'
                  ? 'bg-[#A5C9A8] text-[#213023]'
                  : 'text-[#879087] hover:text-[#343D35]'
              }`}
            >
              الأذان والتنبيهات
            </button>
          </div>
        </div>

        {/* Current & Next Prayer Highlight */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-white border border-[#E7E4DC]">
            <div className="text-xs font-arabic text-[#879087]">الصلاة الحالية</div>
            <div className="text-xl font-bold text-[#343D35] font-arabic mt-1">
              {schedule.currentPrayer
                ? PRAYER_LABELS_AR[schedule.currentPrayer]
                : 'ما بعد العشاء'}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#DDEBDD]/60 border border-[#A5C9A8]">
            <div className="text-xs font-arabic text-[#2E5A36]">الصلاة القادمة</div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-xl font-bold text-[#213023] font-arabic">
                {PRAYER_LABELS_AR[schedule.nextPrayer]}
              </span>
              <span className="font-mono-nums text-sm font-semibold text-[#2E5A36]">
                {formatTimeArabic(schedule.nextPrayerTime)}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-[#E7E4DC]">
            <div className="text-xs font-arabic text-[#879087]">العد التنازلي المتبقي</div>
            <div className="text-2xl font-bold font-mono-nums text-[#343D35] mt-1">
              {formatCountdown(schedule.countdownSeconds)}
            </div>
          </div>
        </div>
      </div>

      {subTab === 'times' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Daily Prayer Schedule */}
          <div className="lg:col-span-7 nour-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F3EBDD] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#343D35] font-arabic">
                جدول الصلوات اليومي
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-arabic text-[#879087]">
                <MapPin className="w-3.5 h-3.5 text-[#D6B779]" aria-hidden="true" />
                <span>{settings.location.cityName}</span>
              </span>
            </div>

            <div className="divide-y divide-[#F3EBDD]">
              {PRAYER_ROWS.map((key) => {
                const isNext = schedule.nextPrayer === key;
                const isCurrent = schedule.currentPrayer === key;
                return (
                  <div
                    key={key}
                    className={`px-6 py-4 flex items-center justify-between ${
                      isNext
                        ? 'bg-[#DDEBDD]/45'
                        : isCurrent
                          ? 'bg-[#F3EBDD]/55'
                          : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-base font-semibold text-[#343D35] font-arabic">
                        {PRAYER_LABELS_AR[key]}
                      </span>
                      {isNext && (
                        <span className="text-xs font-arabic font-medium text-[#2E5A36]">
                          · القادمة
                        </span>
                      )}
                      {isCurrent && !isNext && (
                        <span className="text-xs font-arabic font-medium text-[#8A6D2E]">
                          · الوقت الحالي
                        </span>
                      )}
                    </div>
                    <span className="font-mono-nums text-base font-semibold text-[#343D35]">
                      {formatTimeArabic(schedule.times[key])}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Location & Calculation Settings */}
          <div className="lg:col-span-5 nour-card p-6 space-y-5">
            <h2 className="text-base font-bold text-[#343D35] font-arabic">
              الموقع وطريقة الحساب
            </h2>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={locating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl nour-btn-primary text-xs font-arabic font-semibold"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>{locating ? 'جاري تحديد الموقع...' : 'تحديد موقعي تلقائياً (GPS)'}</span>
              </button>
              {locationError && (
                <p className="text-xs font-arabic text-rose-700">{locationError}</p>
              )}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-arabic text-[#879087]">أو اختر المدينة يدوياً</span>
              <select
                value={
                  PRESET_CITIES.some((c) => c.cityName === settings.location.cityName)
                    ? settings.location.cityName
                    : 'custom'
                }
                onChange={(e) => {
                  const found = PRESET_CITIES.find((c) => c.cityName === e.target.value);
                  if (found) {
                    onUpdateSettings({ ...settings, location: found });
                  }
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm font-arabic text-[#343D35]"
              >
                {settings.location.source === 'gps' && (
                  <option value="custom">
                    {settings.location.cityName} ({settings.location.countryName})
                  </option>
                )}
                {PRESET_CITIES.map((city) => (
                  <option key={city.cityName} value={city.cityName}>
                    {city.cityName} – {city.countryName}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-arabic text-[#879087]">طريقة حساب المواقيت</span>
              <select
                value={settings.calculationMethod}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    calculationMethod: e.target.value as CalculationMethodId,
                  })
                }
                className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm font-arabic text-[#343D35]"
              >
                {CALCULATION_METHOD_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.labelAr}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-arabic text-[#879087]">مذهب صلاة العصر</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'Shafi', label: 'الجمهور (الشافعي/المالكي/الحنبلي)' },
                    { id: 'Hanafi', label: 'المذهب الحنفي' },
                  ] as Array<{ id: AsrMadhabId; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, asrMadhab: opt.id })
                    }
                    className={`px-3 py-2 rounded-xl border text-xs font-arabic ${
                      settings.asrMadhab === opt.id
                        ? 'bg-[#DDEBDD] border-[#A5C9A8] text-[#213023] font-semibold'
                        : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#343D35]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Adhan & Notifications Settings Panel */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 nour-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3EBDD] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#343D35] font-arabic">
                  إعدادات تنبيهات الصلوات والأذان
                </h2>
                <p className="text-xs text-[#879087] font-arabic mt-0.5">
                  تحكم في تنبيه كل صلاة على حدة وتنبيهات ما قبل الأذان.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRequestNotifications()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl nour-btn-primary text-xs font-arabic font-semibold"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                <span>
                  {notifPerm === 'granted'
                    ? 'إذن التنبيهات مفعّل'
                    : notifPerm === 'denied'
                      ? 'الإذن مرفوض من المتصفح'
                      : 'تفعيل إذن تنبيهات المتصفح'}
                </span>
              </button>
            </div>

            <div className="space-y-3">
              {NOTIFIABLE_PRAYERS.map((pKey) => {
                const enabled = settings.notifications.prayers[pKey];
                return (
                  <div
                    key={pKey}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC] flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#343D35] font-arabic">
                        صلاة {PRAYER_LABELS_AR[pKey]}
                      </div>
                      <div className="text-xs font-mono-nums text-[#879087]">
                        {formatTimeArabic(schedule.times[pKey])}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          notifications: {
                            ...settings.notifications,
                            prayers: {
                              ...settings.notifications.prayers,
                              [pKey]: !enabled,
                            },
                          },
                        })
                      }
                      className={`px-4 py-1.5 rounded-lg text-xs font-arabic font-medium border transition-colors ${
                        enabled
                          ? 'bg-[#A5C9A8] border-[#93BC97] text-[#213023]'
                          : 'bg-white border-[#E7E4DC] text-[#879087]'
                      }`}
                    >
                      {enabled ? 'مفعّل' : 'معطّل'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 nour-card p-6 space-y-5">
            <h2 className="text-base font-bold text-[#343D35] font-arabic">
              الصوت والتذكير المسبق
            </h2>

            <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC] flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-[#343D35] font-arabic">
                  تشغيل صوت الأذان والتكبير
                </div>
                <div className="text-xs text-[#879087] font-arabic">
                  يتطلب تفاعل المستخدم مع الصفحة بسبب سياسة المتصفحات.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    notifications: {
                      ...settings.notifications,
                      playAdhanAudio: !settings.notifications.playAdhanAudio,
                    },
                  })
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-arabic font-medium border ${
                  settings.notifications.playAdhanAudio
                    ? 'bg-[#A5C9A8] border-[#93BC97] text-[#213023]'
                    : 'bg-white border-[#E7E4DC] text-[#879087]'
                }`}
              >
                {settings.notifications.playAdhanAudio ? 'مفعّل' : 'معطّل'}
              </button>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-arabic text-[#879087]">
                تذكير قبل الصلاة القادمة بـ
              </span>
              <select
                value={settings.notifications.reminderMinutesBefore}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    notifications: {
                      ...settings.notifications,
                      reminderMinutesBefore: Number(e.target.value),
                    },
                  })
                }
                className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm font-arabic text-[#343D35]"
              >
                <option value={0}>بدون تذكير مسبق</option>
                <option value={5}>٥ دقائق</option>
                <option value={10}>١٠ دقائق</option>
                <option value={15}>١٥ دقيقة</option>
                <option value={20}>٢٠ دقيقة</option>
              </select>
            </label>

            <div className="pt-2 flex flex-wrap gap-2">
              {isPlayingAdhan ? (
                <button
                  type="button"
                  onClick={onStopAdhan}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-100 text-rose-900 border border-rose-200 text-xs font-arabic font-semibold"
                >
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                  <span>إيقاف صوت الأذان</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPlayTestAdhan}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl nour-btn-primary text-xs font-arabic font-semibold"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                  <span>تجربة صوت الأذان الآن</span>
                </button>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F3EBDD]/65 text-xs font-arabic text-[#5E655E] leading-relaxed flex items-start gap-2">
              <BellRing className="w-4 h-4 shrink-0 mt-0.5 text-[#8A6D2E]" aria-hidden="true" />
              <span>
                ملاحظة تقنية: تعمل تنبيهات المتصفح وصوت الأذان أثناء بقاء تبويب التطبيق مفتوحاً في المتصفح؛ لا تدعم تطبيقات الويب العادية إشعارات الخلفية عند إغلاق المتصفح بالكامل.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
