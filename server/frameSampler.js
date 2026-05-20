import fs from 'fs';
import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import { ensureDir, cleanDir } from './utils.js';

// NEW: wire in local binaries
import ffmpegBin from '@ffmpeg-installer/ffmpeg';
import ffprobeBin from '@ffprobe-installer/ffprobe';
ffmpeg.setFfmpegPath(ffmpegBin.path);
ffmpeg.setFfprobePath(ffprobeBin.path);

export function sampleFrames({ inputVideo, outDir, intervalSec = 1.0, maxFrames = 80 }) {
  ensureDir(outDir);
  cleanDir(outDir);

  return new Promise((resolve, reject) => {
    const pattern = path.join(outDir, 'frame-%05d.jpg');
    const fps = intervalSec > 0 ? (1 / intervalSec) : 1;

    ffmpeg(inputVideo)
      .outputOptions([
            `-vf fps=${fps},scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease`,
            '-qscale:v 3'
        ])
      .on('end', () => {
        const files = fs.readdirSync(outDir)
          .filter(f => f.endsWith('.jpg'))
          .sort()
          .slice(0, maxFrames)
          .map(f => path.join(outDir, f));
        resolve(files);
      })
      .on('error', reject)
      .save(pattern);
  });
}
