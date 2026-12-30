// The channel's video template: draws every frame and renders the MP4 on the phone itself.
// The drawing part is the same code as the Android app's engine (assets/web/engine.html).
import * as MB from 'mediabunny';
import { BlobTarget } from './blobTarget.js';
import { decodeWithoutWebCodecs, ensureAac } from './audioFallback.js';
import { isIOS } from './platform.js';
import { drawStrap, layoutStrap, picture, reel } from './programs.js';

const BASE = import.meta.env.BASE_URL;

// ---------- template (from the After Effects project «فيديو النهائي») ----------
const W = 1080, H = 1920, FPS = 30;    // Reels, 9:16; every position below is in this space, whatever size is exported
let tpl = reel;                        // the template in use: this one, or a program's (programs.js)
const TOP = 160;                       // the design was made at 1080×1600: it sits in the middle, clear of the Reels buttons
const QUALITY = {
  high:{k:1,   br:16e6},                // 16 Mbps keeps the small logo and text edges clean
  fast:{k:2/3, br:7.5e6}                // same shape, less than half the pixels
};
/** Size of the finished video. */
export const outSize = (t, quality) => ({w: Math.round(t.W * QUALITY[quality].k), h: Math.round(t.H * QUALITY[quality].k)});
const OUTRO_LEAD = 0.9667;      // outro starts this many seconds before the clip ends
const OUTRO_LEN = 5.0333;       // intro-socialmedia length
const OUTRO_FADE = 0.5;         // opacity 0 -> 100 %
const LOGO = {frames:105, fps:24, cols:8, w:216, h:54, x:759, y:TOP + 203, period:13.933};   // whole pixels: no resampling blur
const SOCIAL = {x:361, y:TOP + 1396, w:393, h:32};
const FONTS = {
  head:{family:'LTHead', file:'somar-500.woff2'},   // Somar Medium in the AE file
  sub: {family:'LTSub',  file:'somar-700.woff2'},   // Somar Bold in the AE file
  strap:{family:'Strap', file:'somar-700.woff2'}    // the programs' PSD files use Speda Bold
};
const LT = {
  head:{F:72, cx:530, cy:TOP + 1164, k:1.5, S:0.359, c3:'#d31717', c4:'#890b0b', font:'head'},
  sub: {F:58, cx:531, cy:TOP + 1295, k:1.72, S:0.269, c3:'#050a78', c4:'#006cff', font:'sub'}
};


// ---------- easing taken from the keyframe influences ----------
function bez(x1, y1, x2, y2){
  return t => {
    if (t <= 0) return 0; if (t >= 1) return 1;
    let lo = 0, hi = 1, u = t;
    for (let i = 0; i < 22; i++){ u = (lo + hi) / 2; const x = 3*(1-u)*(1-u)*u*x1 + 3*(1-u)*u*u*x2 + u*u*u; if (x < t) lo = u; else hi = u; }
    return 3*(1-u)*(1-u)*u*y1 + 3*(1-u)*u*u*y2 + u*u*u;
  };
}
const eG = bez(.333, 0, .275, 1), eR = bez(.167, 0, .333, 1), eT = bez(.333, .467, 0, 1);
const seg = (L, a, b, v0, v1, e) => L <= a ? v0 : L >= b ? v1 : v0 + (v1 - v0) * e((L - a) / (b - a));

// local animation time of each lower third (AE: LowerThird_31 forward then reversed; LowerThird_30 time-remapped by markers in/out)
const headL = t => t < 0.0667 ? null : t < 3.8333 ? t - 0.0667 : t < 6.8333 ? 6.8333 - t : null;
const subL  = t => t < 2 ? t : t < 4.8333 ? 2 : t < 6.8333 ? 2 - (t - 4.8333) : null;

