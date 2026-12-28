import { useEffect, useRef, useState } from 'react';
import { FILL, PH, PW, WHOLE, clampPhoto, drawPost, layoutText, loadFonts, loadPhoto, loadTemplate, renderPost, templates } from '../lib/post.js';
import { fileName } from '../lib/platform.js';
import { SECOND, clampSecond } from '../lib/second.js';
import { useFraming } from '../lib/useFraming.js';
import { Button, FITS, Field, Frame, Icon, Tabs, Top, usePicker, useUi } from '../ui.jsx';
import SecondPhoto from './SecondPhoto.jsx';

const START = [FILL, WHOLE];

export default function PostEditor({ initial }) {
  const { nav, say } = useUi();
  const [t, setT] = useState(() => templates.find(x => x.id === initial) || templates[0]);
  const [imgs, setImgs] = useState({});
  const [fonts, setFonts] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [whole, setWhole] = useState(false);
  const [frames, setFrames] = useState(START);         // each way keeps its own framing
  const frame = frames[+whole];
  const [second, setSecond] = useState(null);          // {photo, place}: a photo over the first one, e.g. a decision
  const [held, setHeld] = useState(false);             // its handles are shown
  const [bold, setBold] = useState('');
  const [rest, setRest] = useState('');
  const [justify, setJustify] = useState(true);
  const [busy, setBusy] = useState(false);
  const cv = useRef(), pad = useRef(), chips = useRef();
  const template = imgs[t.id];

  useEffect(() => { loadFonts().then(() => setFonts(true), () => say('تعذّر تحميل الخط. أعد فتح التطبيق.')); }, [say]);
  useEffect(() => { let on = true; loadTemplate(t).then(i => on && setImgs(m => ({ ...m, [t.id]: i })), () => on && say('تعذّر تحميل القالب. أعد المحاولة.')); return () => { on = false; }; }, [t, say]);
  useEffect(() => {
    if (!fonts || !template) return;
    const id = requestAnimationFrame(() => cv.current && drawPost(cv.current.getContext('2d'), { t, template, photo, frame, whole, second, bold, rest, justify }));
    return () => cancelAnimationFrame(id);
  }, [fonts, template, t, photo, frame, whole, second, bold, rest, justify]);

  useEffect(() => { chips.current.querySelector('[aria-pressed=true]').scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, [t]);

  const pick = usePicker('image/*', async f => {
    setBusy('photo');
    try { setPhoto(await loadPhoto(f)); setFrames(START); } catch (e) { console.error(e); say('تعذّر فتح الصورة. جرّب صورة أخرى.'); }
    setBusy(false);
  });
  const pickSecond = usePicker('image/*', async f => {
    setBusy('photo');
    try { const p = await loadPhoto(f, 2000); setSecond(s => ({ photo: p, place: s?.place ?? SECOND })); setHeld(true); } catch (e) { console.error(e); say('تعذّر فتح الصورة. جرّب صورة أخرى.'); }
    setBusy(false);
  });
  const move = f => photo && setFrames(x => x.map((old, i) => i === +whole ? clampPhoto(photo, f, whole) : old));
  const reset = () => move(START[+whole]);
  const live = t.photo && !!photo;
  useFraming(pad, { enabled: live, frame, W: PW, onChange: move, onReset: reset });
  const framed = live && ['z', 'x', 'y'].some(k => frame[k] !== START[+whole][k]);

  const text = bold.trim() || rest.trim();
  const over = fonts && t.text && text && layoutText(t, bold, rest, justify).over;
  const save = async () => {
    document.activeElement?.blur?.();
    if (t.photo && !photo) return say('اختر صورة الخبر أولاً.');
    if (t.text && !text) return say('اكتب نص الخبر أولاً.');
    if (over) return say('النص أطول من البطاقة. اختصره قليلاً.');
    setBusy('save');
    try {
      const blob = await renderPost({ t, template, photo, frame, whole, second, bold, rest, justify });
      nav.push({ name: 'postDone', file: new File([blob], fileName('post-', 'png'), { type: 'image/png' }) });
    } catch (e) { console.error(e); say('حدث خطأ أثناء تجهيز الصورة. حاول مرة أخرى.'); }
    setBusy(false);
  };

  return (
    <main className="screen edit post">
      <Top title="منشور صورة" onBack={nav.back} action={t.photo && <button type="button" className="link" onClick={pick}>{!photo ? 'اختر صورة' : second ? 'تغيير الخلفية' : 'تغيير الصورة'}</button>} />
      <div className="chips" ref={chips} role="group" aria-label="القالب">
        {templates.map(x => <button type="button" key={x.id} aria-pressed={x.id === t.id} onClick={() => setT(x)}><i style={{ background: x.swatch }} />{x.name}</button>)}
      </div>
      <Frame w={PW} h={PH}>
        <canvas ref={cv} width={PW} height={PH} role="img" aria-label="معاينة المنشور" />
        {live && <div className="pad" ref={pad} onPointerDown={() => setHeld(false)} />}
        {live && second && <SecondPhoto second={second} box={pad} on={held} onSelect={() => setHeld(true)} onChange={f => setSecond(s => s && { ...s, place: clampSecond(f) })} onRemove={() => { setSecond(null); setHeld(false); }} />}
        {(!template || !fonts) && <div className="veil"><span className="spin" /></div>}
        {t.photo && !photo && template && <button type="button" className="pill add" onClick={pick}><Icon n="image" />{busy === 'photo' ? 'جاري الفتح…' : 'اختر صورة الخبر'}</button>}
        {framed ? <button type="button" className="pill reset" onClick={reset}><Icon n="fit" size={15} />ضبط تلقائي</button> : null}
      </Frame>
      {over ? <p className="amber mid">النص أطول من البطاقة. اختصره قليلاً.</p> : live && <p className="soft mid tip">{second ? 'اسحب أي صورة لتحريكها، وكبّر الثانية من زاويتها' : 'اسحب الصورة لتحريكها، وكبّرها بإصبعين'}</p>}
      {live && <div className="photorow">
        <Tabs items={FITS} value={whole} onChange={setWhole} label="وضع الصورة داخل القالب" />
        <button type="button" onClick={pickSecond} disabled={!!busy}><Icon n="layers" size={17} />{second ? 'تغيير الثانية' : 'صورة ثانية'}</button>
      </div>}
      {t.text ? <>
        <Field label="الكلمات البارزة — بخط عريض" value={bold} onChange={setBold} hint="مجلس النواب" bold enterKeyHint="next" />
        <Field label="بقية الخبر" value={rest} onChange={setRest} hint="يعقد جلسة لمناقشة…" multi />
        <label className="switch"><span>مدّ الأسطر تلقائياً لتملأ عرض البطاقة</span><input type="checkbox" role="switch" checked={justify} onChange={e => setJustify(e.target.checked)} /></label>
      </> : <p className="soft mid">هذا القالب جاهز كما هو، ولا يحتاج إلى صورة أو نص</p>}
      <Button icon="image" onClick={save} disabled={!!busy || !template || !fonts}>{busy === 'save' ? 'جاري التجهيز…' : 'تجهيز الصورة'}</Button>
    </main>
  );
}
