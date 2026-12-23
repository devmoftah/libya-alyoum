import { useCallback, useEffect, useRef, useState } from 'react';
import * as engine from '../lib/engine.js';
import { createPlayer } from '../lib/player.js';
import { ar, clock, fileName, isIOS, keepAwake } from '../lib/platform.js';
import { clampFrame, useFraming } from '../lib/useFraming.js';
import { Button, CanvasHost, Confirm, Field, Frame, Icon, RangeBar, Slider, Tabs, Top, usePicker, useUi } from '../ui.jsx';

const START = { z: 1, x: 0, y: 0 };
const LOAD_ERR = {
  codec: 'هذا الفيديو بصيغة لا يدعمها جهازك. جرّب فيديو آخر أو صدّره بصيغة H.264.',
  read: 'تعذّر فتح هذا الفيديو. جرّب فيديو آخر.',
};
const EXTRA_ERR = {
  noaudio: 'هذا الملف ليس فيه صوت.',
  codec: 'صيغة هذا الصوت غير مدعومة. جرّب MP3 أو M4A.',
  read: 'تعذّر فتح هذا الملف. جرّب ملفاً آخر.',
};
const TABS = [['text', 'النص', 'text'], ['cut', 'القص', 'cut'], ['sound', 'الصوت', 'music'], ['quality', 'الجودة', 'speed']];
const VOL = { clip: 1, extra: 1, outro: 1, start: 0, through: false };
const pc = v => `${ar(Math.round(v * 100))}٪`;
let lastQuality = 'high';                          // remembered while the app is open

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
  const [tab, setTab] = useState('text');
  const [cut, setCut] = useState({ a: 0, b: 1, reps: 1 });
  const [mix, setMix] = useState(VOL);
  const [extra, setExtra] = useState(null);      // {name, file, video, duration} — duration is null while it opens
  const [quality, setQuality] = useState(lastQuality);
  const [showing, setShowing] = useState(null);  // the <video> that is playing with its sound
  const pad = useRef(), source = useRef(file);
  const [player] = useState(() => createPlayer(() => setShowing(null)));
  useEffect(() => () => player.stop(), [player]);

  const open = useCallback(async f => {
    player.stop();
    source.current = f;
    setClip(null); setErr(null); setFrame(START);
    try {
      const c = await engine.load(f);
      setClip(c); setCut({ a: 0, b: c.duration, reps: 1 });
      if (c.lostAudio) say('صوت هذا الفيديو بصيغة غير مدعومة وسيُحذف.');
    } catch (e) { if (e.message !== 'stale') setErr(LOAD_ERR[e.message] || LOAD_ERR.read); }
  }, [say, player]);
  const pick = usePicker('video/*', open);

  const addSound = async (f, video) => {
    player.stop();
    setExtra({ name: video ? 'صوت من فيديو آخر' : f.name, file: f, video, duration: null });
    try {
      const { duration } = await engine.loadExtra(f);
      setExtra(x => ({ ...x, duration })); setMix(m => ({ ...m, start: 0 }));
    } catch (e) { if (e.message !== 'stale') { setExtra(null); say(EXTRA_ERR[e.message] || EXTRA_ERR.read); } }
  };
  const pickMusic = usePicker('audio/*,.mp3,.m4a,.aac,.wav', f => addSound(f, false));
  const pickOther = usePicker('video/*', f => addSound(f, true));
  const dropSound = () => { player.stop(); engine.clearExtra(); setExtra(null); };
  const level = (k, v) => { const m = { ...mix, [k]: v }; setMix(m); player.volumes(m.clip, m.extra); };

  const trim = (a, b, moved) => { player.stop(); setCut(c => ({ ...c, a, b })); engine.seek(moved === 'a' ? a : b); };
  const least = clip ? Math.min(.5, clip.duration) : .5;
  const nudge = (k, d) => k === 'a'
    ? trim(Math.max(0, Math.min(cut.a + d, cut.b - least)), cut.b, 'a')
    : trim(cut.a, Math.min(clip.duration, Math.max(cut.b + d, cut.a + least)), 'b');
  const listen = () => {
    if (showing) return player.stop();
    engine.stopAnim();
    setShowing(player.play({ file: source.current, ...cut, extra: extra?.duration ? extra.file : null, start: mix.start, volume: mix.clip, extraVolume: mix.extra, onError: () => say('تعذّر التشغيل هنا، لكن الرندر يعمل.') }));
  };
  const go = id => { document.activeElement?.blur?.(); player.stop(); engine.stopAnim(); setTab(id); };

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

  const plain = !head.trim() && !sub.trim();       // both lines are optional: the video is then made without them

  const make = async () => {
    document.activeElement?.blur?.();
    player.stop();
    if (long) return say(`${long} أطول من عرض الفيديو. اختصره قليلاً.`);
    setJob({ p: 0, stage: 'audio', left: null });
    nav.hold(() => setAsking(true));
    const release = keepAwake();
    let left = false;
    const watch = () => { if (document.hidden) left = true; };
    document.addEventListener('visibilitychange', watch);
    try {
      const r = await engine.render({ cut, mix, quality });
      nav.hold(null);
      const { blob, ...facts } = r;
      nav.replace({ name: 'videoDone', file: new File([blob], fileName('', 'mp4'), { type: 'video/mp4' }), ...facts });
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
      {showing && <Playing el={showing} at={engine.coverRect(clip.width, clip.height, frame)} />}
      {!job && <div className="pad" ref={pad} />}
      {!clip && !err && <div className="veil"><span className="spin" /><span>جاري فتح الفيديو…</span></div>}
      {err && <div className="veil"><p>{err}</p></div>}
      {!job && clip && <>
        <span className="pill len">{ar(engine.timing(cut).total.toFixed(1))} ث</span>
        {framed ? <button type="button" className="pill reset" onClick={() => move(START)}><Icon n="fit" size={15} />ضبط تلقائي</button> : null}
        {tab === 'cut' || tab === 'sound'
          ? <button type="button" className="pill anim" onClick={listen}><Icon n={showing ? 'stop' : 'play'} size={16} />{showing ? 'إيقاف' : 'تشغيل بالصوت'}</button>
          : <button type="button" className="pill anim" onClick={engine.playAnim}><Icon n={playing ? 'stop' : 'play'} size={16} />{playing ? 'إيقاف المعاينة' : plain ? 'معاينة الحركة' : 'معاينة حركة النص'}</button>}
      </>}
      {job && <span className="thin"><i style={{ width: job.p * 100 + '%' }} /></span>}
    </Frame>
  );

  if (job) {
    const s = { audio: 0, video: 1, finish: 2 }[job.stage];
    const steps = ['تجهيز الصوت', plain ? 'تركيب الشعار والخاتمة' : 'تركيب النص والشعار والخاتمة', 'إنهاء الملف'];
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
  const edge = (k, name) => (
    <div className="edge">
      <span>{name}</span>
      <div dir="ltr">
        <button type="button" onClick={() => nudge(k, -.1)} disabled={!clip} aria-label={`${name} أبكر`}><Icon n="minus" size={18} /></button>
        <b>{clip ? clock(cut[k]) : '—'}</b>
        <button type="button" onClick={() => nudge(k, .1)} disabled={!clip} aria-label={`${name} أبعد`}><Icon n="plus" size={18} /></button>
      </div>
    </div>
  );
  const panel = {
    text: () => <>
      <Field label="العنوان — المربع الأحمر (اختياري)" swatch="#D31717" value={head} onChange={setHead} hint="أجــواء شــتــويــة" enterKeyHint="next" />
      <Field label="السطر الثاني — المربع الأزرق (اختياري)" swatch="#006CFF" value={sub} onChange={setSub} hint="اتركه فارغاً إذا يكفيك العنوان" enterKeyHint="done" />
    </>,
    cut: () => <>
      <div className="edges" dir="ltr">{edge('a', 'البداية')}{edge('b', 'النهاية')}</div>
      <RangeBar max={clip?.duration || 1} a={clip ? cut.a : 0} b={clip ? cut.b : 1} min={least} onChange={clip ? trim : () => {}} />
      <div className="reps"><span>تطويل بالتكرار</span>{[1, 2, 3, 4].map(n => <button type="button" key={n} aria-pressed={cut.reps === n} disabled={!clip} onClick={() => { player.stop(); setCut(c => ({ ...c, reps: n })); }}>{n === 1 ? 'بدون' : `×${ar(n)}`}</button>)}</div>
    </>,
    sound: () => <>
      {extra
        ? <div className="track"><Icon n={extra.video ? 'film' : 'music'} size={18} /><b dir="auto">{extra.name}</b>{extra.duration ? <span>{clock(extra.duration)}</span> : <i className="spin" />}<button type="button" onClick={dropSound} aria-label="حذف الصوت المضاف"><Icon n="x" size={18} /></button></div>
        : <div className="two"><Button kind="line" icon="music" onClick={pickMusic} disabled={!clip}>ملف موسيقى</Button><Button kind="line" icon="film" onClick={pickOther} disabled={!clip}>من فيديو آخر</Button></div>}
      <Slider label={!clip || clip.hasAudio ? 'صوت الفيديو' : 'الفيديو بلا صوت'} value={clip && !clip.hasAudio ? 0 : mix.clip} text={pc(clip && !clip.hasAudio ? 0 : mix.clip)} disabled={!clip?.hasAudio} onChange={v => level('clip', v)} />
      {extra?.duration ? <Slider label="الصوت المضاف" value={mix.extra} text={pc(mix.extra)} onChange={v => level('extra', v)} /> : null}
      {extra?.duration > 1 && <Slider label="يبدأ من" value={mix.start} max={extra.duration - .5} step={.1} text={clock(mix.start)} onChange={v => { player.stop(); setMix(m => ({ ...m, start: v })); }} />}
      <Slider label="صوت الخاتمة" value={mix.outro} text={pc(mix.outro)} onChange={v => level('outro', v)} />
      {extra?.duration ? <label className="switch"><span>يستمر الصوت المضاف مع الخاتمة</span><input type="checkbox" role="switch" checked={mix.through} onChange={e => setMix(m => ({ ...m, through: e.target.checked }))} /></label> : null}
    </>,
    quality: () => [['high', 'جودة عالية', '١٠٨٠×١٦٠٠ — للنشر الرسمي'], ['fast', 'رندر سريع', '٧٥٦×١١٢٠ — وقت أقل وملف أصغر']].map(([id, name, note]) => (
      <button type="button" key={id} className="option" aria-pressed={quality === id} onClick={() => { lastQuality = id; setQuality(id); }}><i /><span><b>{name}</b><small>{note}</small></span></button>
    )),
  }[tab];

  return (
    <main className="screen edit">
      <Top title="تعديل الفيديو" onBack={nav.back} action={<button type="button" className="link" onClick={pick}>تغيير الفيديو</button>} />
      {preview}
      {long ? <p className="amber mid">{long} أطول من عرض الفيديو. اختصره قليلاً.</p> : <p className="soft mid tip">اسحب الفيديو لتحريكه، وكبّره بإصبعين</p>}
      <Tabs items={TABS} value={tab} onChange={go} label="أدوات التعديل" />
      <div className={`panel ${tab}`}>{panel()}</div>
      <Button icon="make" onClick={make} disabled={!clip || (extra && !extra.duration)}>{plain ? 'رندر بدون نص' : 'رندر الفيديو'}</Button>
    </main>
  );
}

/** The clip itself while it plays, placed exactly where the template puts it. */
function Playing({ el, at: [x, y, w, h] }) {
  const ref = useRef();
  useEffect(() => { ref.current.append(el); }, [el]);
  const p = (v, of) => v / of * 100 + '%';
  return <div className="playing" ref={ref} style={{ '--x': p(x, engine.W), '--y': p(y, engine.H), '--w': p(w, engine.W), '--h': p(h, engine.H) }} />;
}
