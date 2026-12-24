import { useRef } from 'react';
import { PH, PW } from '../lib/postSize.js';
import { SECOND, SECOND_ZOOM, secondRect } from '../lib/second.js';
import { useFraming } from '../lib/useFraming.js';
import { Icon } from '../ui.jsx';

const pc = (v, of) => v / of * 100 + '%';
const inside = v => `clamp(15px, ${v}, calc(100% - 15px))`;      // the knobs stay on the picture

/** The touch layer over the second photo: drag to move, two fingers or the corner to resize. `box` is the whole preview. */
export default function SecondPhoto({ second, box, on, onSelect, onChange, onRemove }) {
  const body = useRef(), grip = useRef(null);
  const { place } = second, [x, y, w, h] = secondRect(second);
  useFraming(body, { enabled: true, box, frame: place, W: PW, ...SECOND_ZOOM, onChange, onReset: () => onChange(SECOND) });

  const reach = e => {                                 // distance from the photo's centre
    const r = box.current.getBoundingClientRect(), k = r.width / PW;
    return Math.hypot(e.clientX - r.left - r.width / 2 - place.x * k, e.clientY - r.top - r.height / 2 - place.y * k);
  };
  const down = e => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} grip.current = { d: Math.max(8, reach(e)), z: place.z }; };
  const move = e => { if (grip.current) onChange({ ...place, z: grip.current.z * reach(e) / grip.current.d }); };
  const up = () => { grip.current = null; };
  const key = e => { const d = { ArrowUp: 1.1, ArrowRight: 1.1, ArrowDown: 1 / 1.1, ArrowLeft: 1 / 1.1 }[e.key]; if (d) { e.preventDefault(); onChange({ ...place, z: place.z * d }); } };
  return <>
    <div ref={body} className={on ? 'second on' : 'second'} onPointerDown={onSelect} style={{ left: pc(x, PW), top: pc(y, PH), width: pc(w, PW), height: pc(h, PH) }} />
    {on && <>
      <button type="button" className="knob" style={{ left: inside(pc(x, PW)), top: inside(pc(y, PH)) }} onClick={onRemove} aria-label="حذف الصورة الثانية"><Icon n="x" size={16} w={2.6} /></button>
      <button type="button" className="knob grip" style={{ left: inside(pc(x + w, PW)), top: inside(pc(y + h, PH)) }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} aria-label="تكبير الصورة الثانية وتصغيرها"><Icon n="resize" size={16} w={2.4} /></button>
    </>}
  </>;
}
