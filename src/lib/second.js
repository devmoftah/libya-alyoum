// The second photo of a post, e.g. a decision over the picture of the institution:
// a white-edged print above the first photo and the template's shade, but behind the card, its label and the logo.
import { OPEN, PH, PW } from './postSize.js';

const EDGE = 10, ROUND = 12;
export const SECOND = { z: 1, x: -270, y: (OPEN - PH) / 2 };   // left of the open part, away from the logo
export const SECOND_ZOOM = { min: .4, max: 4 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Its centre stays in the open part, so it can never be lost behind the card. */
export const clampSecond = f => ({ z: clamp(f.z, SECOND_ZOOM.min, SECOND_ZOOM.max), x: clamp(f.x, -PW / 2, PW / 2), y: clamp(f.y, -PH / 2, OPEN - PH / 2) });

/** Where it lands with its white edge: [x, y, w, h] in output pixels. */
export function secondRect({ photo, place }) {
  const s = Math.min(440 / photo.width, 500 / photo.height) * place.z, w = photo.width * s + 2 * EDGE, h = photo.height * s + 2 * EDGE;
  return [PW / 2 + place.x - w / 2, PH / 2 + place.y - h / 2, w, h];
}

/** The template without its black shade above the card; towards the bottom the shade comes back, so a long print fades out there. */
const fronts = new WeakMap();
function front(template) {
  if (fronts.has(template)) return fronts.get(template);
  const canvas = layer();
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.drawImage(template, 0, 0, PW, PH);
  const im = c.getImageData(0, 0, PW, PH), d = im.data;
  for (let y = 0, i = 0; y < PH; y++) {
    const shade = clamp((y - 640) / 520, 0, 1);
    for (let x = 0; x < PW; x++, i += 4) d[i + 3] *= Math.max(shade, clamp((Math.max(d[i], d[i + 1], d[i + 2]) - 24) / 24, 0, 1));
  }
  c.putImageData(im, 0, 0);
  // a soft shade around the logo keeps its white part readable on white paper
  const out = layer(), o = out.getContext('2d');
  o.save();
  o.beginPath(); o.rect(0, 0, PW, 240); o.clip();
  o.shadowColor = '#000000a6'; o.shadowBlur = 24;
  o.drawImage(canvas, 0, 0); o.drawImage(canvas, 0, 0);
  o.restore();
  o.drawImage(canvas, 0, 0);
  canvas.width = canvas.height = 0;
  fronts.set(template, out);
  return out;
}

const layer = () => Object.assign(document.createElement('canvas'), { width: PW, height: PH });
let sheet = null;                                     // the print is put together here, then drawn on the post
const outline = (c, [x, y, w, h]) => {                // no roundRect before iOS 16
  c.beginPath(); c.moveTo(x + w / 2, y);
  c.arcTo(x + w, y, x + w, y + h, ROUND); c.arcTo(x + w, y + h, x, y + h, ROUND);
  c.arcTo(x, y + h, x, y, ROUND); c.arcTo(x, y, x + w, y, ROUND);
  c.closePath();
};

/** Under the template: only the shadow is seen in the end. */
export function drawSecondShadow(c, second) {
  c.save();
  c.shadowColor = '#000000b3'; c.shadowBlur = 36; c.shadowOffsetY = 10;
  c.fillStyle = '#fff';
  outline(c, secondRect(second)); c.fill();
  c.restore();
}
/** Over the template; where the card, its label or the logo is, the print takes their colours. */
export function drawSecond(c, second, template) {
  const r = secondRect(second), [x, y, w, h] = r, s = (sheet ??= layer()).getContext('2d');
  s.save();
  s.clearRect(0, 0, PW, PH);
  s.imageSmoothingQuality = 'high';
  outline(s, r); s.fillStyle = '#fff'; s.fill();
  s.drawImage(second.photo, x + EDGE, y + EDGE, w - 2 * EDGE, h - 2 * EDGE);
  s.globalCompositeOperation = 'source-atop';
  s.drawImage(front(template), 0, 0);
  s.restore();
  c.drawImage(sheet, 0, 0);
}
