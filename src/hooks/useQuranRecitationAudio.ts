import { useCallback, useEffect, useRef, useState } from 'react';
import type { AlignmentResult, RecognitionProvider } from '../types/quran.ts';

export type RecitationLifecycle =
  | 'idle'
  | 'requesting_mic'
  | 'recording'
  | 'paused'
  | 'processing'
  | 'completed';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface UseQuranRecitationAudioOptions {
  surahId: number;
  startingVerse: number;
  endingVerse: number;
  provider: RecognitionProvider;
  onAlignmentUpdate: (alignment: AlignmentResult) => void;
  onSessionCompleted: (params: {
    alignment: AlignmentResult;
    startTimeMs: number;
    endTimeMs: number;
    durationSeconds: number;
  }) => void;
}

export function useQuranRecitationAudio(options: UseQuranRecitationAudioOptions) {
  const {
    surahId,
    startingVerse,
    endingVerse,
    provider,
    onAlignmentUpdate,
    onSessionCompleted,
  } = options;

  const [lifecycle, setLifecycle] = useState<RecitationLifecycle>('idle');
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [statusNote, setStatusNote] = useState<string>('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioMimeTypeRef = useRef<string>('audio/webm');
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const finalSpeechTranscriptRef = useRef<string>('');
  const interimSpeechTranscriptRef = useRef<string>('');
  const lastAlignedTextRef = useRef<string>('');
  const startTimeMsRef = useRef<number>(0);
  const lifecycleRef = useRef<RecitationLifecycle>('idle');
  const alignTimeoutRef = useRef<number | null>(null);
  const chunkIntervalRef = useRef<number | null>(null);
  const lastSentChunkCountRef = useRef<number>(0);
  const serverTranscriptRef = useRef<string>('');

  useEffect(() => {
    lifecycleRef.current = lifecycle;
  }, [lifecycle]);

  const stopMeterAndStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (chunkIntervalRef.current !== null) {
      window.clearInterval(chunkIntervalRef.current);
      chunkIntervalRef.current = null;
    }
    if (alignTimeoutRef.current !== null) {
      window.clearTimeout(alignTimeoutRef.current);
      alignTimeoutRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      stopMeterAndStream();
    };
  }, [stopMeterAndStream]);

  const alignTranscriptOnServer = useCallback(
    async (transcript: string, isFinal: boolean): Promise<AlignmentResult | null> => {
      try {
        const res = await fetch('/api/recitation/align-transcript', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            surahId,
            startingVerse,
            endingVerse,
            transcript,
            isFinal,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { alignment?: AlignmentResult };
        if (data.alignment) {
          onAlignmentUpdate(data.alignment);
          return data.alignment;
        }
        return null;
      } catch {
        return null;
      }
    },
    [surahId, startingVerse, endingVerse, onAlignmentUpdate]
  );

  const scheduleLiveAlignment = useCallback(
    (combinedText: string) => {
      if (combinedText === lastAlignedTextRef.current) return;
      lastAlignedTextRef.current = combinedText;
      if (alignTimeoutRef.current !== null) {
        window.clearTimeout(alignTimeoutRef.current);
      }
      alignTimeoutRef.current = window.setTimeout(() => {
        void alignTranscriptOnServer(combinedText, false);
      }, 320);
    },
    [alignTranscriptOnServer]
  );

  const startWebSpeechListener = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return false;

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalAdded = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalAdded += ' ' + text;
          } else {
            interim += ' ' + text;
          }
        }
        if (finalAdded.trim()) {
          finalSpeechTranscriptRef.current = [
            finalSpeechTranscriptRef.current,
            finalAdded.trim(),
          ]
            .filter(Boolean)
            .join(' ');
        }
        interimSpeechTranscriptRef.current = interim.trim();
        const fullLive = [
          serverTranscriptRef.current,
          finalSpeechTranscriptRef.current,
          interimSpeechTranscriptRef.current,
        ]
          .filter(Boolean)
          .join(' ')
          .trim();
        setLiveTranscript(fullLive);
        if (fullLive) {
          scheduleLiveAlignment(fullLive);
        }
      };

      rec.onerror = () => {
        // Non-fatal: server MediaRecorder audio still runs continuously
      };

      rec.onend = () => {
        // Auto-restart while actively recording
        if (lifecycleRef.current === 'recording') {
          try {
            rec.start();
          } catch {
            // ignore
          }
        }
      };

      rec.start();
      speechRecRef.current = rec;
      return true;
    } catch {
      return false;
    }
  }, [scheduleLiveAlignment]);

  const startMeterLoop = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      audioContextRef.current = ctx;
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // ignore analyser errors
    }
  }, []);

  const uploadAudioForAlignment = useCallback(
    async (audioBlob: Blob, isFinal: boolean): Promise<{
      transcript: string;
      alignment: AlignmentResult | null;
    }> => {
      const form = new FormData();
      const ext = audioBlob.type.includes('mp4')
        ? 'm4a'
        : audioBlob.type.includes('ogg')
          ? 'ogg'
          : 'webm';
      form.append('audio', audioBlob, `recitation.${ext}`);
      form.append('surahId', String(surahId));
      form.append('startingVerse', String(startingVerse));
      form.append('endingVerse', String(endingVerse));
      form.append('provider', provider);
      form.append('priorTranscript', '');
      form.append('isFinal', String(isFinal));

      const res = await fetch('/api/recitation/process-audio', {
        method: 'POST',
        body: form,
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'تعذر معالجة التسجيل الصوتي.');
      }

      const data = (await res.json()) as {
        transcription: { transcript: string };
        alignment: AlignmentResult;
      };
      return {
        transcript: data.transcription?.transcript ?? '',
        alignment: data.alignment ?? null,
      };
    },
    [surahId, startingVerse, endingVerse, provider]
  );

  const startRecitation = useCallback(async () => {
    setErrorMessage(null);
    setStatusNote('');
    setLifecycle('requesting_mic');
    finalSpeechTranscriptRef.current = '';
    interimSpeechTranscriptRef.current = '';
    serverTranscriptRef.current = '';
    lastAlignedTextRef.current = '';
    lastSentChunkCountRef.current = 0;
    audioChunksRef.current = [];
    setLiveTranscript('');
    setElapsedSeconds(0);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('المتصفح لا يدعم الوصول إلى الميكروفون.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      setMicPermission('granted');
      mediaStreamRef.current = stream;

      const preferredMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const chosenMime =
        preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      audioMimeTypeRef.current = recorder.mimeType || chosenMime || 'audio/webm';
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;

      startMeterLoop(stream);
      startTimeMsRef.current = Date.now();
      setLifecycle('recording');

      timerRef.current = window.setInterval(() => {
        if (lifecycleRef.current === 'recording') {
          setElapsedSeconds((prev) => prev + 1);
        }
      }, 1000);

      const webSpeechStarted = startWebSpeechListener();
      if (!webSpeechStarted || provider !== 'browser-webspeech') {
        setStatusNote('يتم الاستماع ومعالجة الصوت عبر المحرك الصوتي للخادم...');
        // Periodically process full accumulated audio every 6.5s if no live WebSpeech
        chunkIntervalRef.current = window.setInterval(() => {
          if (
            lifecycleRef.current === 'recording' &&
            audioChunksRef.current.length > lastSentChunkCountRef.current
          ) {
            lastSentChunkCountRef.current = audioChunksRef.current.length;
            const snapshotBlob = new Blob(audioChunksRef.current, {
              type: audioMimeTypeRef.current,
            });
            if (snapshotBlob.size > 2000 && !webSpeechStarted) {
              void uploadAudioForAlignment(snapshotBlob, false)
                .then(({ transcript, alignment }) => {
                  if (transcript) {
                    serverTranscriptRef.current = transcript;
                    setLiveTranscript(transcript);
                  }
                  if (alignment) onAlignmentUpdate(alignment);
                })
                .catch(() => {});
            }
          }
        }, 6500);
      } else {
        setStatusNote('التتبع الفوري نشط — اقرأ بتأنٍ ووضوح.');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'تم رفض إذن الميكروفون أو تعذر تشغيله.';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')) {
        setMicPermission('denied');
        setErrorMessage('يرجى السماح بالوصول إلى الميكروفون من إعدادات المتصفح لبدء التسميع.');
      } else {
        setErrorMessage(msg);
      }
      stopMeterAndStream();
      setLifecycle('idle');
    }
  }, [
    provider,
    startMeterLoop,
    startWebSpeechListener,
    stopMeterAndStream,
    uploadAudioForAlignment,
    onAlignmentUpdate,
  ]);

  const pauseRecitation = useCallback(() => {
    if (lifecycle !== 'recording') return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    setLifecycle('paused');
    setStatusNote('التسميع متوقف مؤقتاً.');
  }, [lifecycle]);

  const resumeRecitation = useCallback(() => {
    if (lifecycle !== 'paused') return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
    }
    setLifecycle('recording');
    startWebSpeechListener();
    setStatusNote('تم استئناف التسميع.');
  }, [lifecycle, startWebSpeechListener]);

  const stopRecitation = useCallback(async () => {
    if (lifecycle !== 'recording' && lifecycle !== 'paused') return;
    setLifecycle('processing');
    setStatusNote('جاري مطابقة التلاوة مع النص القرآني الموثق وحساب النتيجة...');

    const endTimeMs = Date.now();
    const durationSeconds = Math.max(1, elapsedSeconds);

    // Wait for MediaRecorder to flush final dataavailable chunk
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        try {
          recorder.stop();
        } catch {
          resolve();
        }
      });
    }

    stopMeterAndStream();

    const fullBlob = new Blob(audioChunksRef.current, {
      type: audioMimeTypeRef.current,
    });
    const speechTranscript = [
      finalSpeechTranscriptRef.current,
      interimSpeechTranscriptRef.current,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    try {
      let finalAlignment: AlignmentResult | null = null;

      if (provider !== 'browser-webspeech' && fullBlob.size > 1500) {
        try {
          const result = await uploadAudioForAlignment(fullBlob, true);
          if (result.transcript.trim()) {
            setLiveTranscript(result.transcript);
            finalAlignment = result.alignment;
          }
        } catch (audioErr) {
          // If server ASR fails (e.g. missing key) and we have browser speech transcript, fall back cleanly
          if (!speechTranscript) {
            throw audioErr;
          }
        }
      }

      if (!finalAlignment) {
        finalAlignment = await alignTranscriptOnServer(
          speechTranscript || serverTranscriptRef.current,
          true
        );
      }

      if (finalAlignment) {
        setLifecycle('completed');
        setStatusNote('تم إتمام التقييم وحفظ الجلسة.');
        onSessionCompleted({
          alignment: finalAlignment,
          startTimeMs: startTimeMsRef.current || endTimeMs - durationSeconds * 1000,
          endTimeMs,
          durationSeconds,
        });
      } else {
        throw new Error('تعذر مطابقة التلاوة. تأكد من الاتصال بالخادم.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة التسميع.'
      );
      setLifecycle('idle');
    }
  }, [
    lifecycle,
    elapsedSeconds,
    provider,
    stopMeterAndStream,
    uploadAudioForAlignment,
    alignTranscriptOnServer,
    onSessionCompleted,
  ]);

  const resetRecitation = useCallback(() => {
    stopMeterAndStream();
    audioChunksRef.current = [];
    finalSpeechTranscriptRef.current = '';
    interimSpeechTranscriptRef.current = '';
    serverTranscriptRef.current = '';
    setLiveTranscript('');
    setElapsedSeconds(0);
    setErrorMessage(null);
    setStatusNote('');
    setLifecycle('idle');
  }, [stopMeterAndStream]);

  // Allow testing alignment directly with manual/pasted Arabic recitation text (accessibility & fallback)
  const evaluateTextFallback = useCallback(
    async (text: string) => {
      setErrorMessage(null);
      setLifecycle('processing');
      const now = Date.now();
      const alignment = await alignTranscriptOnServer(text, true);
      if (alignment) {
        setLiveTranscript(text);
        setLifecycle('completed');
        onSessionCompleted({
          alignment,
          startTimeMs: now - 15000,
          endTimeMs: now,
          durationSeconds: 15,
        });
      } else {
        setErrorMessage('تعذر تقييم النص المدخل.');
        setLifecycle('idle');
      }
    },
    [alignTranscriptOnServer, onSessionCompleted]
  );

  return {
    lifecycle,
    micPermission,
    errorMessage,
    audioLevel,
    elapsedSeconds,
    liveTranscript,
    statusNote,
    startRecitation,
    pauseRecitation,
    resumeRecitation,
    stopRecitation,
    resetRecitation,
    evaluateTextFallback,
  };
}
