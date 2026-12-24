import { useEffect, useRef, useState } from 'react';
import { ar } from '../lib/platform.js';
import { Button, Frame, Icon, useUi } from '../ui.jsx';
import SaveButtons from './SaveButtons.jsx';

const mmss = s => ar(`${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);

export default function VideoDone({ file, duration, noSound, lostSound, width, height, took }) {
  const { nav } = useUi();
  const v = useRef();
  const [url, setUrl] = useState();
  const [on, setOn] = useState(false);
  const [t, setT] = useState(0);
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  const toggle = () => { const e = v.current; e.paused ? e.play().catch(() => {}) : e.pause(); };
  return (
    <main className="screen done">
      <div className="ready"><i><Icon n="check" size={24} w={2.6} /></i><div><h1>الفيديو جاهز</h1><p className="soft">{ar(duration.toFixed(1))} ث · {ar(Math.max(1, Math.round(file.size / 1048576)))} ميغابايت · {ar(width)}×{ar(height)}</p><p className="soft">استغرق التجهيز {ar(Math.round(took))} ثانية</p></div></div>
      {noSound && <p className="amber">جهازك لم يدعم ترميز الصوت، فخرج الفيديو بدون صوت.</p>}
      {lostSound && <p className="amber">تعذّرت قراءة أحد الأصوات، فخرج الفيديو بدونه.</p>}
      <Frame w={width} h={height}>
        {url && <video ref={v} src={url + '#t=0.001'} playsInline preload="auto" onClick={toggle} onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => setOn(false)} onTimeUpdate={e => setT(e.target.currentTime)} />}
        {!on && <button type="button" className="playbig" onClick={toggle} aria-label="تشغيل"><Icon n="play" size={30} /></button>}
        <div className="seek" dir="ltr"><span>{mmss(t)}</span><input type="range" min="0" max={duration} step="0.05" value={t} aria-label="موضع التشغيل" style={{ '--p': t / duration * 100 + '%' }} onChange={e => { v.current.currentTime = +e.target.value; setT(+e.target.value); }} /><span>{mmss(duration)}</span></div>
      </Frame>
      <SaveButtons file={file} what="الفيديو" />
      <Button kind="bare" icon="plus" onClick={nav.home}>فيديو جديد</Button>
    </main>
  );
}