// ---------- assets ----------
const assets = {};
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function loadAssets(){
  const fl = Object.values(FONTS).map(async f => { const ff = new FontFace(f.family, `url(${BASE}fonts/${f.file})`); await ff.load(); document.fonts.add(ff); });
  const [sprite, social, poster, outro, sfx] = await Promise.all([
    img(BASE + 'video/logo_sprite.png'), img(BASE + 'video/social.png'), img(BASE + 'video/poster.jpg'),
    fetch(BASE + 'video/outro-1920.mp4').then(r => r.blob()), fetch(BASE + 'video/logo_sfx.mp3').then(r => r.arrayBuffer()), ...fl]);
  Object.assign(assets, {sprite, social, poster, outro, sfx});
}

const frames = {};                     // the programs' pictures, by id
export const frameUrl = p => BASE + picture(p);
const loadFrame = async p => { if (p.id) frames[p.id] ||= await img(frameUrl(p)); };

// ---------- drawing ----------
function fitText(ctx, spec, text){
  let F = spec.F;
  const fam = FONTS[spec.font].family;
  ctx.font = `${F}px ${fam}`;
  let w = ctx.measureText(text).width;
  const maxW = 980 - 2 * 0.35 * F;
  if (w > maxW){ F = Math.max(F * 0.55, F * maxW / w); ctx.font = `${F}px ${fam}`; }
  const m = ctx.measureText(text);
  return {F, w: m.width, asc: Math.max(m.actualBoundingBoxAscent, .62 * F), desc: Math.max(m.actualBoundingBoxDescent, .22 * F)};
}
function drawLT(ctx, spec, text, L){
  // AE layers inside LowerThird_30/31: B_Rectangle_White starts at 0s, the coloured B_Rectangle at 0.2s,
  // Text_B and its slide (B_Transform) at 0.6s. Both boxes share the same pivots; text is matted by the coloured box.
  if (L == null || L <= 0 || !text) return;
  ctx.save();
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const {F, w, asc, desc} = fitText(ctx, spec, text);
  const pad = 0.35 * F, bw = w + 2 * pad, Hb = spec.k * F;
  const cx = spec.cx, cy = spec.cy, top = cy - Hb / 2, bot = cy + Hb / 2, x0 = cx - bw / 2;
  const pi = bot - .04 * Hb, po = cy - 2 * Hb;               // pivots: inner near the bottom, outer far above
  const b0 = pi + (top - pi) / 1.68, b1 = pi + (bot - pi) / 1.68;   // rectangle at 100 % (= white box at rest)
  const span = (Ll, end) => {
    const gs = seg(Ll, 0, 1.0, 0, 1, eG);                    // group scale Y 0 -> 100 %
    const rs = seg(Ll, .4667, 1.4667, 3.23, end, eR);         // rectangle scale Y 323 % -> 100 % (white) / 168 % (colour)
    const y0 = po + (pi + (b0 - pi) * rs - po) * gs, y1 = po + (pi + (b1 - pi) * rs - po) * gs;
    return y1 - y0 > .5 ? [y0, y1] : null;
  };
  const wsp = span(L, 1);
  if (wsp){ ctx.fillStyle = '#fff'; ctx.fillRect(x0, wsp[0], bw, wsp[1] - wsp[0]); }
  const csp = L > .2 ? span(L - .2, 1.68) : null;
  if (csp){
    const [y0, y1] = csp;
    const g = ctx.createLinearGradient(x0 - .06 * bw, bot, x0 + bw * 1.05, top);
    g.addColorStop(0, spec.c3); g.addColorStop(1, spec.c4);
    ctx.fillStyle = g; ctx.fillRect(x0, y0, bw, y1 - y0);
    if (L > .6){
      ctx.beginPath(); ctx.rect(x0, y0, bw, y1 - y0); ctx.clip();   // text is matted by the coloured box
      const tx = seg(L - .6, 0, 1.4, 170 * spec.S, 0, eT);
      ctx.fillStyle = '#fff';
      ctx.fillText(text, cx + tx, cy + (asc - desc) / 2);
    }
  }
  ctx.restore();
}
function logoIdx(u){
  if (u < 0) return -1;
  if (u < 4.367) return Math.min(104, Math.floor(u * 24));
  if (u < 10) return 104;
  if (u < 14.367) return Math.max(0, Math.min(104, Math.floor((4.367 - (u - 10)) * 24)));
  return -1;
}
function drawLogo(ctx, t){
  const k = Math.floor(t / LOGO.period);
  for (const kk of [k - 1, k]){
    if (kk < 0) continue;
    const i = logoIdx(t - kk * LOGO.period);
    if (i < 0) continue;
    ctx.drawImage(assets.sprite, (i % LOGO.cols) * LOGO.w, Math.floor(i / LOGO.cols) * LOGO.h, LOGO.w, LOGO.h, LOGO.x, LOGO.y, LOGO.w, LOGO.h);
  }
}
// the clip always fills the template's window; the user may zoom (z ≥ 1) and move it (x, y in output pixels)
export function coverRect(win, sw, sh, f){
  const z = Math.max(1, f ? f.z : 1);
  const s = Math.max(win.w / sw, win.h / sh) * z, w = sw * s, h = sh * s;
  const mx = (w - win.w) / 2, my = (h - win.h) / 2;
  const x = Math.max(-mx, Math.min(mx, f ? f.x : 0)), y = Math.max(-my, Math.min(my, f ? f.y : 0));
  return [win.x - mx + x, win.y - my + y, w, h];
}
// src: a canvas, or a decoded VideoSample drawn straight from the decoder (no copies in between)
function drawVideo(ctx, win, src, frame, k = 1){
  if (!src) { ctx.fillStyle = '#000'; ctx.fillRect(win.x, win.y, win.w, win.h); return; }
  const sample = src instanceof MB.VideoSample;
  const sw = sample ? src.displayWidth : src.width, sh = sample ? src.displayHeight : src.height;
  const [x, y, w, h] = coverRect(win, sw, sh, frame);
  const s = w * k / sw;               // shrinking down to a third: bilinear is good enough; better modes build mipmaps of every 4K frame
  ctx.imageSmoothingQuality = s > 1 ? 'high' : s >= .3 ? 'low' : 'medium';
  if (sample) src.draw(ctx, x, y, w, h); else ctx.drawImage(src, x, y, w, h);
}
// outro-1920.mp4 is made at the full 1080×1920 and must be drawn whole: Safari ignores the source rectangle of a decoded
// video frame, so drawing it in slices puts a complete outro into every slice (three outros on top of each other).
// A square video shows its middle part: the rest falls outside the canvas.
function drawOutro(ctx, src, height){
  const y = (height - H) / 2;
  ctx.imageSmoothingQuality = 'medium';
  if (src instanceof MB.VideoSample) src.draw(ctx, 0, y, W, H); else ctx.drawImage(src, 0, y, W, H);
}
// one full frame of the template at time t
function compose(ctx, t, o){
  const oa = o.outro && t >= o.outroAt ? Math.min(1, (t - o.outroAt) / OUTRO_FADE) : 0;
  if (oa < 1){
    drawVideo(ctx, o.tpl.win, t < o.D ? o.vid : null, o.frame, o.k);
    if (o.tpl.id){
      if (frames[o.tpl.id]) ctx.drawImage(frames[o.tpl.id], 0, 0, o.tpl.W, o.tpl.H);   // covers all but the window
      drawStrap(ctx, o.tpl, o.head, t, FONTS.strap.family);
    } else {
      drawLT(ctx, LT.sub, o.sub, subL(t));
      drawLT(ctx, LT.head, o.head, headL(t));
      ctx.drawImage(assets.social, SOCIAL.x, SOCIAL.y);
      drawLogo(ctx, t);
    }
  }
  if (oa > 0){
    ctx.globalAlpha = oa;
    drawOutro(ctx, o.outro, o.tpl.H);
    ctx.globalAlpha = 1;
  }
}

