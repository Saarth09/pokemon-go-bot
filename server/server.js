// server/server.js
import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import mime from 'mime';
import cors from 'cors';

import { ensureDir } from './utils.js';
import { sampleFrames } from './frameSampler.js';
import { analyzeFrames } from './analysis.js';

const PORT = process.env.PORT || 5050;
const UPLOAD_DIR = path.join(process.cwd(), 'server', 'uploads');

const app = express(); // <-- create app FIRST

// CORS (needed only if front-end calls http://localhost:5050 directly)
app.use(cors({
  origin: 'http://localhost:5173',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.options('*', cors());

ensureDir(UPLOAD_DIR);

app.use(express.json({ limit: '10mb' }));
app.use((req, _res, next) => { console.log(req.method, req.url); next(); });

// Health
app.get('/health', (_req, res) => res.json({ ok: true }));

// Multer storage
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = mime.getExtension(file.mimetype) || 'mp4';
    const name = `vid-${Date.now()}.${ext}`;
    cb(null, name);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 1024 * 1024 * 1024 } // 1GB
});

// Upload route
app.post('/api/upload', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file received' });

    const filePath = req.file.path;
    const base = path.basename(filePath, path.extname(filePath));
    const frameDir = path.join(UPLOAD_DIR, `${base}_frames`);

    const intervalSec = parseFloat(process.env.FRAME_INTERVAL_SEC || '1.0');
    const maxFrames = parseInt(process.env.MAX_FRAMES || '80', 10);

    const frames = await sampleFrames({
      inputVideo: filePath,
      outDir: frameDir,
      intervalSec,
      maxFrames
    });

    if (!frames.length) return res.status(400).json({ error: 'No frames extracted' });

    const data = await analyzeFrames({
      frameFiles: frames,
      modelVision: process.env.MODEL_VISION,
      modelText: process.env.MODEL_TEXT
    });

    res.json({ ok: true, frames: frames.length, report: data });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// (Optional) serve built frontend if you run `web: npm run build`
// app.use(express.static(path.join(process.cwd(), 'web', 'dist')));

// Always-JSON error handler (last)
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: err?.message || 'Internal Server Error' });
});

app.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
