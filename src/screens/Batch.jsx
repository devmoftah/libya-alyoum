import { useEffect, useRef, useState } from 'react';
import { START, drawBatch, frameUrl, frames, free, loadFrame, renderBatch } from '../lib/batch.js';
import { ar, keepAwake } from '../lib/platform.js';
import { loadPhoto } from '../lib/post.js';
import { Button, Icon, Tabs, Top, usePicker, useUi } from '../ui.jsx';

export const FITS = [[false, 'ملء الإطار'], [true, 'الصورة كاملة']];
let nextId = 1;

/** Many photos, one frame: choose the shape, pick the photos, make them all. */
export default function Batch() {
  const { nav, say } = useUi();
  const [f, setF] = useState(frames[0]);
  const [overlay, setOverlay] = useState(null);
  const [items, setItems] = useState([]);              // {id, file, thumb, frame, whole}
  const [whole, setWhole] = useState(false);           // the choice for all photos; each photo can differ
  const [loading, setLoading] = useState(0);           // photos still being opened
  const [job, setJob] = useState(null);                // {done, cancel} while the photos are being made
  const alive = useRef(true), stop = useRef(false), all = useRef([]), fit = useRef(false);
  all.current = items; fit.current = whole;

  useEffect(() => { alive.current = true; return () => { alive.current = false; stop.current = true; all.current.forEach(i => free(i.thumb)); }; }, []);
  useEffect(() => {
    let on = true;
    setOverlay(null);
    loadFrame(f).then(i => on && setOverlay(i), () => on && say('تعذّر تحميل القالب. أعد المحاولة.'));
    return () => { on = false; };
  }, [f, say]);

  const pick = usePicker('image/*', async files => {
    setLoading(files.length);
    let bad = 0;
    for (const file of files) {
      try {
        const thumb = await loadPhoto(file, 420);
        if (!alive.current) return free(thumb);
        setItems(x => [...x, { id: nextId++, file, thumb, frame: START, whole: fit.current }]);
      } catch (e) { console.error(e); bad++; }
      if (!alive.current) return;
      setLoading(n => n - 1);
    }
    if (bad) say(`تعذّرت قراءة ${ar(bad)} من الصور.`);
  }, true);

  const change = (id, p) => setItems(x => x.map(i => i.id === id ? { ...i, ...p } : i));
  const remove = id => setItems(x => x.filter(i => i.id !== id));
  const shape = b => { if (b !== f) { setF(b); setItems(x => x.map(i => ({ ...i, frame: START }))); } };
  const fitAll = v => { setWhole(v); setItems(x => x.map(i => ({ ...i, whole: v }))); };

  const make = async () => {
    stop.current = false;
    const cancel = () => { stop.current = true; setJob(j => j && { ...j, cancel: true }); };
    setJob({ done: 0, stop: cancel });
    nav.hold(cancel);
    const release = keepAwake();
    try {
      const r = await renderBatch(items, f, { onProgress: done => setJob(j => ({ ...j, done })), cancelled: () => stop.current });
      nav.hold(null); setJob(null);
      if (!r) return;
      if (!r.files.length) return say('لم تُجهَّز أي صورة. حاول مرة أخرى بعدد أقل.');
      if (r.failed) say(`تعذّر تجهيز ${ar(r.failed)} من الصور، والباقي جاهز.`);
      nav.push({ name: 'batchDone', files: r.files, f });
    } catch (e) { console.error(e); nav.hold(null); setJob(null); say('تعذّر التوليد. حاول مرة أخرى.'); }
    finally { release(); }
  };

  if (job) return (
    <main className="screen making">
      <div className="pct count" aria-live="polite">{ar(job.done)} من {ar(items.length)}</div>
      <p className="soft mid">جاري وضع القالب على الصور…</p>
      <div className="bar" role="progressbar" aria-valuenow={job.done} aria-valuemin={0} aria-valuemax={items.length} style={{ marginTop: 18 }}><i style={{ width: job.done / items.length * 100 + '%' }} /></div>
      <p className="soft mid">أبقِ الشاشة مفتوحة حتى تنتهي</p>
      <Button kind="line" onClick={job.stop} disabled={job.cancel}>{job.cancel ? 'جاري الإلغاء…' : 'إلغاء'}</Button>
    </main>
  );

  const empty = !items.length && !loading;
  return (
    <main className="screen batch">
      <Top title="مجموعة صور" onBack={nav.back} action={!empty && <button type="button" className="link" onClick={pick} disabled={!!loading}>إضافة صور</button>} />
      <div className="shapes" role="group" aria-label="شكل القالب">
        {frames.map(b => <button type="button" key={b.id} aria-pressed={b === f} onClick={() => shape(b)}><i className={b.id} style={{ '--r': b.w / b.h }} /><span><b>{b.name}</b><small>{ar(b.w)}×{ar(b.h)}</small></span></button>)}
      </div>
      {empty ? <>
        <div className="space" style={{ marginTop: 16 }}><div className="frame sample" style={{ '--r': f.w / f.h }}><img src={frameUrl(f)} alt="" /></div></div>
        <p className="soft mid" style={{ marginTop: 14 }}>اختر الصور، وسيوضع هذا القالب فوقها كلها</p>
      </> : <>
        <Tabs items={FITS} value={whole} onChange={fitAll} label="وضع الصور داخل القالب" />
        <p className="soft mid tip">اضغط على أي صورة لضبطها وحدها</p>
        <div className="photos" style={{ '--r': f.w / f.h, '--n': f.w > f.h ? 2 : 3 }}>
          {items.map((i, n) => (
            <div key={i.id}>
              <Tile item={i} f={f} overlay={overlay} />
              <button type="button" className="open" aria-label={`ضبط الصورة ${ar(n + 1)}`} onClick={() => nav.push({ name: 'batchPhoto', item: i, f, overlay, onChange: p => change(i.id, p), onRemove: () => remove(i.id) })} />
              <button type="button" className="del" aria-label={`حذف الصورة ${ar(n + 1)}`} onClick={() => remove(i.id)}><Icon n="x" size={26} /></button>
            </div>
          ))}
          {Array.from({ length: loading }, (_, n) => <div key={'l' + n}><i className="spin" /></div>)}
        </div>
      </>}
      {empty
        ? <Button icon="image" onClick={pick}>اختر الصور</Button>
        : <Button icon="make" onClick={make} disabled={!!loading || !overlay}>توليد الصور ({ar(items.length)})</Button>}
    </main>
  );
}

function Tile({ item: { thumb, frame, whole }, f, overlay }) {
  const ref = useRef();
  const w = f.w > f.h ? 480 : 360, h = Math.round(w * f.h / f.w);
  useEffect(() => { drawBatch(ref.current.getContext('2d'), { photo: thumb, overlay, f, frame, whole }, w); }, [thumb, overlay, f, frame, whole, w]);
  useEffect(() => { const c = ref.current; return () => free(c); }, []);
  return <canvas ref={ref} width={w} height={h} />;
}
