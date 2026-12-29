// The channel's daily cards: prayer times and the weather. The cities are part of the design;
// the date, the times, the temperatures and the weather icons are written on it.
// Same measurements and rules as the Android app (lib/daily.dart).
import { TATWEEL, kashidaPoints } from './post.js';

const BASE = import.meta.env.BASE_URL;
export const SIZE = 1600;                       // the picture, square
const DESIGN = 8333;                            // the designer's file: every number below is in its pixels
// The design was made with an older Somar, drawn smaller than Somar Sans, with lower digits.
const LETTERS = .665, DIGITS = .61, WIDER = 1.1;

export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const PRAYERS = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
export const SKIES = [
  ['sun', 'مشمس'], ['partly', 'غائم جزئياً'], ['cloudy', 'غائم'], ['rain', 'ممطر'],
  ['thunder', 'عواصف رعدية'], ['wind', 'رياح'], ['dust', 'غبار'], ['fog', 'ضباب'],
];
export const icon = id => `${BASE}daily/icons/${id}.webp`;

export const daily = {
  prayer: {
    id: 'prayer', name: 'مواقيت الصلاة', cities: ['بنغازي', 'طرابلس', 'سبها'],
    columns: [6032, 4773, 3538, 2267, 992], rows: [4240, 5250, 6208], font: 600,      // centres of the times, and their base lines
  },
  weather: {
    id: 'weather', name: 'أحوال الطقس', cities: ['بنغازي', 'طرابلس', 'سبها', 'مصراتة', 'طبرق'],
    columns: [7371, 5814, 4192, 2634, 1044], icon: { y: 4390, w: 760, h: 680 }, base: 5311, font: 921.6,
  },
};
export const thumb = d => `${BASE}daily/thumbs/${d.id}.jpg`;
export const empty = d => d.cities.map(() => d.id === 'prayer' ? PRAYERS.map(() => '') : { t: '', sky: 'sun' });

// ---------- what is typed ----------
const latin = s => s.replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0);
/** Digits become a time while they are typed: 0514, 514 → 05:14, 245 → 02:45. A digit that cannot be right is left out. */
export function typeTime(s) {
  let d = latin(s).replace(/\D/g, '');
  if (d[0] > '2' || (d[0] === '2' && d[1] > '3')) d = '0' + d;
  if (d[2] > '5') d = d.slice(0, 2);
  d = d.slice(0, 4);
  return d.length > 2 ? d.slice(0, 2) + ':' + d.slice(2) : d;
}
export const isTime = s => /^\d\d:\d\d$/.test(s);
/** A temperature: up to two digits, below zero if it starts with a minus. */
export function typeTemp(s) {
  const v = latin(s).replace(/[−–]/g, '-');
  return (v.trim().startsWith('-') ? '-' : '') + v.replace(/\D/g, '').slice(0, 2);
}
export const isTemp = s => /^-?\d{1,2}$/.test(s);

// ---------- the last numbers, kept on the phone ----------
const key = id => 'daily-' + id;
export function recall(d) {
  try {
    const v = JSON.parse(localStorage.getItem(key(d.id))), cells = empty(d);
    if (!Array.isArray(v?.cells) || v.cells.length !== cells.length) return null;
    return {
      day: String(v.day), cells: cells.map((c, i) => d.id === 'prayer'
        ? c.map((_, j) => isTime(v.cells[i]?.[j]) ? v.cells[i][j] : '')
        : { t: isTemp(v.cells[i]?.t) ? v.cells[i].t : '', sky: SKIES.some(s => s[0] === v.cells[i]?.sky) ? v.cells[i].sky : 'sun' }),
    };
  } catch { return null; }
}
export function remember(d, day, cells) { try { localStorage.setItem(key(d.id), JSON.stringify({ day, cells })); } catch {} }

export const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromKey = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };

// ---------- drawing ----------
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });
const once = {};
/** The background, the fonts, and the icons of the weather. */
export const load = d => once[d.id] ||= (async () => {
  const fonts = [[300, 'DailyLight'], [400, 'DailyRegular'], [500, 'DailyMedium'], [700, 'DailyBold']].map(async ([w, n]) => {
    const f = new FontFace(n, `url(${BASE}fonts/somar-${w}.woff2)`); await f.load(); document.fonts.add(f);
  });
  const skies = d.id === 'weather' ? SKIES.map(async ([id]) => [id, await picture(icon(id))]) : [];
  const [back, all] = await Promise.all([picture(`${BASE}daily/${d.id}.webp`), Promise.all(skies), ...fonts]);
  return { back, skies: Object.fromEntries(all) };
})().catch(e => { delete once[d.id]; throw e; });

