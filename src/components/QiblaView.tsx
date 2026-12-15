import React, { useEffect, useState } from 'react';
import { Compass, MapPin, Navigation, RotateCcw, Smartphone } from 'lucide-react';
import type { PrayerSettingsDoc } from '../types/islamic.ts';
import { calculateQiblaInfo, PRESET_CITIES } from '../utils/prayerTimes.ts';

interface QiblaViewProps {
  settings: PrayerSettingsDoc;
  onUpdateSettings: (next: PrayerSettingsDoc) => void;
}

interface DeviceOrientationWithWebkit extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

interface DeviceOrientationStaticWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function QiblaView({ settings, onUpdateSettings }: QiblaViewProps) {
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [sensorHeading, setSensorHeading] = useState<number | null>(null);
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorStatus, setSensorStatus] = useState<
    'idle' | 'listening' | 'unavailable' | 'denied'
  >('idle');
  const [manualNorthOffset, setManualNorthOffset] = useState<number>(0);

  const qibla = calculateQiblaInfo(
    settings.location.latitude,
    settings.location.longitude
  );

  useEffect(() => {
    if (!sensorActive || typeof window === 'undefined') return;

    let receivedEvent = false;
    const timeoutId = window.setTimeout(() => {
      if (!receivedEvent) {
        setSensorStatus('unavailable');
        setSensorActive(false);
      }
    }, 2500);

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const ev = event as DeviceOrientationWithWebkit;
      let heading: number | null = null;
      if (typeof ev.webkitCompassHeading === 'number' && !Number.isNaN(ev.webkitCompassHeading)) {
        heading = ev.webkitCompassHeading;
      } else if (typeof event.alpha === 'number' && !Number.isNaN(event.alpha)) {
        heading = (360 - event.alpha) % 360;
      }

      if (heading !== null) {
        receivedEvent = true;
        window.clearTimeout(timeoutId);
        setSensorHeading(Math.round(heading));
        setSensorStatus('listening');
      }
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [sensorActive]);

  const handleEnableCompassSensor = async () => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setSensorStatus('unavailable');
      return;
    }

    const DevOrient = window.DeviceOrientationEvent as unknown as DeviceOrientationStaticWithPermission;
    if (typeof DevOrient?.requestPermission === 'function') {
      try {
        const res = await DevOrient.requestPermission();
        if (res !== 'granted') {
          setSensorStatus('denied');
          return;
        }
      } catch {
        setSensorStatus('denied');
        return;
      }
    }
    setSensorActive(true);
  };

  const handleDetectLocation = () => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError('المتصفح لا يدعم تحديد الموقع تلقائياً. يمكنك اختيار المدينة أدناه.');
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
        setLocationError('تعذر الوصول إلى الموقع الجغرافي. يرجى اختيار مدينتك من القائمة.');
      },
      { timeout: 10000 }
    );
  };

  const activeNorthHeading = sensorHeading !== null ? sensorHeading : manualNorthOffset;
  const relativeQiblaRotation = (qibla.angleDegrees - activeNorthHeading + 360) % 360;
  const isAligned = relativeQiblaRotation <= 6 || relativeQiblaRotation >= 354;

  return (
    <div className="space-y-6" dir="rtl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Compass Dial Card */}
        <div className="lg:col-span-7 nour-card p-6 sm:p-8 flex flex-col items-center text-center space-y-6">
          <div className="w-full flex flex-wrap items-center justify-between gap-3">
            <div className="text-right">
              <h1 className="text-xl sm:text-2xl font-bold text-[#343D35] font-arabic">
                اتجاه القبلة الشريفة
              </h1>
              <p className="text-xs sm:text-sm text-[#879087] font-arabic mt-0.5">
                حساب دقيق لزاوية الكعبة المشرفة من موقعك الجغرافي.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleEnableCompassSensor()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-arabic font-medium transition-colors ${
                sensorStatus === 'listening'
                  ? 'bg-[#DDEBDD] border-[#A5C9A8] text-[#213023]'
                  : 'bg-[#FAF9F6] border-[#E7E4DC] text-[#343D35] hover:bg-[#F3EBDD]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {sensorStatus === 'listening'
                  ? 'حساس البوصلة نشط'
                  : 'تفعيل حساس البوصلة'}
              </span>
            </button>
          </div>

          {/* SVG Compass Dial */}
          <div className="relative w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center">
            <svg viewBox="0 0 300 300" className="w-full h-full">
              {/* Outer Ornamental Ring */}
              <circle
                cx="150"
                cy="150"
                r="140"
                fill="#FAF9F6"
                stroke={isAligned ? '#A5C9A8' : '#E7E4DC'}
                strokeWidth={isAligned ? '5' : '3'}
              />
              <circle
                cx="150"
                cy="150"
                r="122"
                fill="#FFFFFF"
                stroke="#F3EBDD"
                strokeWidth="2"
              />

              {/* Rotating Cardinal Ring according to Device North or Manual North */}
              <g transform={`rotate(${-activeNorthHeading} 150 150)`}>
                {/* Degree tick marks */}
                {Array.from({ length: 36 }, (_, idx) => {
                  const deg = idx * 10;
                  const major = deg % 90 === 0;
                  return (
                    <line
                      key={deg}
                      x1="150"
                      y1="28"
                      x2="150"
                      y2={major ? '40' : '34'}
                      stroke={major ? '#343D35' : '#D6B779'}
                      strokeWidth={major ? '2.2' : '1.2'}
                      transform={`rotate(${deg} 150 150)`}
                    />
                  );
                })}
                {/* Cardinal Letters */}
                <text
                  x="150"
                  y="56"
                  textAnchor="middle"
                  className="fill-[#343D35] text-xs font-bold font-arabic"
                >
                  شمال
                </text>
                <text
                  x="244"
                  y="154"
                  textAnchor="middle"
                  className="fill-[#879087] text-xs font-arabic"
                >
                  شرق
                </text>
                <text
                  x="150"
                  y="252"
                  textAnchor="middle"
                  className="fill-[#879087] text-xs font-arabic"
                >
                  جنوب
                </text>
                <text
                  x="56"
                  y="154"
                  textAnchor="middle"
                  className="fill-[#879087] text-xs font-arabic"
                >
                  غرب
                </text>

                {/* Qibla Pointer Needle */}
                <g transform={`rotate(${qibla.angleDegrees} 150 150)`}>
                  <polygon
                    points="150,44 159,150 150,162 141,150"
                    fill="#A5C9A8"
                    stroke="#2E5A36"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="150,250 156,150 150,162 144,150"
                    fill="#F3EBDD"
                    stroke="#D6B779"
                    strokeWidth="1"
                  />
                  {/* Kaaba Symbol at pointer tip */}
                  <rect
                    x="141"
                    y="24"
                    width="18"
                    height="18"
                    rx="3"
                    fill="#343D35"
                    stroke="#D6B779"
                    strokeWidth="2"
                  />
                  <line
                    x1="143"
                    y1="30"
                    x2="157"
                    y2="30"
                    stroke="#D6B779"
                    strokeWidth="2"
                  />
                </g>
              </g>

              {/* Center Hub */}
              <circle
                cx="150"
                cy="150"
                r="10"
                fill="#FFFFFF"
                stroke="#D6B779"
                strokeWidth="3"
              />
            </svg>
          </div>

          {/* Metrics Row */}
          <div className="w-full grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-xs font-arabic text-[#879087]">زاوية القبلة</div>
              <div className="text-xl font-bold font-mono-nums text-[#343D35] mt-1">
                {qibla.angleDegrees}°
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#DDEBDD]/45 border border-[#A5C9A8]">
              <div className="text-xs font-arabic text-[#2E5A36]">الاتجاه</div>
              <div className="text-base sm:text-lg font-bold font-arabic text-[#213023] mt-1">
                {qibla.cardinalAr}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E7E4DC]">
              <div className="text-xs font-arabic text-[#879087]">المسافة للكعبة</div>
              <div className="text-xl font-bold font-mono-nums text-[#343D35] mt-1">
                {qibla.distanceKm.toLocaleString('ar-SA')} كم
              </div>
            </div>
          </div>
        </div>

        {/* Location & Sensor Fallback Controls */}
        <div className="lg:col-span-5 space-y-6">
          <div className="nour-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#343D35] font-arabic flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#D6B779]" aria-hidden="true" />
              <span>تحديد الموقع</span>
            </h2>

            <div className="p-3.5 rounded-xl bg-[#F3EBDD]/55 text-xs font-arabic text-[#343D35] flex items-center justify-between">
              <span>الموقع الحالي:</span>
              <span className="font-semibold">
                {settings.location.cityName} ({settings.location.latitude.toFixed(2)}°,{' '}
                {settings.location.longitude.toFixed(2)}°)
              </span>
            </div>

            <button
              type="button"
              onClick={handleDetectLocation}
              disabled={locating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl nour-btn-primary text-xs font-arabic font-semibold"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              <span>{locating ? 'جاري تحديد الموقع...' : 'تحديد موقعي بالـ GPS'}</span>
            </button>

            {locationError && (
              <p className="text-xs font-arabic text-rose-700">{locationError}</p>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-arabic text-[#879087]">أو اختر المدينة</span>
              <select
                value={
                  PRESET_CITIES.some((c) => c.cityName === settings.location.cityName)
                    ? settings.location.cityName
                    : 'custom'
                }
                onChange={(e) => {
                  const found = PRESET_CITIES.find((c) => c.cityName === e.target.value);
                  if (found) onUpdateSettings({ ...settings, location: found });
                }}
                className="w-full h-10 px-3 rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] text-sm font-arabic text-[#343D35]"
              >
                {settings.location.source === 'gps' && (
                  <option value="custom">{settings.location.cityName}</option>
                )}
                {PRESET_CITIES.map((c) => (
                  <option key={c.cityName} value={c.cityName}>
                    {c.cityName} – {c.countryName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Fallback when DeviceOrientation is unavailable */}
          <div className="nour-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#343D35] font-arabic flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#2E5A36]" aria-hidden="true" />
                <span>الوضع البديل / المعايرة اليدوية</span>
              </h2>
              {manualNorthOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setManualNorthOffset(0)}
                  className="inline-flex items-center gap-1 text-xs font-arabic text-[#879087] hover:text-[#343D35]"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>إعادة للشمال</span>
                </button>
              )}
            </div>

            {sensorStatus === 'unavailable' || sensorStatus === 'denied' ? (
              <div className="p-3.5 rounded-xl bg-[#F3EBDD]/70 text-xs font-arabic text-[#5E655E] leading-relaxed">
                {sensorStatus === 'denied'
                  ? 'تم رفض إذن حساس البوصلة. تعرض البوصلة الاتجاه بالنسبة للشمال الحقيقي (أعلى الشاشة)، ويمكنك تدوير القرص يدوياً أدناه.'
                  : 'هذا الجهاز أو المتصفح لا يوفر حساس اتجاه مغناطيسي حي. اتجه نحو الشمال الحقيقي (أعلى القرص) لتتوافق الزاوية بدقة، أو حرك الشريط أدناه وفق اتجاهك الحالي.'}
              </div>
            ) : (
              <p className="text-xs font-arabic text-[#6B746B] leading-relaxed">
                في أجهزة الحاسوب المكتبية التي لا تحتوي على مستشعر بوصلة، يشير أعلى القرص إلى الشمال الجغرافي، وتشير الكعبة المشرفة إلى زاوية {qibla.angleDegrees}° باتجاه {qibla.cardinalAr}.
              </p>
            )}

            <label className="block space-y-2">
              <div className="flex items-center justify-between text-xs font-arabic">
                <span className="text-[#879087]">تدوير اتجاه الجهاز يدوياً بالنسبة للشمال</span>
                <span className="font-mono-nums font-semibold text-[#343D35]">
                  {activeNorthHeading}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={activeNorthHeading}
                disabled={sensorStatus === 'listening'}
                onChange={(e) => setManualNorthOffset(Number(e.target.value))}
                className="w-full accent-[#A5C9A8]"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
