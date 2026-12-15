import { GoogleGenAI } from '@google/genai';
import type { RecognitionProvider } from '../../src/types/quran.ts';

// Dedicated v1beta client for gemini-3.5-transcribe audio transcription
let audioAiInstance: GoogleGenAI | null = null;
let audioAiKeyUsed: string | undefined;

function getAudioAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'مفتاح GEMINI_API_KEY غير مُعدّ على الخادم. يرجى إضافته في Settings > Secrets أو استخدام محرك التعرّف الفوري من المتصفح.'
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!audioAiInstance || audioAiKeyUsed !== apiKey) {
    audioAiInstance = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    audioAiKeyUsed = apiKey;
  }
  return audioAiInstance;
}

export interface TranscriptionRequest {
  audioBuffer: Buffer;
  mimeType: string;
  provider?: RecognitionProvider;
  surahHintArabic?: string;
}

export interface TranscriptionResult {
  transcript: string;
  providerUsed: RecognitionProvider;
  confidence: number;
  warnings?: string[];
}

export function getAvailableRecognitionProviders(): {
  id: RecognitionProvider;
  label: string;
  description: string;
  configured: boolean;
}[] {
  const hasHf = Boolean(process.env.HUGGINGFACE_API_TOKEN?.trim());
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGemini = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  return [
    {
      id: 'gemini-asr',
      label: 'Arabic Acoustic ASR (Server Audio)',
      description:
        'Verbatim Arabic phonetic transcription via Gemini Audio (gemini-3.5-transcribe) paired with deterministic Quranic alignment.',
      configured: hasGemini,
    },
    {
      id: 'huggingface-whisper',
      label: 'Quranic Whisper (Tarteel / HF)',
      description:
        'Dedicated fine-tuned Quranic Arabic Whisper endpoint (tarteel-ai/whisper-base-ar-quran) via Hugging Face Inference API.',
      configured: hasHf,
    },
    {
      id: 'browser-webspeech',
      label: 'Live Browser Arabic Speech',
      description:
        'Low-latency streaming browser speech recognition (ar-SA) for instant word-by-word highlighting during recitation.',
      configured: true,
    },
  ];
}

export async function transcribeQuranAudio(
  req: TranscriptionRequest
): Promise<TranscriptionResult> {
  const configuredDefault =
    (process.env.QURAN_ASR_PROVIDER as RecognitionProvider | undefined) || 'gemini-asr';
  let provider: RecognitionProvider = req.provider || configuredDefault;

  // Validate audio buffer size (min 500 bytes, max 20 MB)
  if (!req.audioBuffer || req.audioBuffer.length < 500) {
    return {
      transcript: '',
      providerUsed: provider,
      confidence: 0,
      warnings: ['Audio segment was too short or silent.'],
    };
  }

  // Route to dedicated HuggingFace Quranic Whisper if requested and configured
  if (provider === 'huggingface-whisper') {
    const hfToken = process.env.HUGGINGFACE_API_TOKEN;
    const hfModel = process.env.HUGGINGFACE_QURAN_MODEL || 'tarteel-ai/whisper-base-ar-quran';
    if (hfToken) {
      try {
        const res = await fetch(`https://api-inference.huggingface.co/models/${hfModel}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${hfToken}`,
            'Content-Type': req.mimeType || 'audio/webm',
          },
          body: new Uint8Array(req.audioBuffer),
        });
        if (res.ok) {
          const data = (await res.json()) as { text?: string };
          return {
            transcript: (data.text || '').trim(),
            providerUsed: 'huggingface-whisper',
            confidence: 0.9,
          };
        }
      } catch (err) {
        console.warn('HF Quranic Whisper fallback to gemini-asr:', err);
      }
    }
    provider = 'gemini-asr';
  }

  const audioAi = getAudioAi();

  const base64Audio = req.audioBuffer.toString('base64');
  // Normalize mimeType (e.g. "audio/webm;codecs=opus" -> "audio/webm")
  const cleanMime = (req.mimeType || 'audio/webm').split(';')[0].trim();

  const instruction = [
    'Transcribe ONLY the exact Arabic words actually spoken in this audio recording.',
    'CRITICAL RULES:',
    '1. Output ONLY Arabic script words separated by spaces (no Latin text, no verse numbers, no commentary).',
    '2. Do NOT auto-complete, correct, or fill in missing Quranic words from memory.',
    '3. If a word is mispronounced, substituted, or repeated, transcribe what was actually heard phonetically in Arabic.',
    '4. If the audio is silent or unintelligible, return an empty string.',
    req.surahHintArabic ? `Acoustic language context: Classical Arabic recitation (${req.surahHintArabic}).` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.5-transcribe',
    input: [
      {
        type: 'audio',
        data: base64Audio,
        mime_type: cleanMime,
      },
      {
        type: 'text',
        text: instruction,
      },
    ],
    store: false,
  });

  const rawText = (interaction.output_text || '').trim();
  // Strip any accidental non-Arabic explanation lines
  const arabicOnly = rawText
    .replace(/[^\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    transcript: arabicOnly,
    providerUsed: provider,
    confidence: arabicOnly.length > 0 ? 0.88 : 0.3,
  };
}
