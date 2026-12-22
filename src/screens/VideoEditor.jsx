import { useCallback, useEffect, useRef, useState } from 'react';
import * as engine from '../lib/engine.js';
import { ar, fileName, isIOS, keepAwake } from '../lib/platform.js';
import { clampFrame, useFraming } from '../lib/useFraming.js';
import { Button, CanvasHost, Confirm, Field, Frame, Icon, Top, usePicker, useUi } from '../ui.jsx';

const START = { z: 1, x: 0, y: 0 };
const LOAD_ERR = {
  codec: 'هذا الفيديو بصيغة لا يدعمها جهازك. جرّب فيديو آخر أو صدّره بصيغة H.264.',
  read: 'تعذّر فتح هذا الفيديو. جرّب فيديو آخر.',
};

/** Write the text over the chosen video, then make it — one screen in two phases. */
export default function VideoEditor({ file }) {
  const { nav, say } = useUi();
  const [head, setHead] = useState('');
  const [sub, setSub] = useState('');
  const [clip, setClip] = useState(null);
  const [err, setErr] = useState(null);
  const [frame, setFrame] = useState(START);
  const [playing, setPlaying] = useState(false);
  const [job, setJob] = useState(null);          // {p, stage, left} while the video is being made
  const [asking, setAsking] = useState(false);
  const pad = useRef();

  const open = useCallback(async f => {
    setClip(null); setErr(null); setFrame(START);
    try {
      const c = await engine.load(f);
      setClip(c);
      if (c.lostAudio) say('صوت هذا الفيديو بصيغة غير مدعومة وسيُحذف.');
    } catch (e) { if (e.message !== 'stale') setErr(LOAD_ERR[e.message] || LOAD_ERR.read); }
  }, [say]);
  const pick = usePicker('video/*', open);

  useEffect(() => { open(file); return () => engine.reset(); }, [file, open]);
  useEffect(() => { engine.setText(head, sub); }, [head, sub]);
  useEffect(() => engine.subscribe(m => {
    if (m.type === 'anim') setPlaying(m.playing);
    if (m.type === 'progress') setJob(m);
  }), []);

  const move = f => { if (!clip) return; const n = clampFrame(f, clip.width, clip.height, engine.W, engine.H); setFrame(n); engine.setFrame(n); };
  const framed = frame.z !== 1 || frame.x || frame.y;
  useFraming(pad, { enabled: !!clip && !job, frame, W: engine.W, onChange: move, onReset: () => move(START) });

  const long = clip && (engine.tooLong('head', head) ? 'العنوان' : engine.tooLong('sub', sub) ? 'السطر الثاني' : null);

  const make = async () => {
    document.activeElement?.blur?.();
    if (!head.trim()) return say('اكتب العنوان أولاً.');
    if (long) return say(`${long} أطول من عرض الفيديو. اختصره قليلاً.`);
    setJob({ p: 0, stage: 'audio', left: null });
    nav.hold(() => setAsking(true));
    const release = keepAwake();
    let left = false;
    const watch = () => { if (document.hidden) left = true; };
    document.addEventListener('visibilitychange', watch);
    try {
      const r = await engine.render();
      nav.hold(null);
      nav.replace({ name: 'videoDone', file: new File([r.blob], fileName('', 'mp4'), { type: 'video/mp4' }), duration: r.duration, noSound: r.noSound });
    } catch (e) {
      nav.hold(null); setJob(null); setAsking(false);
      if (e.message === 'cancelled') return;
      console.error(e);
      say(e.message === 'noenc'
        ? (isIOS ? 'جهازك لا يدعم صناعة الفيديو. حدّث نظام الآيفون ثم حاول مرة أخرى.' : 'هذا المتصفح لا يدعم صناعة الفيديو. افتح الرابط في أحدث نسخة من Chrome.')
        : left ? 'توقّف التجهيز لأنك خرجت من التطبيق. أعد المحاولة وأبقِ الشاشة مفتوحة.'
        : 'حدث خطأ أثناء صناعة الفيديو. حاول مرة أخرى.');
    } finally { release(); document.removeEventListener('visibilitychange', watch); }
  };

  const preview = (
    <Frame w={engine.W} h={engine.H}>
      <CanvasHost canvas={engine.canvas} label="معاينة الفيديو مع النص" />
      {!job && <div className="pad" ref={pad} />}
      {!clip && !err && <div className="veil"><span className="spin" /><span>جاري فتح الفيديو…</span></div>}
      {err && <div className="veil"><p>{err}</p></div>}
      {!job && clip && <>
        <span className="pill len">{ar(clip.total.toFixed(1))} ث</span>
        {framed ? <button type="button" className="pill reset" onClick={() => move(START)}><Icon n="fit" size={15} />ضبط تلقائي</button> : null}
        <button type="button" className="pill anim" onClick={engine.playAnim}><Icon n={playing ? 'stop' : 'play'} size={16} />{playing ? 'إيقاف المعاينة' : 'معاينة حركة النص'}</button>
      </>}
      {job && <span className="thin"><i style={{ width: job.p * 100 + '%' }} /></span>}
    </Frame>
  );

  if (job) {
    const s = { audio: 0, video: 1, finish: 2 }[job.stage];
    const steps = ['تجهيز الصوت', 'تركيب النص والشعار والخاتمة', 'إنهاء الملف'];
    return (
      <main className="screen making">
        <h1>جاري صناعة الفيديو</h1>
        {preview}
        <div className="pct" aria-live="off">{ar(Math.round(job.p * 100))}٪</div>
        <div className="bar" role="progressbar" aria-valuenow={Math.round(job.p * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: job.p * 100 + '%' }} /></div>
        <p className="soft mid">{job.left == null ? 'جاري التجهيز…' : `باقي حوالي ${ar(Math.ceil(job.left))} ثانية`} · أبقِ الشاشة مفتوحة</p>
        <ol className="steps">{steps.map((t, i) => <li key={t} className={i < s ? 'ok' : i === s ? 'now' : ''}>{i < s ? <Icon n="check" w={2.6} /> : <b />}{t}</li>)}</ol>
        <Button kind="line" onClick={() => setAsking(true)}>إلغاء</Button>
        {asking && <Confirm title="إلغاء صناعة الفيديو؟" text="سيتوقف التجهيز ولن يُحفظ شيء." yes="إلغاء الفيديو" no="متابعة" onNo={() => setAsking(false)} onYes={() => { setAsking(false); engine.cancel(); }} />}
      </main>
    );
  }
  return (
    <main className="screen edit">
      <Top title="تعديل النص" onBack={nav.back} action={<button type="button" className="link" onClick={pick}>تغيير الفيديو</button>} />
      {preview}
      {long ? <p className="amber mid">{long} أطول من عرض الفيديو. اختصره قليلاً.</p> : <p className="soft mid tip">اسحب الفيديو لتحريكه، وكبّره بإصبعين</p>}
      <Field label="العنوان — المربع الأحمر" swatch="#D31717" value={head} onChange={setHead} hint="أجــواء شــتــويــة" enterKeyHint="next" />
      <Field label="السطر الثاني — المربع الأزرق" swatch="#006CFF" value={sub} onChange={setSub} hint="اتركه فارغاً إذا يكفيك العنوان" enterKeyHint="done" />
      <Button icon="make" onClick={make} disabled={!clip}>رندر الفيديو</Button>
    </main>
  );
}
