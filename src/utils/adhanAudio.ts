/**
 * Clean browser-safe Adhan & Prayer Reminder audio controller.
 * Uses Web Audio API chimes + Web Speech API Arabic Takbir/Adhan phrases
 * without relying on fragile external MP3 URLs.
 */

let activeCtx: AudioContext | null = null;
let stopTimerId: number | null = null;

export function stopAdhanCall(onEnd?: () => void): void {
  if (stopTimerId !== null) {
    globalThis.clearTimeout(stopTimerId);
    stopTimerId = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (activeCtx) {
    try {
      void activeCtx.close();
    } catch {
      // ignore
    }
    activeCtx = null;
  }
  if (onEnd) onEnd();
}

export function playReminderChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const notes = [523.25, 659.25, 783.99]; // calm soft triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  } catch {
    // autoplay policy may block audio if user hasn't interacted yet
  }
}

export function playAdhanCall(
  prayerNameAr?: string,
  onFinished?: () => void
): void {
  stopAdhanCall();
  playReminderChime();

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const adhanPhrases = [
      'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ.',
      'أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ.',
      'أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللَّهِ.',
      'حَيَّ عَلَى الصَّلَاةِ، حَيَّ عَلَى الْفَلَاحِ.',
      prayerNameAr
        ? `حان الآن موعد صلاة ${prayerNameAr}. اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ.`
        : 'اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ.',
    ].join(' ');

    const utter = new SpeechSynthesisUtterance(adhanPhrases);
    utter.lang = 'ar-SA';
    utter.rate = 0.78;
    utter.onend = () => {
      if (onFinished) onFinished();
    };
    utter.onerror = () => {
      if (onFinished) onFinished();
    };
    window.speechSynthesis.speak(utter);

    // Safety fallback timer in case speechSynthesis onend doesn't fire
    stopTimerId = globalThis.setTimeout(() => {
      if (onFinished) onFinished();
    }, 26000) as unknown as number;
  } else {
    stopTimerId = globalThis.setTimeout(() => {
      if (onFinished) onFinished();
    }, 2000) as unknown as number;
  }
}