// ---------- state and events ----------
const listeners = new Set();
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const send = m => { for (const fn of [...listeners]) fn(m); };

export const canvas = Object.assign(document.createElement('canvas'), {width: W, height: H});   // the preview
const pctx = canvas.getContext('2d', {alpha: false});
let clip = null, txt = {head: '', sub: ''}, anim = 0, busy = false, cancelled = false, loadId = 0;
let extra = null, extraId = 0;                                // added sound: a music file, or the sound of another video

/** The clip's place in the video: seconds a…b of the source, played `reps` times, then the outro. */
export function timing({a, b, reps}){
  const L = b - a, D = L * reps, outroAt = Math.max(0, D - OUTRO_LEAD);
  return {L, D, outroAt, total: outroAt + OUTRO_LEN};
}

let assetsReady = null;
export const ready = () => assetsReady ||= loadAssets().then(() => preview(), err => { assetsReady = null; throw err; });

const still = () => ({...txt, tpl, D: Infinity, vid: clip ? clip.still : assets.poster, frame: clip ? clip.frame : null, outro: null});
export function preview(t = 2.2){
  if (!assets.sprite || busy) return;
  compose(pctx, t, still());
}
export function stopAnim(){ if (anim){ cancelAnimationFrame(anim); anim = 0; preview(); send({type: 'anim', playing: false}); } }
export function playAnim(){
  if (anim) return stopAnim();
  if (busy || !assets.sprite) return;
  const start = performance.now();
  send({type: 'anim', playing: true});
  const tick = () => {
    const t = (performance.now() - start) / 1000;
    if (t > 7.4){ anim = 0; preview(); send({type: 'anim', playing: false}); return; }
    compose(pctx, t, still());
    anim = requestAnimationFrame(tick);
  };
  anim = requestAnimationFrame(tick);
}
export function setText(head, sub){ txt = {head: String(head || '').trim(), sub: String(sub || '').trim()}; if (!anim) preview(); }
export function setFrame(f){ if (!clip) return; clip.frame = {...f}; if (!anim) preview(); }
export function cancel(){ cancelled = true; }
export function reset(){ loadId++; stopAnim(); clearExtra(); clip?.input.dispose?.(); clip = null; preview(); }

