import { useEffect, useRef, useState } from 'react';
import { START, drawBatch, free } from '../lib/batch.js';
import { loadPhoto } from '../lib/post.js';
import { clampFrame, useFraming } from '../lib/useFraming.js';
import { Button, Frame, Icon, Tabs, Top, useUi } from '../ui.jsx';
import { FITS } from './Batch.jsx';

/** One photo of the batch, large: move it, zoom it, or take it out. */
export default function BatchPhoto({ item, f, overlay, onChange, onRemove }) {
  const { nav } = useUi();
  const [photo, setPhoto] = useState(item.thumb);      // the small copy until the large one is open
  const [frame, setFrame] = useState(item.frame);
  const [whole, setWhole] = useState(item.whole);
  const cv = useRef(), pad = useRef();
  const w = 1200, h = Math.round(w * f.h / f.w);

  useEffect(() => {
    let on = true, big = null;
    loadPhoto(item.file, 1600).then(i => { big = i; if (on) setPhoto(i); else free(i); }, () => {});
    return () => { on = false; free(big); };
  }, [item]);
  useEffect(() => {
    const id = requestAnimationFrame(() => cv.current && drawBatch(cv.current.getContext('2d'), { photo, overlay, f, frame, whole }, w));
    return () => cancelAnimationFrame(id);
  }, [photo, overlay, f, frame, whole]);

  const move = v => { const n = clampFrame(v, photo.width, photo.height, f.w, f.h); setFrame(n); onChange({ frame: n }); };
  useFraming(pad, { enabled: !whole, frame, W: f.w, onChange: move, onReset: () => move(START) });
  const framed = !whole && (frame.z !== 1 || frame.x || frame.y);
  return (
    <main className="screen batch">
      <Top title="ضبط الصورة" onBack={nav.back} />
      <Frame w={f.w} h={f.h}>
        <canvas ref={cv} width={w} height={h} role="img" aria-label="معاينة الصورة مع القالب" />
        {!whole && <div className="pad" ref={pad} />}
        {framed ? <button type="button" className="pill reset" style={{ right: 'auto', left: 6 }} onClick={() => move(START)}><Icon n="fit" size={15} />ضبط تلقائي</button> : null}
      </Frame>
      <p className="soft mid tip">{whole ? 'تظهر الصورة كلها، وخلفها نسخة مموّهة منها' : 'اسحب الصورة لتحريكها، وكبّرها بإصبعين'}</p>
      <Tabs items={FITS} value={whole} onChange={v => { setWhole(v); onChange({ whole: v }); }} label="وضع الصورة داخل القالب" />
      <Button icon="check" onClick={nav.back}>تم</Button>
      <Button kind="bare" icon="trash" onClick={() => { onRemove(); nav.back(); }}>حذف من المجموعة</Button>
    </main>
  );
}
