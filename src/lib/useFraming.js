import { useEffect, useRef } from 'react';

/** Keeps the picture covering the frame: zoom 1–4, offset in output pixels. */
export function clampFrame(f, sw, sh, W, H) {
  const z = Math.min(4, Math.max(1, f.z)), s = Math.max(W / sw, H / sh) * z;
  const mx = Math.max(0, (sw * s - W) / 2), my = Math.max(0, (sh * s - H) / 2);
  return { z, x: Math.min(mx, Math.max(-mx, f.x)), y: Math.min(my, Math.max(-my, f.y)) };
}

/** Drag to move, pinch to zoom around the fingers, double-tap to reset. `box`: what positions are counted from, when `ref` itself moves. */
export function useFraming(ref, { enabled, box, frame, W, min = 1, max = 4, onChange, onReset }) {
  const live = useRef();
  live.current = { frame, onChange, onReset, W, min, max };
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const pts = new Map();
    let start = null, tap = 0, moved = false;
    const read = () => {
      const p = [...pts.values()], r = (box?.current ?? el).getBoundingClientRect(), k = live.current.W / r.width;
      const cx = p.reduce((a, q) => a + q.x, 0) / p.length, cy = p.reduce((a, q) => a + q.y, 0) / p.length;
      return { x: (cx - r.left - r.width / 2) * k, y: (cy - r.top - r.height / 2) * k, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
    };
    const begin = () => { start = pts.size ? { ...read(), f: live.current.frame } : null; };
    const down = e => {
      try { el.setPointerCapture(e.pointerId); } catch {}
      if (!pts.size) moved = false;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); begin();
      if (pts.size > 1) moved = true;
    };
    const move = e => {
      if (!pts.has(e.pointerId) || !start) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const n = read(), f = start.f, { min, max } = live.current;
      const z = Math.min(max, Math.max(min, f.z * (start.d && n.d ? n.d / start.d : 1))), q = z / f.z;
      if (Math.hypot(n.x - start.x, n.y - start.y) > 12) moved = true;
      live.current.onChange({ z, x: n.x - (start.x - f.x) * q, y: n.y - (start.y - f.y) * q });
    };
    const up = e => {
      if (!pts.delete(e.pointerId)) return;
      begin();
      if (pts.size || moved || e.type === 'pointercancel') return;
      const now = performance.now();
      if (now - tap < 320) { tap = 0; live.current.onReset(); } else tap = now;
    };
    const wheel = e => { e.preventDefault(); const f = live.current.frame; live.current.onChange({ ...f, z: f.z * Math.exp(-e.deltaY / 400) }); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel);
    };
  }, [enabled]);
}