/** true when a line is too long even at its smallest size, so its box would run off the picture (or the strap is too small for it). */
export function tooLong(which, text){
  text = String(text || '').trim();
  if (!text || !assets.sprite) return false;
  if (tpl.id) return layoutStrap(pctx, tpl, text, FONTS.strap.family).over;
  const {F, w} = fitText(pctx, LT[which], text);
  return w + .7 * F > 1010;
}

// how a sound track can be read here. 'native': WebCodecs · 'page': older iPhones, the page's own decoder · null: not possible
async function audioMode(track){
  if (!track) return null;
  if (await track.canDecode()) return 'native';
  return ['aac', 'mp3', 'flac'].includes(await track.getCodec()) ? 'page' : null;
}

/** Opens the picked file in a template; resolves to its facts or throws Error('codec' | 'read' | 'stale'). */
export async function load(file, template = reel){
  const id = ++loadId;
  stopAnim();
  clip?.input.dispose?.(); clip = null;
  tpl = template;
  if (canvas.height !== tpl.H) Object.assign(canvas, {width: tpl.W, height: tpl.H});
  await Promise.all([ready(), loadFrame(tpl)]);
  if (id !== loadId) throw new Error('stale');
  const input = new MB.Input({source: new MB.BlobSource(file), formats: MB.ALL_FORMATS});
  try {
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) throw new Error('read');
    if (!(await vt.canDecode())) throw new Error('codec');
    const at = await input.getPrimaryAudioTrack();
    const t0 = await vt.getFirstTimestamp();
    const D = (await vt.computeDuration()) - t0;
    const dw = await vt.getDisplayWidth(), dh = await vt.getDisplayHeight();
    const cap = Math.min(1, 1920 / Math.max(dw, dh));
    const still = Object.assign(document.createElement('canvas'), {width: Math.round(dw * cap), height: Math.round(dh * cap)});
    const audio = await audioMode(at);
    const c = {input, vt, at, audio, D, t0, still, sink: new MB.VideoSampleSink(vt), frame: {z: 1, x: 0, y: 0}};
    await grab(c, Math.min(2.2, D / 2));
    if (id !== loadId) throw new Error('stale');
    clip = c;
    preview();
    return {duration: D, width: dw, height: dh, hasAudio: !!audio, lostAudio: !!at && !audio};
  } catch (err){
    if (clip?.input !== input) input.dispose?.();
    if (id !== loadId) throw new Error('stale');
    if (err.message === 'codec') throw err;
    console.error(err);
    throw new Error('read');
  }
}

