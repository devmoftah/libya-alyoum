// Many photos under one transparent frame. Same measurements as the phone app (lib/batch.dart).
import { clampFrame } from './useFraming.js';
import { fileName } from './platform.js';
import { loadPhoto } from './post.js';

const BASE = import.meta.env.BASE_URL;
export const frames = [
  { id: 'square', name: 'مربع', w: 2000, h: 2000 },
  { id: 'wide', name: 'مستطيل', w: 1920, h: 1080 },
];
export const START = { z: 1, x: 0, y: 0 };
export const frameUrl = f => `${BASE}frames/${f.id}.png`;

const cache = {};
export const loadFrame = f => cache[f.id] ||= (async () => { const i = new Image(); i.src = frameUrl(f); await i.decode(); return i; })().catch(e => { delete cache[f.id]; throw e; });

const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width: Math.round(width), height: Math.round(height) });
/** iPhones give a page little room for canvases: hand it back at once. */
export const free = c => { if (c) c.width = c.height = 0; };

const cover = (photo, f, fr) => {
  const s = Math.max(f.w / photo.width, f.h / photo.height) * fr.z, w = photo.width * s, h = photo.height * s;
  return [(f.w - w) / 2 + fr.x, (f.h - h) / 2 + fr.y, w, h];
};

/** A blurred copy of the photo that covers the frame (Safari has no canvas blur, so it is done by hand on a tiny copy). */
function backdrop(photo, f) {
  const k = 128 / f.w, W = 128, H = Math.round(f.h * k), c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true });
  const [l, t, w, h] = cover(photo, f, { z: 1.15, x: 0, y: 0 });
  x.imageSmoothingQuality = 'high';
  x.drawImage(photo, l * k, t * k, w * k, h * k);
  const im = x.getImageData(0, 0, W, H), r = Math.max(1, Math.round(H / 40));
  let a = im.data, b = new Uint8ClampedArray(a.length);
  const pass = (n, m, step, line) => {                 // box blur along one direction
    for (let j = 0; j < m; j++) for (let ch = 0; ch < 3; ch++) {
      const at = i => a[j * line + Math.max(0, Math.min(n - 1, i)) * step + ch];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) { b[j * line + i * step + ch] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
    for (let i = 3; i < a.length; i += 4) b[i] = 255;
    [a, b] = [b, a];
  };
  for (let i = 0; i < 3; i++) { pass(W, H, 4, W * 4); pass(H, W, W * 4, 4); }
  x.putImageData(new ImageData(a, W, H), 0, 0);
  return c;
}

/** Paints one result; `size` is the width of the canvas it goes to. */
export function drawBatch(c, { photo, overlay, f, frame, whole }, size = f.w) {
  c.save();
  c.setTransform(size / f.w, 0, 0, size / f.w, 0, 0);
  c.fillStyle = '#000'; c.fillRect(0, 0, f.w, f.h);
  c.imageSmoothingQuality = 'high';
  if (whole) {
    const s = Math.min(f.w / photo.width, f.h / photo.height), w = photo.width * s, h = photo.height * s;
    if (w < f.w - 1 || h < f.h - 1) {
      const back = backdrop(photo, f);
      c.drawImage(back, 0, 0, f.w, f.h);
      free(back);
      c.fillStyle = '#00000059'; c.fillRect(0, 0, f.w, f.h);
    }
    c.drawImage(photo, (f.w - w) / 2, (f.h - h) / 2, w, h);
  } else c.drawImage(photo, ...cover(photo, f, clampFrame(frame, photo.width, photo.height, f.w, f.h)));
  if (overlay) c.drawImage(overlay, 0, 0, f.w, f.h);
  c.restore();
}

/** Makes every photo a full-size JPEG, one at a time so memory stays low. */
export async function renderBatch(items, f, { onProgress, cancelled }) {
  const overlay = await loadFrame(f), stamp = fileName('', 'jpg').slice(0, -4), files = [];
  let failed = 0;
  for (const [i, item] of items.entries()) {
    if (cancelled()) return null;
    let photo = null;
    const c = canvas(f.w, f.h);
    try {
      photo = await loadPhoto(item.file);
      drawBatch(c.getContext('2d', { alpha: false }), { photo, overlay, f, frame: item.frame, whole: item.whole });
      const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .94));
      if (!blob) throw new Error('jpeg');
      files.push(new File([blob], `${stamp}-${String(i + 1).padStart(3, '0')}.jpg`, { type: 'image/jpeg' }));
    } catch (e) { console.error(e); failed++; }        // an unreadable photo does not stop the others
    free(photo); free(c);
    onProgress(i + 1);
  }
  return cancelled() ? null : { files, failed };
}
