import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  ADHKAR_CATEGORIES,
  VERIFIED_ADHKAR,
} from './server/data/adhkar_verified.ts';
import {
  getDailyIslamicContent,
  ISLAMIC_OCCASIONS,
} from './server/data/daily_islamic_content.ts';
import { alignRecitationToVerses } from './server/services/quranAlignmentEngine.ts';
import {
  getSurahById,
  getSurahList,
  getVerseRange,
} from './server/services/quranRepository.ts';
import { askRafiqAssistant } from './server/services/rafiqAssistantService.ts';
import {
  getAvailableRecognitionProviders,
  transcribeQuranAudio,
} from './server/services/speechRecognitionService.ts';
import type { RecognitionProvider } from './src/types/quran.ts';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB max per audio upload
  },
  fileFilter: (_req, file, cb) => {
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!baseMime || ALLOWED_AUDIO_MIMES.has(baseMime) || baseMime.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format. Please record or upload a valid audio file.'));
    }
  },
});

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  // Health & available ASR providers
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      providers: getAvailableRecognitionProviders(),
    });
  });

  // Verified Islamic datasets (read-only, non-LLM)
  app.get('/api/adhkar', (_req, res) => {
    res.json({
      categories: ADHKAR_CATEGORIES,
      items: VERIFIED_ADHKAR,
    });
  });

  app.get('/api/islamic/daily', (_req, res) => {
    res.json({
      daily: getDailyIslamicContent(new Date()),
    });
  });

  app.get('/api/islamic/events', (_req, res) => {
    res.json({
      events: ISLAMIC_OCCASIONS,
    });
  });

  // Verified Quran endpoints (read-only)
  app.get('/api/quran/surahs', (_req, res) => {
    res.json({ surahs: getSurahList() });
  });

  app.get('/api/quran/surah/:id', (req, res) => {
    const surahId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) {
      res.status(400).json({ error: 'Invalid surah ID. Must be between 1 and 114.' });
      return;
    }
    const surah = getSurahById(surahId);
    if (!surah) {
      res.status(404).json({ error: 'Surah not found.' });
      return;
    }
    res.json({ surah });
  });

  // Deterministic alignment of transcript against verified Quranic text
  app.post('/api/recitation/align-transcript', (req, res) => {
    try {
      const { surahId, startingVerse, endingVerse, transcript, isFinal } = req.body ?? {};
      const sid = Number(surahId);
      const sVerse = Number(startingVerse);
      const eVerse = Number(endingVerse);

      if (!Number.isInteger(sid) || sid < 1 || sid > 114) {
        res.status(400).json({ error: 'Valid surahId (1-114) is required.' });
        return;
      }
      if (typeof transcript !== 'string' || transcript.length > 15000) {
        res.status(400).json({ error: 'Invalid transcript payload.' });
        return;
      }

      const range = getVerseRange(
        sid,
        Number.isInteger(sVerse) ? sVerse : 1,
        Number.isInteger(eVerse) ? eVerse : 7
      );
      if (!range) {
        res.status(404).json({ error: 'Surah or verse range not found.' });
        return;
      }

      const alignment = alignRecitationToVerses({
        surah: range.surah,
        verses: range.verses,
        recognizedTranscript: transcript,
        isFinalSessionEvaluation: Boolean(isFinal),
      });

      res.json({ alignment });
    } catch (err) {
      console.error('Alignment error:', err);
      res.status(500).json({ error: 'Failed to align recitation transcript.' });
    }
  });

  // Audio upload -> ASR Transcription -> Deterministic Quranic Alignment
  app.post('/api/recitation/process-audio', upload.single('audio'), async (req, res) => {
    try {
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({ error: 'No audio recording was received.' });
        return;
      }

      const surahId = Number.parseInt(String(req.body?.surahId ?? ''), 10);
      const startingVerse = Number.parseInt(String(req.body?.startingVerse ?? '1'), 10);
      const endingVerse = Number.parseInt(String(req.body?.endingVerse ?? '7'), 10);
      const provider = String(req.body?.provider ?? 'gemini-asr') as RecognitionProvider;
      const priorTranscript =
        typeof req.body?.priorTranscript === 'string' ? req.body.priorTranscript.slice(0, 10000) : '';
      const isFinal = String(req.body?.isFinal ?? 'false') === 'true';

      if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) {
        res.status(400).json({ error: 'Valid surahId (1-114) is required.' });
        return;
      }

      const range = getVerseRange(
        surahId,
        Number.isInteger(startingVerse) ? startingVerse : 1,
        Number.isInteger(endingVerse) ? endingVerse : 7
      );
      if (!range) {
        res.status(404).json({ error: 'Surah not found.' });
        return;
      }

      const transcription = await transcribeQuranAudio({
        audioBuffer: file.buffer,
        mimeType: file.mimetype || 'audio/webm',
        provider,
        surahHintArabic: range.surah.name,
      });

      const combinedTranscript = [priorTranscript.trim(), transcription.transcript.trim()]
        .filter(Boolean)
        .join(' ');

      const alignment = alignRecitationToVerses({
        surah: range.surah,
        verses: range.verses,
        recognizedTranscript: combinedTranscript,
        isFinalSessionEvaluation: isFinal,
      });

      res.json({
        transcription,
        combinedTranscript,
        alignment,
      });
    } catch (err) {
      const statusCode = (err as Error & { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'Audio processing failed.';
      if (statusCode >= 500) console.error('Audio processing error:', err);
      res.status(statusCode).json({ error: message });
    }
  });

  // Rafiq Al-Quran AI Assistant endpoint (grounded in actual user Firestore data)
  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const { message, history, userContext } = req.body ?? {};
      if (typeof message !== 'string' || !message.trim() || message.length > 4000) {
        res.status(400).json({ error: 'Please provide a valid question.' });
        return;
      }

      const reply = await askRafiqAssistant({
        message: message.trim(),
        history: Array.isArray(history) ? history : [],
        userContext: userContext && typeof userContext === 'object' ? userContext : {},
      });

      res.json({ reply });
    } catch (err) {
      const statusCode = (err as Error & { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'Assistant request failed.';
      if (statusCode >= 500) console.error('Rafiq assistant error:', err);
      res.status(statusCode).json({ error: message });
    }
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Quran Recitation server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