// the still behind the preview: the source frame at `sec` seconds
async function grab(c, sec){
  const f = await c.sink.getSample(c.t0 + Math.max(0, Math.min(sec, c.D - .001)));
  if (!f) return;
  const x = c.still.getContext('2d');
  x.imageSmoothingQuality = 'medium';
  f.draw(x, 0, 0, c.still.width, c.still.height);
  f.close();
}
let want = null, seeking = false;
/** Shows the source frame at `sec`; while a handle is dragged only the latest position is decoded. */
export async function seek(sec){
  want = sec;
  if (seeking) return;
  seeking = true;
  try {
    while (want != null && clip && !busy){
      const c = clip, w = want;
      want = null;
      try { await grab(c, w); } catch { continue; }      // the clip was replaced meanwhile
      if (c === clip && !anim && !busy) preview();
    }
  } finally { seeking = false; }
}

/** Opens a music file, or a video to borrow its sound. Resolves to {duration}; throws Error('noaudio' | 'codec' | 'read' | 'stale'). */
export async function loadExtra(file){
  clearExtra();
  const id = extraId;
  const input = new MB.Input({source: new MB.BlobSource(file), formats: MB.ALL_FORMATS});
  try {
    const at = await input.getPrimaryAudioTrack();
    if (!at) throw new Error('noaudio');
    const mode = await audioMode(at);
    if (!mode) throw new Error('codec');
    const t0 = Math.max(0, await at.getFirstTimestamp());
    const D = (await at.computeDuration()) - t0;
    if (!(D > .05)) throw new Error('noaudio');
    if (id !== extraId) throw new Error('stale');
    extra = {input, at, mode, t0, D};
    return {duration: D};
  } catch (err){
    input.dispose?.();
    if (id !== extraId) throw new Error('stale');
    if (err.message === 'noaudio' || err.message === 'codec') throw err;
    console.error(err);
    throw new Error('read');
  }
}
export function clearExtra(){ extraId++; extra?.input.dispose?.(); extra = null; }

const stopIfCancelled = () => { if (cancelled) throw new Error('cancelled'); };

// ---------- sound ----------
const SR = 48000;
// sound of `track` between from…to (source seconds) as [{buffer, at}], `at` counted from `from`
async function readSound(track, mode, from, to){
  if (mode === 'page') return [await decodeWithoutWebCodecs(track, new OfflineAudioContext(2, 1, SR), from, to)];
  const parts = [];
  for await (const {buffer, timestamp} of new MB.AudioBufferSink(track).buffers(from, to)){
    stopIfCancelled();
    parts.push({buffer, at: timestamp - from});
  }
  return parts;
}
// plays `parts` on the timeline at `at`, cut to `len` seconds
function schedule(oac, dest, parts, at, len){
  for (const p of parts){
    const off = Math.max(0, -p.at), st = Math.max(0, p.at);
    if (off >= p.buffer.duration || st >= len) continue;
    const s = oac.createBufferSource();
    s.buffer = p.buffer; s.connect(dest);
    s.start(at + st, off, Math.min(p.buffer.duration - off, len - st));
  }
}
async function mixAudio(T, a, b, reps, mix){
  const oac = new OfflineAudioContext(2, Math.ceil(T.total * SR), SR);
  const gain = v => { const g = oac.createGain(); g.gain.value = v; g.connect(oac.destination); return g; };
  let bad = false;                                  // some sound could not be read: the video is still made
  if (clip.audio && mix.clip > 0){
    try {
      const parts = await readSound(clip.at, clip.audio, clip.t0 + a, clip.t0 + b);
      const g = gain(mix.clip);
      for (let r = 0; r < reps; r++) schedule(oac, g, parts, r * T.L, T.L);
    } catch (e) { stopIfCancelled(); console.error(e); bad = true; }
  }
  stopIfCancelled();
  if (extra && mix.extra > 0){
    try {
      const end = mix.through ? T.total : Math.min(T.total, T.outroAt + .5), fade = Math.min(1, end / 2);
      const start = Math.max(0, Math.min(mix.start, extra.D - .5)), len = Math.min(extra.D - start, end);
      const parts = await readSound(extra.at, extra.mode, extra.t0 + start, extra.t0 + start + len);
      const g = gain(mix.extra);
      g.gain.setValueAtTime(mix.extra, Math.max(0, end - fade));
      g.gain.linearRampToValueAtTime(0, end);
      for (let at = 0; at < end - .01; at += len) schedule(oac, g, parts, at, Math.min(len, end - at));   // repeated when shorter than the video
    } catch (e) { stopIfCancelled(); console.error(e); bad = true; }
  }
  stopIfCancelled();
  if (mix.outro > 0){
    const sfx = await oac.decodeAudioData(assets.sfx.slice(0));
    const s = oac.createBufferSource(); s.buffer = sfx; s.connect(gain(mix.outro)); s.start(T.outroAt);
  }
  const res = await oac.startRendering();
  let peak = 0;                                     // two sounds together may exceed full scale: turn all of it down evenly
  for (let c = 0; c < res.numberOfChannels; c++){ const d = res.getChannelData(c); for (let i = 0; i < d.length; i++){ const v = Math.abs(d[i]); if (v > peak) peak = v; } }
  if (peak > 1) for (let c = 0; c < res.numberOfChannels; c++){ const d = res.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= .99 / peak; }
  return {buffer: res, bad};
}

