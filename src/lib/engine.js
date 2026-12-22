// The channel's video template: draws every frame and renders the MP4 on the phone itself.
// The drawing part is the same code as the Android app's engine (assets/web/engine.html).
import * as MB from 'mediabunny';
import { BlobTarget } from './blobTarget.js';
import { decodeWithoutWebCodecs, ensureAac } from './audioFallback.js';

const BASE = import.meta.env.BASE_URL;

// ---------- template (from the After Effects project «فيديو النهائي») ----------
const W = 1080, H = 1600, FPS = 30, VBR = 14e6;   // 14 Mbps keeps the small logo and text edges clean
const OUTRO_LEAD = 0.9667;      // outro starts this many seconds before the clip ends
const OUTRO_LEN = 5.0333;       // intro-socialmedia length
const OUTRO_FADE = 0.5;         // opacity 0 -> 100 %
const LOGO = {frames:105, fps:24, cols:8, w:216, h:54, x:759, y:203, period:13.933};   // whole pixels: no resampling blur
const SOCIAL = {x:361, y:1396, w:393, h:32};
const FONTS = {
  head:{family:'LTHead', file:'somar-500.woff2'},   // Somar Medium in the AE file
  sub: {family:'LTSub',  file:'somar-700.woff2'}    // Somar Bold in the AE file
};
const LT = {
  head:{F:72, cx:530, cy:1164, k:1.5, S:0.359, c3:'#d31717', c4:'#890b0b', font:'head'},
  sub: {F:58, cx:531, cy:1295, k:1.72, S:0.269, c3:'#050a78', c4:'#006cff', font:'sub'}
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
    fetch(BASE + 'video/outro.mp4').then(r => r.blob()), fetch(BASE + 'video/logo_sfx.mp3').then(r => r.arrayBuffer()), ...fl]);
  Object.assign(assets, {sprite, social, poster, outro, sfx});
}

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
// the clip always fills the 1080×1600 frame; the user may zoom (z ≥ 1) and move it (x, y in output pixels)
function coverRect(sw, sh, f){
  const z = Math.max(1, f ? f.z : 1);
  const s = Math.max(W / sw, H / sh) * z, w = sw * s, h = sh * s;
  const mx = (w - W) / 2, my = (h - H) / 2;
  const x = Math.max(-mx, Math.min(mx, f ? f.x : 0)), y = Math.max(-my, Math.min(my, f ? f.y : 0));
  return [(W - w) / 2 + x, (H - h) / 2 + y, w, h];
}
function drawVideo(ctx, src, frame){
  if (!src) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); return; }
  const [x, y, w, h] = coverRect(src.width, src.height, frame);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, x, y, w, h);
}
// one full frame of the template at time t
function compose(ctx, t, o){
  drawVideo(ctx, t < o.D ? o.vid : null, o.frame);
  drawLT(ctx, LT.sub, o.sub, subL(t));
  drawLT(ctx, LT.head, o.head, headL(t));
  ctx.drawImage(assets.social, SOCIAL.x, SOCIAL.y);
  drawLogo(ctx, t);
  if (o.outro && t >= o.outroAt){
    ctx.globalAlpha = Math.min(1, (t - o.outroAt) / OUTRO_FADE);
    ctx.drawImage(o.outro, 0, 0, W, H);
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

let assetsReady = null;
export const ready = () => assetsReady ||= loadAssets().then(() => preview(), err => { assetsReady = null; throw err; });

const still = () => ({...txt, D: Infinity, vid: clip ? clip.still : assets.poster, frame: clip ? clip.frame : null, outro: null});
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
export function reset(){ loadId++; stopAnim(); clip?.input.dispose?.(); clip = null; preview(); }

/** true when a line is too long even at its smallest size, so its box would run off the picture. */
export function tooLong(which, text){
  text = String(text || '').trim();
  if (!text || !assets.sprite) return false;
  const {F, w} = fitText(pctx, LT[which], text);
  return w + .7 * F > 1010;
}

/** Opens the picked file; resolves to its facts or throws Error('codec' | 'read' | 'stale'). */
export async function load(file){
  const id = ++loadId;
  stopAnim();
  clip?.input.dispose?.(); clip = null;
  await ready();
  const input = new MB.Input({source: new MB.BlobSource(file), formats: MB.ALL_FORMATS});
  try {
    const vt = await input.getPrimaryVideoTrack();
    if (!vt) throw new Error('read');
    if (!(await vt.canDecode())) throw new Error('codec');
    const at = await input.getPrimaryAudioTrack();
    const t0 = await vt.getFirstTimestamp();
    const D = (await vt.computeDuration()) - t0;
    const dw = await vt.getDisplayWidth(), dh = await vt.getDisplayHeight();
    const cap = Math.min(1, 2160 / Math.max(dw, dh));
    const sink = new MB.CanvasSink(vt, {width: Math.round(dw * cap), height: Math.round(dh * cap), fit: 'fill'});
    const first = (await sink.getCanvas(t0 + Math.min(2.2, D / 2)))?.canvas;
    // 'native': WebCodecs · 'page': older iPhones, decoded by the page's own audio decoder · null: not possible
    let audio = null;
    if (at) audio = (await at.canDecode()) ? 'native' : (typeof AudioDecoder === 'undefined' && (await at.getCodec()) === 'aac') ? 'page' : null;
    if (id !== loadId) throw new Error('stale');
    clip = {input, vt, at, audio, D, t0, dw, dh, still: first, frame: {z: 1, x: 0, y: 0}};
    preview();
    return {duration: D, total: Math.max(0, D - OUTRO_LEAD) + OUTRO_LEN, width: dw, height: dh, lostAudio: !!at && !audio};
  } catch (err){
    if (clip?.input !== input) input.dispose?.();
    if (err.message === 'codec' || err.message === 'stale') throw err;
    console.error(err);
    throw new Error('read');
  }
}

const stopIfCancelled = () => { if (cancelled) throw new Error('cancelled'); };

// the clip's sound until it ends + the logo sound under the outro
async function mixAudio(total, outroAt){
  const SR = 48000;
  const oac = new OfflineAudioContext(2, Math.ceil(total * SR), SR);
  const put = (buffer, st) => {
    const off = Math.max(0, -st);
    if (off >= buffer.duration || st >= clip.D) return;
    const s = oac.createBufferSource(); s.buffer = buffer; s.connect(oac.destination);
    s.start(Math.max(0, st), off);
    if (st + buffer.duration > clip.D) s.stop(clip.D);
  };
  if (clip.audio === 'native'){
    const sink = new MB.AudioBufferSink(clip.at);
    for await (const {buffer, timestamp} of sink.buffers()){
      stopIfCancelled();
      if (timestamp - clip.t0 >= clip.D) break;
      put(buffer, timestamp - clip.t0);
    }
  } else if (clip.audio === 'page'){
    const {buffer, timestamp} = await decodeWithoutWebCodecs(clip.at, oac);
    put(buffer, timestamp - clip.t0);
  }
  stopIfCancelled();
  const sfx = await oac.decodeAudioData(assets.sfx.slice(0));
  const s = oac.createBufferSource(); s.buffer = sfx; s.connect(oac.destination); s.start(outroAt);
  return oac.startRendering();
}

/** Renders the whole video. Resolves to {blob, duration, noSound}; throws Error('cancelled' | 'noenc' | other). */
export async function render(){
  if (busy || !clip) throw new Error('busy');
  stopAnim();
  busy = true; cancelled = false;
  let vIt = null, oIt = null, oInput = null, output = null, finished = false;
  try {
    if (typeof VideoEncoder === 'undefined') throw new Error('noenc');
    const {D, t0, vt, dw, dh} = clip;
    const frame = {...clip.frame}, tx = {...txt};
    const outroAt = Math.max(0, D - OUTRO_LEAD);
    const total = outroAt + OUTRO_LEN;
    const N = Math.round(total * FPS);
    send({type: 'progress', p: 0, stage: 'audio', left: null});
    const vcodec = await MB.getFirstEncodableVideoCodec(['avc', 'hevc'], {width: W, height: H, bitrate: VBR});
    if (!vcodec) throw new Error('noenc');
    await ensureAac();
    const acodec = await MB.getFirstEncodableAudioCodec(['aac'], {numberOfChannels: 2, sampleRate: 48000, bitrate: 192e3});
    const audio = acodec ? await mixAudio(total, outroAt) : null;

    const page = new OffscreenCanvas(W, H);
    const ctx = page.getContext('2d', {alpha: false});
    const target = new BlobTarget('video/mp4');
    output = new MB.Output({format: new MB.Mp4OutputFormat({fastStart: false}), target: target.stream});
    const vsrc = new MB.CanvasSource(page, {codec: vcodec, bitrate: VBR, keyFrameInterval: 2});
    output.addVideoTrack(vsrc, {frameRate: FPS});
    let asrc = null;
    if (audio){ asrc = new MB.AudioBufferSource({codec: acodec, bitrate: 192e3}); output.addAudioTrack(asrc); }
    await output.start();

    // decode at exactly the size it is drawn (never above the source): sharp and light
    const k = Math.min(1, Math.max(W / dw, H / dh) * Math.max(1, frame.z));
    const vsink = new MB.CanvasSink(vt, {width: Math.round(dw * k), height: Math.round(dh * k), fit: 'fill', poolSize: 4});
    const nv = Math.min(N, Math.ceil(D * FPS));
    vIt = vsink.canvasesAtTimestamps(Array.from({length: nv}, (_, i) => t0 + i / FPS))[Symbol.asyncIterator]();
    oInput = new MB.Input({source: new MB.BlobSource(assets.outro), formats: MB.ALL_FORMATS});
    const ovt = await oInput.getPrimaryVideoTrack();
    const osink = new MB.CanvasSink(ovt, {width: W, height: H, fit: 'fill', poolSize: 4});
    const oStart = Math.ceil(outroAt * FPS - 1e-6);
    oIt = osink.canvasesAtTimestamps(Array.from({length: N - oStart}, (_, i) => Math.min(OUTRO_LEN - .001, (oStart + i) / FPS - outroAt)))[Symbol.asyncIterator]();

    // the sound is fed next to the picture, one second at a time, so the file can be written out as it grows
    const secs = audio ? Math.ceil(audio.duration - 1e-6) : 0;
    let nextSec = 0;
    const feedAudio = async upTo => {
      for (; asrc && nextSec < secs && nextSec <= upTo; nextSec++) await asrc.add(slice(audio, nextSec));
    };

    let lastV = null, lastO = null;
    const started = performance.now();
    for (let i = 0; i < N; i++){
      stopIfCancelled();
      const t = i / FPS;
      await feedAudio(t + 1);
      if (i < nv){ const r = await vIt.next(); if (!r.done && r.value) lastV = r.value.canvas; }
      if (i >= oStart){ const r = await oIt.next(); if (!r.done && r.value) lastO = r.value.canvas; }
      compose(ctx, t, {...tx, D, vid: lastV, frame, outro: lastO, outroAt});
      await vsrc.add(t, 1 / FPS);
      if (i % 10 === 0 || i === N - 1){
        const el = (performance.now() - started) / 1000;
        send({type: 'progress', p: (i + 1) / N, stage: 'video', left: i > 20 ? el / (i + 1) * (N - i - 1) : null});
        if (i % 20 === 0) pctx.drawImage(page, 0, 0, W, H);
      }
    }
    await feedAudio(Infinity);
    vsrc.close(); asrc?.close();
    send({type: 'progress', p: 1, stage: 'finish', left: 0});
    await output.finalize();
    finished = true;
    return {blob: target.blob(), duration: total, noSound: !acodec};
  } finally {
    try { await vIt?.return?.(); } catch {}
    try { await oIt?.return?.(); } catch {}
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
export { W, H };