const mctx = document.createElement('canvas').getContext('2d');
/** One line from the right edge, made of runs [text, font, size, wider], stretched with kashida to the width of the design. */
function line(c, runs, right, y, width, gap) {
  const words = runs.map(([w, font, size, sx = 1]) => ({ w, font, size, sx, pts: kashidaPoints(w) }));
  const measure = () => {
    let x = 0;
    words.forEach((o, i) => {
      mctx.font = `${o.size}px ${o.font}`; mctx.direction = 'rtl';
      const s = o.n ? [...o.w].map((ch, j) => ch + TATWEEL.repeat(o.n[j + 1] || 0)).join('') : o.w;
      o.s = s; o.x = x; x += mctx.measureText(s).width * o.sx;
      if (i < words.length - 1) x += gap;
    });
    return x;
  };
  const spots = [];
  for (let r = 0; r < 12; r++) for (const o of words) if (r < o.pts.length) spots.push([o, o.pts[r]]);
  // round after round over every join, as the designer did by hand
  for (let more = 0; more < 5 && spots.length; more++) for (const [o, at] of spots) {
    (o.n ||= {})[at] = (o.n[at] || 0) + 1;
    if (measure() > width) o.n[at]--;
  }
  const k = Math.min(1, width / measure());
  c.save(); c.translate(right, y); c.scale(k, k); c.textAlign = 'right'; c.direction = 'rtl';
  for (const o of words) { c.save(); c.translate(-o.x, 0); c.scale(o.sx, 1); c.font = `${o.size}px ${o.font}`; c.fillText(o.s, 0, 0); c.restore(); }
  c.restore();
}

/** Draws one card in SIZE pixels. What is still missing is drawn faintly as dashes. */
export function drawDaily(c, d, { back, skies }, day, cells) {
  c.save();
  c.imageSmoothingQuality = 'high';
  c.drawImage(back, 0, 0, SIZE, SIZE);
  c.scale(SIZE / DESIGN, SIZE / DESIGN);
  c.textBaseline = 'alphabetic';
  const name = DAYS[day.getDay()];
  if (d.id === 'prayer') {
    c.fillStyle = '#F2F2F2';
    line(c, [[name, 'DailyRegular', 532.7 * LETTERS], [String(day.getDate()), 'DailyMedium', 846.6 * DIGITS, WIDER], [MONTHS[day.getMonth()], 'DailyRegular', 532.7 * LETTERS]], 5765, 2237, 3219, 70);
    c.textAlign = 'center'; c.direction = 'ltr'; c.font = `${d.font * DIGITS}px DailyMedium`;
    cells.forEach((row, i) => row.forEach((t, j) => {
      const ok = isTime(t);
      c.globalAlpha = ok ? 1 : .4;
      c.fillStyle = j ? '#fff' : '#AEBFFF';
      c.save(); c.translate(d.columns[j], d.rows[i]); c.scale(WIDER, 1); c.fillText(ok ? t : '--:--', 0, 0); c.restore();
    }));
  } else {
    c.fillStyle = '#fff';
    line(c, [['يوم', 'DailyRegular', 485.4 * LETTERS], [name, 'DailyBold', 485.4 * LETTERS]], 6095, 6562, 1605, 62);
    // the year stands on the left, so the date reads from the right like the words before it
    line(c, [['الموافق', 'DailyLight', 485.4 * LETTERS], [`${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`, 'DailyRegular', 485.4 * DIGITS, WIDER]], 4198, 6546, 2800, 62);
    c.direction = 'ltr'; c.textAlign = 'left'; c.font = `${d.font * DIGITS}px DailyBold`; c.strokeStyle = '#fff'; c.lineWidth = 35;
    cells.forEach(({ t, sky }, i) => {
      const { y, w, h } = d.icon, x = d.columns[i];
      c.drawImage(skies[sky], x - w / 2, y - h / 2, w, h);
      const ok = isTemp(t), s = ok ? String(+t).replace('-', '\u2212') : '--';
      c.globalAlpha = ok ? 1 : .4;
      // the degree ring stands on the left of the number, as in the design; the two are centred together
      const wide = c.measureText(s).width * WIDER, left = x + 10 - (wide + 135) / 2;
      c.save(); c.translate(left + 135, d.base); c.scale(WIDER, 1); c.fillText(s, 0, 0); c.restore();
      c.beginPath(); c.arc(left + 55, d.base - 426, 37, 0, 7); c.stroke();
      c.globalAlpha = 1;
    });
  }
  c.restore();
}

export async function renderDaily(d, art, day, cells) {
  const c = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  drawDaily(c.getContext('2d'), d, art, day, cells);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('png');
  return blob;
}