const MIX = {clip: 1, extra: 1, outro: 1, start: 0, through: false};
/** Renders the whole video. cut: {a, b, reps} · mix: volumes 0…1, where the added sound starts, and whether it goes on under the outro.
 *  Resolves to {blob, duration, noSound, lostSound, width, height, took}; throws Error('cancelled' | 'noenc' | other). */
export async function render({cut, mix, quality = 'high'} = {}){
  if (busy || !clip) throw new Error('busy');
  stopAnim();
  busy = true; cancelled = false;
  let vIt = null, oIt = null, oInput = null, output = null, finished = false, lastV = null, lastO = null;
  const t00 = performance.now();
  try {
    if (typeof VideoEncoder === 'undefined') throw new Error('noenc');
    const {a, b, reps} = cut || {a: 0, b: clip.D, reps: 1}, {t0, vt} = clip, tp = tpl, Q = {...outSize(tp, quality), br: QUALITY[quality].br * tp.rate}, T = timing({a, b, reps});
    const frame = {...clip.frame}, tx = {...txt};
    const N = Math.round(T.total * FPS);
    send({type: 'progress', p: 0, stage: 'audio', left: null});
    // small sizes are otherwise given to a slower software encoder
    let hardwareAcceleration = 'prefer-hardware';
    const opts = () => ({width: Q.w, height: Q.h, bitrate: Q.br, hardwareAcceleration});
    let vcodec = await MB.getFirstEncodableVideoCodec(['avc', 'hevc'], opts());
    if (!vcodec){ hardwareAcceleration = 'no-preference'; vcodec = await MB.getFirstEncodableVideoCodec(['avc', 'hevc'], opts()); }
    if (!vcodec) throw new Error('noenc');
    await ensureAac();
    const acodec = await MB.getFirstEncodableAudioCodec(['aac'], {numberOfChannels: 2, sampleRate: SR, bitrate: 192e3});
    const mixed = acodec ? await mixAudio(T, a, b, reps, {...MIX, ...mix}) : null, audio = mixed?.buffer;
    stopIfCancelled();

    const page = isIOS ? Object.assign(document.createElement('canvas'), {width: Q.w, height: Q.h}) : new OffscreenCanvas(Q.w, Q.h);
    const ctx = page.getContext('2d', {alpha: false}), k = Q.w / tp.W;
    ctx.setTransform(k, 0, 0, Q.h / tp.H, 0, 0);
    const target = new BlobTarget('video/mp4');
    output = new MB.Output({format: new MB.Mp4OutputFormat({fastStart: false}), target: target.stream});
    const vsrc = new MB.CanvasSource(page, {codec: vcodec, bitrate: Q.br, keyFrameInterval: 2, hardwareAcceleration});
    output.addVideoTrack(vsrc, {frameRate: FPS});
    let asrc = null;
    if (audio){ asrc = new MB.AudioBufferSource({codec: acodec, bitrate: 192e3}); output.addAudioTrack(asrc); }
    await output.start();

    const nv = Math.min(N, Math.ceil(T.D * FPS), Math.ceil((T.outroAt + OUTRO_FADE) * FPS) + 1);   // under the opaque outro no clip frame is needed
    const at = i => t0 + a + Math.min((i / FPS) % T.L, T.L - .001);
    vIt = new MB.VideoSampleSink(vt).samplesAtTimestamps(Array.from({length: nv}, (_, i) => at(i)))[Symbol.asyncIterator]();
    oInput = new MB.Input({source: new MB.BlobSource(assets.outro), formats: MB.ALL_FORMATS});
    const ovt = await oInput.getPrimaryVideoTrack();
    const oStart = Math.ceil(T.outroAt * FPS - 1e-6);
    oIt = new MB.VideoSampleSink(ovt).samplesAtTimestamps(Array.from({length: N - oStart}, (_, i) => Math.min(OUTRO_LEN - .001, (oStart + i) / FPS - T.outroAt)))[Symbol.asyncIterator]();

    // the sound is fed next to the picture, one second at a time, so the file can be written out as it grows
    const secs = audio ? Math.ceil(audio.duration - 1e-6) : 0;
    let nextSec = 0;
    const feedAudio = async upTo => {
      for (; asrc && nextSec < secs && nextSec <= upTo; nextSec++) await asrc.add(slice(audio, nextSec));
    };

    const started = performance.now();
    let told = 0, shown = 0, encoding = null;
    for (let i = 0; i < N; i++){
      stopIfCancelled();
      const t = i / FPS;
      await feedAudio(t + 1);
      // the encoder takes the previous frame while the next ones are being decoded
      const [v, o] = await Promise.all([i < nv ? vIt.next() : null, i >= oStart ? oIt.next() : null, encoding]);
      if (v && !v.done && v.value){ lastV?.close(); lastV = v.value; }
      if (o && !o.done && o.value){ lastO?.close(); lastO = o.value; }
      compose(ctx, t, {...tx, tpl: tp, D: T.D, vid: lastV, frame, outro: lastO, outroAt: T.outroAt, k});
      encoding = vsrc.add(t, 1 / FPS);
      const now = performance.now();
      if (now - told > 250 || i === N - 1){
        told = now;
        send({type: 'progress', p: (i + 1) / N, stage: 'video', left: i > 20 ? (now - started) / 1000 / (i + 1) * (N - i - 1) : null});
        if (now - shown > 900){ shown = now; pctx.drawImage(page, 0, 0, tp.W, tp.H); }
      }
    }
    await encoding;
    await feedAudio(Infinity);
    vsrc.close(); asrc?.close();
    send({type: 'progress', p: 1, stage: 'finish', left: 0});
    await output.finalize();
    finished = true;
    return {blob: target.blob(), duration: T.total, noSound: !acodec, lostSound: !!mixed?.bad, width: Q.w, height: Q.h, took: (performance.now() - t00) / 1000};
  } finally {
    try { await vIt?.return?.(); } catch {}
    try { await oIt?.return?.(); } catch {}
    try { lastV?.close(); lastO?.close(); } catch {}
    if (output && !finished) { try { await output.cancel(); } catch {} }
    try { oInput?.dispose?.(); } catch {}
    busy = false;
    preview();
  }
}

function slice(buf, sec){
  const sr = buf.sampleRate, a = sec * sr, n = Math.min(sr, buf.length - a);
  const out = new AudioBuffer({numberOfChannels: buf.numberOfChannels, length: n, sampleRate: sr});
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(a, a + n), c);
  return out;
}
