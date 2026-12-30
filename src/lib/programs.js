// Video templates. The channel's own one is animated by the engine; each program has a square design
// (1080×1080, from the designer's PSD files): a picture with a clear window for the video, and a strap for the text.
// The same file is used by the Android app (assets/web/programs.mjs).
export const reel = {id: null, W: 1080, H: 1920, win: {x: 0, y: 0, w: 1080, h: 1920}, rate: 1};

// win: the box around the window · mid: halfway between the first and the last baseline of the strap
// max, pitch: letter size and line spacing of up to two lines, when the design's differ from the usual ones
// pic: the picture's file name when it isn't the id. A new design gets a new name, or installed phones first show the stored old one.
const square = {W: 1080, H: 1080, rate: .65};
export const programs = [
  {...square, id: 'akhbar',  name: 'الأخبار',      win: {x: 111, y: 219, w: 859, h: 487}, mid: 827, color: '#000'},
  {...square, id: 'mojaz',   name: 'موجز الأخبار', win: {x: 88,  y: 224, w: 904, h: 474}, mid: 830, color: '#fff'},
  {...square, id: 'bilad',   name: 'البلاد اليوم', win: {x: 121, y: 230, w: 830, h: 447}, mid: 833, color: '#000'},
  {...square, id: 'sabea',   name: 'اليوم السابع', win: {x: 112, y: 210, w: 860, h: 464}, mid: 833, color: '#fff'},
  {...square, id: 'tribuna', name: 'تريبونا',      win: {x: 71,  y: 194, w: 939, h: 513}, mid: 833, color: '#163364'},
  {...square, id: 'sijal',   name: 'سجال',         win: {x: 90,  y: 186, w: 900, h: 508}, mid: 823, color: '#fff', pic: 'sijal-2', max: 43, pitch: 1.63},
];

export const picture = p => `programs/${p.pic || p.id}.webp`;
export const thumbnail = p => `programs/thumbs/${p.pic || p.id}.jpg`;

// ---------- the strap (Somar has no single-character ellipsis, so … is written as ...): centred lines, two as in the design, smaller when there are more ----------
const S = {x: 540, w: 840, h: 156, max: 48, min: 32, pitch: 1.5};
let last = {};
/** Lines and letter size for `text`; `over` when it does not fit even at the smallest size. */
export function layoutStrap(ctx, p, text, family){
  const key = [p.id, family, text].join('|');
  if (last.key === key) return last;
  const paras = text.replace(/…/g, '...').split('\n').map(p => p.split(/\s+/).filter(Boolean)).filter(p => p.length);
  const width = s => ctx.measureText(s).width;
  const wrap = (ws, w) => {
    const out = [];
    for (const word of ws){
      const longer = out.length ? out[out.length - 1] + ' ' + word : word;
      if (out.length && width(longer) <= w) out[out.length - 1] = longer; else out.push(word);
    }
    return out;
  };
  // lines of similar length: the narrowest width that needs no extra line
  const even = ws => {
    const n = wrap(ws, S.w).length;
    let lo = S.w / 2, hi = S.w;
    if (n > 1) while (hi - lo > 4){ const m = (lo + hi) / 2; if (wrap(ws, m).length <= n) hi = m; else lo = m; }
    return wrap(ws, hi);
  };
  ctx.save();
  ctx.direction = 'rtl';
  let F = p.max || S.max, lines, over, pitch;
  for (;; F--){
    ctx.font = `${F}px ${family}`;
    lines = paras.flatMap(even);
    pitch = lines.length <= 2 && p.pitch || S.pitch;
    over = lines.length * F * pitch > S.h || lines.some(l => width(l) > S.w);
    if (!over || F <= S.min) break;
  }
  ctx.restore();
  return last = {key, F, lines, over, pitch};
}
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : 1 - (1 - u) ** 3;
/** The strap's text at time t: the lines slide in from the right one after the other, then stay. */
export function drawStrap(ctx, p, text, t, family){
  if (!text) return;
  const {F, lines, pitch} = layoutStrap(ctx, p, text, family);
  ctx.save();
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = `${F}px ${family}`; ctx.fillStyle = p.color;
  lines.forEach((l, i) => {
    const u = ease((t - .3 - i * .15) / .7);
    if (!u) return;
    ctx.globalAlpha = u;
    ctx.fillText(l, S.x + (1 - u) * 70, p.mid + (i - (lines.length - 1) / 2) * F * pitch);
  });
  ctx.restore();
}
