// Photo posts (1080×1350): the picked photo under one of the channel's transparent templates,
// with the news written inside the card. Same measurements and rules as the Android app (lib/post.dart).
import { drawBackdrop } from './backdrop.js';
import { OPEN, PH, PW } from './postSize.js';
import { drawSecond, drawSecondShadow } from './second.js';
import { clampFrame } from './useFraming.js';

const BASE = import.meta.env.BASE_URL;
export { PH, PW };

// Framing of the photo: zoom, and offset of its centre from the centre of the post.
export const FILL = { z: 1, x: 0, y: 0 };             // the photo covers the post, its edges may be cut
export const WHOLE = { z: 1, x: 0, y: (OPEN - PH) / 2 };   // all of the photo, above the card, over a blurred copy
export const clampPhoto = (photo, f, whole) => whole
  ? { z: Math.min(4, Math.max(1, f.z)), x: Math.min(PW / 2, Math.max(-PW / 2, f.x)), y: Math.min(PH / 2, Math.max(-PH / 2, f.y)) }
  : clampFrame(f, photo.width, photo.height, PW, PH);

const area = (l, t, r, b) => ({ l, t, w: r - l, h: b - t });
const card = area(130, 742, 950, 1218);
// photo: false = a full background with no photo under it; text: false = a ready picture, nothing is written on it
const base = { photo: true, text: true, maxFont: 68, lineHeight: 1.62, area: card };
export const templates = [
  { ...base, id: 'news', name: 'أخبار', swatch: '#ED1C24', area: area(130, 768, 950, 1218) },
  { ...base, id: 'world', name: 'أخبار العالم', swatch: '#434CA0' },
  { ...base, id: 'weather', name: 'طقس', swatch: '#49C3CF' },
  { ...base, id: 'sports', name: 'رياضة', swatch: '#37B554' },
  { ...base, id: 'breaking', name: 'عاجل', swatch: '#D91517', area: area(130, 786, 950, 1218) },
  { ...base, id: 'breaking_full', name: 'عاجل بدون صورة', swatch: '#B5141B', area: area(110, 250, 970, 1120), photo: false, maxFont: 100, lineHeight: 1.5 },
  { ...base, id: 'breaking_only', name: 'عاجل بدون نص', swatch: '#8E1218', photo: false, text: false },
];
export const thumb = t => `${BASE}posts/thumbs/${t.id}.jpg`;

const cache = {};
export function loadTemplate(t) {
  return cache[t.id] ||= new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => { delete cache[t.id]; no(new Error('template')); };
    i.src = `${BASE}posts/${t.id}.png`;
  });
}
let fonts = null;
export const loadFonts = () => fonts ||= Promise.all([['PostLight', 'somar-300'], ['PostBold', 'somar-700']].map(async ([n, f]) => {
  const ff = new FontFace(n, `url(${BASE}fonts/${f}.woff2)`);
  await ff.load();
  document.fonts.add(ff);
})).catch(e => { fonts = null; throw e; });

