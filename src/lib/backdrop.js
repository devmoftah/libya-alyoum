// A blurred copy of a photo, shown behind it when all of the photo must stay visible.
// Safari has no canvas blur, so it is done by hand on a tiny copy that is then drawn large.
const made = new WeakMap();      // photo → {key, canvas}: dragging redraws the same one

export function backdrop(photo, width, height) {
  const key = width + 'x' + height, hit = made.get(photo);
  if (hit?.key === key) return hit.canvas;
  const W = 128, H = Math.round(W * height / width);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = canvas.getContext('2d', { willReadFrequently: true });
  const s = Math.max(W / photo.width, H / photo.height) * 1.15, w = photo.width * s, h = photo.height * s;
  x.imageSmoothingQuality = 'high';
  x.drawImage(photo, (W - w) / 2, (H - h) / 2, w, h);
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
  made.set(photo, { key, canvas });
  return canvas;
}

/** Paints it over the whole picture, a little darker so the photo stands out. */
export function drawBackdrop(c, photo, width, height) {
  c.drawImage(backdrop(photo, width, height), 0, 0, width, height);
  c.fillStyle = '#00000059';
  c.fillRect(0, 0, width, height);
}