/** Reads the picked photo upright, never larger than a sharp post needs at 4× zoom. */
export async function loadPhoto(file, most = 3000) {
  const url = URL.createObjectURL(file);
  try {
    const i = new Image();
    i.src = url;
    await i.decode();
    const k = Math.min(1, most / Math.max(i.naturalWidth, i.naturalHeight));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) });
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(i, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

// ---------- text: bold words, then the rest in light, justified with kashida ----------
export const TATWEEL = 'ـ';
const JOINS_NEXT = 'بتثجحخسشصضطظعغفقكلمنهيئىـ';
const JOINS_PREV = 'ابتثجحخدذرزسشصضطظعغفقكلمنهويئىةأإآؤـ';
const ALEFS = 'اأإآ';
const HARAKAT = '\u064b\u064c\u064d\u064e\u064f\u0650\u0651\u0652\u0670';

/** Positions inside a word where a kashida can go, best (last join) first. */
export function kashidaPoints(w) {
  const pts = [];
  for (let i = 0; i < w.length - 1; i++) {
    const a = w[i], b = w[i + 1];
    if (!JOINS_NEXT.includes(a) || !JOINS_PREV.includes(b) || HARAKAT.includes(b)) continue;
    if (a === 'ل' && ALEFS.includes(b)) continue;          // keep the lam-alef ligature
    pts.push(i + 1);
  }
  return pts.reverse();
}

const mctx = document.createElement('canvas').getContext('2d');
const font = (fs, bold) => `${fs}px ${bold ? 'PostBold' : 'PostLight'}`;
/** A line as runs of one weight, in reading order. */
function runs(ws, texts) {
  const out = [];
  ws.forEach((w, i) => {
    const s = (i ? ' ' : '') + texts[i], last = out[out.length - 1];
    if (last && last.bold === w.bold) last.text += s; else out.push({ bold: w.bold, text: s });
  });
  return out;
}
function line(ws, texts, fs) {
  const rs = runs(ws, texts);
  let width = 0;
  for (const r of rs) { mctx.direction = 'rtl'; mctx.font = font(fs, r.bold); r.w = mctx.measureText(r.text).width; width += r.w; }
  return { runs: rs, width };
}
function words(bold, rest) {
  const out = [];
  const add = (s, b) => {
    for (const para of s.trim().split('\n')) {
      const ws = para.split(/\s+/).filter(Boolean);
      for (const w of ws) out.push({ text: w, bold: b, brk: false });
      if (ws.length) out[out.length - 1].brk = true;
    }
    if (out.length) out[out.length - 1].brk = false;
  };
  add(bold, true); add(rest, false);
  return out;
}
const raw = ws => ws.map(w => w.text);
function wrap(ws, fs, maxW) {
  const lines = [];
  let cur = [];
  for (const w of ws) {
    const cand = [...cur, w];
    if (!cur.length || line(cand, raw(cand), fs).width <= maxW) cur = cand; else { lines.push(cur); cur = [w]; }
    if (line([w], [w.text], fs).width > maxW) return null;
    if (w.brk) { lines.push(cur); cur = []; }
  }
  if (cur.length) lines.push(cur);
  return lines;
}
function justifyLine(ws, fs, target) {
  const texts = raw(ws);
  let best = line(ws, texts, fs);
  if (best.width >= target) return best;
  // each word's best point first, then the next ones, round after round
  const per = ws.map(w => kashidaPoints(w.text)), pts = [];
  for (let r = 0; r < Math.max(0, ...per.map(p => p.length)); r++) per.forEach((p, i) => { if (r < p.length) pts.push([i, p[r]]); });
  if (!pts.length) return best;
  const counts = pts.map(() => 0);
  const build = i => {
    let s = '';
    for (let j = 0; j < ws[i].text.length; j++) {
      const k = pts.findIndex(p => p[0] === i && p[1] === j);
      if (k >= 0) s += TATWEEL.repeat(counts[k]);
      s += ws[i].text[j];
    }
    return s;
  };
  let k = 0, stalls = 0;
  while (stalls < pts.length) {
    if (counts[k] >= 12) stalls++;                         // at most this many at one point
    else {
      counts[k]++;
      const w = pts[k][0];
      texts[w] = build(w);
      const next = line(ws, texts, fs);
      if (next.width > target) { counts[k]--; texts[w] = build(w); stalls++; } else { best = next; stalls = 0; }
    }
    k = (k + 1) % pts.length;
  }
  return best;
}

const layouts = new Map();
export function layoutText(t, bold, rest, justify) {
  const key = [t.id, justify, bold, rest].join('|');
  const hit = layouts.get(key);
  if (hit) return hit;
  const ws = words(bold, rest), { w, h } = t.area;
  let lines = null, fs = t.maxFont;
  for (; fs >= t.maxFont * .5; fs -= 2) {
    // with kashida, break a little short so each line has room to be stretched, like the designs
    lines = wrap(ws, fs, justify ? w * .86 : w);
    if (lines && lines.length * fs * t.lineHeight <= h) break;
  }
  fs = Math.max(fs, t.maxFont * .5);
  lines ??= [ws];
  const out = lines.map((l, i) => {
    const natural = line(l, raw(l), fs);
    if (!justify) return natural;
    // the last line (and one ended by Enter) is stretched less, so a short one never looks torn apart
    const last = i === lines.length - 1 || l[l.length - 1].brk;
    return justifyLine(l, fs, last ? Math.min(w, natural.width * 1.6) : w);
  });
  const res = { lines: out, fs, pitch: fs * t.lineHeight, over: out.length * fs * t.lineHeight > h || out.some(l => l.width > w + 1) };
  if (layouts.size > 40) layouts.clear();
  layouts.set(key, res);
  return res;
}

/** Draws one post in output pixels. */
export function drawPost(c, { t, template, photo, frame, whole, second, bold, rest, justify }) {
  c.save();
  c.fillStyle = '#0B0F14'; c.fillRect(0, 0, PW, PH);
  c.imageSmoothingQuality = 'high';
  if (photo && t.photo) {
    if (whole) drawBackdrop(c, photo, PW, PH);
    const fit = whole ? Math.min(PW / photo.width, OPEN / photo.height) : Math.max(PW / photo.width, PH / photo.height);
    const s = fit * frame.z, w = photo.width * s, h = photo.height * s;
    c.drawImage(photo, (PW - w) / 2 + frame.x, (PH - h) / 2 + frame.y, w, h);
  }
  const two = second && photo && t.photo && template;
  if (two) drawSecondShadow(c, second);
  if (template) c.drawImage(template, 0, 0, PW, PH);
  if (two) drawSecond(c, second, template);
  if (t.text && (bold.trim() || rest.trim())) {
    const { lines, fs, pitch } = layoutText(t, bold, rest, justify);
    c.fillStyle = '#fff'; c.direction = 'rtl'; c.textAlign = 'right'; c.textBaseline = 'alphabetic';
    let y = t.area.t + t.area.h / 2 - lines.length * pitch / 2 + pitch * (1126 / 1626);   // Somar's ascent share of a line
    for (const l of lines) {
      let x = t.area.l + (t.area.w + l.width) / 2;
      for (const r of l.runs) { c.font = font(fs, r.bold); c.fillText(r.text, x, y); x -= r.w; }
      y += pitch;
    }
  }
  c.restore();
}

export async function renderPost(o) {
  const c = Object.assign(document.createElement('canvas'), { width: PW, height: PH });
  drawPost(c.getContext('2d'), o);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('png');
  return blob;
}
