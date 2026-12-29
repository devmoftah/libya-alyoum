import { useEffect, useRef, useState } from 'react';
import { DAYS, MONTHS, PRAYERS, SIZE, SKIES, daily, dayKey, drawDaily, empty, fromKey, icon, isTemp, isTime, load, recall, remember, renderDaily, typeTemp, typeTime } from '../lib/daily.js';
import { ar, fileName } from '../lib/platform.js';
import { Button, Frame, Icon, Top, useUi } from '../ui.jsx';

const long = d => `${DAYS[d.getDay()]} ${ar(d.getDate())} ${MONTHS[d.getMonth()]} ${ar(d.getFullYear())}`;

/** The day's prayer times or weather: the cities are fixed, only the numbers are typed. */
export default function Daily({ kind }) {
  const { nav, say } = useUi();
  const d = daily[kind], prayer = kind === 'prayer';
  const [old] = useState(() => recall(d));
  const [day, setDay] = useState(() => dayKey(new Date()));
  const [cells, setCells] = useState(() => old?.cells || empty(d));
  const [touched, setTouched] = useState(false);
  const [art, setArt] = useState(null);
  const [asked, setAsked] = useState(false);         // missing cells are marked after the first try
  const [sky, setSky] = useState(null);              // the city whose weather is being chosen
  const [busy, setBusy] = useState(false);
  const cv = useRef(), form = useRef();
  const date = fromKey(day);

  useEffect(() => { let on = true; load(d).then(a => on && setArt(a), () => on && say('تعذّر تحميل القالب. أعد فتح التطبيق.')); return () => { on = false; }; }, [d, say]);
  useEffect(() => { if (art) drawDaily(cv.current.getContext('2d'), d, art, fromKey(day), cells); }, [art, d, day, cells]);

  const change = next => { say(''); setCells(next); setTouched(true); remember(d, day, next); };
  const move = n => { const x = fromKey(day); x.setDate(x.getDate() + n); setDay(dayKey(x)); };
  const inputs = () => [...form.current.querySelectorAll('input')];
  /** Goes on to the next box as soon as one is full, so the numbers are typed in one go. */
  const type = (e, put, full) => {
    const v = put(e.target.value);
    if (e.nativeEvent.inputType?.startsWith('delete') || !full(v)) return;
    const all = inputs(), next = all[all.indexOf(e.target) + 1];
    if (next) next.focus(); else e.target.blur();
  };
  const box = (value, label, put, full, ok) => (
    <input value={value} inputMode="numeric" autoComplete="off" aria-label={label} placeholder={prayer ? '--:--' : '--'} dir="ltr" enterKeyHint="next" className={asked && !ok(value) ? 'miss' : ''}
      onFocus={e => { const t = e.target; setTimeout(() => t.select(), 0); }} onChange={e => type(e, put, full)}
      onKeyDown={e => { if (e.key === 'Enter') { const all = inputs(), next = all[all.indexOf(e.target) + 1]; next ? next.focus() : e.target.blur(); } }} />
  );
  const setTime = (i, j) => s => { const v = typeTime(s); change(cells.map((r, a) => a === i ? r.map((t, b) => b === j ? v : t) : r)); return v; };
  const setCity = (i, part) => change(cells.map((c, a) => a === i ? { ...c, ...part } : c));
  const setTemp = i => s => { const t = typeTemp(s); setCity(i, { t }); return t; };
  const step = (i, n) => setCity(i, { t: String(Math.max(-99, Math.min(99, (isTemp(cells[i].t) ? +cells[i].t : 20) + n))) });

  const missing = prayer
    ? cells.flatMap((r, i) => r.flatMap((t, j) => isTime(t) ? [] : [`اكتب موعد ${PRAYERS[j]} في ${d.cities[i]}.`]))
    : cells.flatMap((c, i) => isTemp(c.t) ? [] : [`اكتب درجة الحرارة في ${d.cities[i]}.`]);
  const save = async () => {
    document.activeElement?.blur?.();
    if (missing.length) { setAsked(true); return say(missing[0]); }
    setBusy(true);
    try {
      remember(d, day, cells);
      const blob = await renderDaily(d, art, date, cells);
      nav.push({ name: 'postDone', w: SIZE, h: SIZE, file: new File([blob], fileName(kind + '-', 'png'), { type: 'image/png' }) });
    } catch (e) { console.error(e); say('حدث خطأ أثناء تجهيز الصورة. حاول مرة أخرى.'); }
    setBusy(false);
  };

  return (
    <main className="screen edit daily">
      <Top title={d.name} onBack={nav.back} />
      <Frame w={SIZE} h={SIZE}>
        <canvas ref={cv} width={SIZE} height={SIZE} role="img" aria-label="معاينة الصورة" />
        {!art && <div className="veil"><span className="spin" /></div>}
      </Frame>
      {old && old.day !== day && !touched && <p className="soft mid note">هذه أرقام {long(fromKey(old.day))}. عدّل ما تغيّر.</p>}
      <div className="day">
        <button type="button" onClick={() => move(-1)} aria-label="اليوم السابق"><Icon n="back" /></button>
        <label><b>{long(date)}</b><input type="date" value={day} aria-label="التاريخ" onClick={e => { try { e.target.showPicker(); } catch {} }} onChange={e => e.target.value && setDay(e.target.value)} /></label>
        <button type="button" className="next" onClick={() => move(1)} aria-label="اليوم التالي"><Icon n="back" /></button>
      </div>
      <div ref={form} className={prayer ? 'times' : 'cities'}>
        {prayer ? <>
          <span />{PRAYERS.map(p => <span key={p}>{p}</span>)}
          {d.cities.map((city, i) => [<b key={city}>{city}</b>, ...PRAYERS.map((p, j) => <label key={city + p}>{box(cells[i][j], `${p} في ${city}`, setTime(i, j), isTime, isTime)}</label>)])}
        </> : d.cities.map((city, i) => (
          <div key={city}>
            <b>{city}</b>
            <button type="button" className="sky" onClick={() => { document.activeElement?.blur?.(); setSky(i); }} aria-label={`حالة الطقس في ${city}: ${SKIES.find(s => s[0] === cells[i].sky)[1]}`}><img src={icon(cells[i].sky)} alt="" /></button>
            {box(cells[i].t, `درجة الحرارة في ${city}`, setTemp(i), t => /^-?\d\d$/.test(t), isTemp)}
            <div className="step">
              <button type="button" onClick={() => step(i, 1)} aria-label={`زيادة الحرارة في ${city}`}><Icon n="plus" size={16} /></button>
              <button type="button" onClick={() => step(i, -1)} aria-label={`إنقاص الحرارة في ${city}`}><Icon n="minus" size={16} /></button>
            </div>
          </div>
        ))}
      </div>
      <Button icon="image" onClick={save} disabled={busy || !art}>{busy ? 'جاري التجهيز…' : 'تجهيز الصورة'}</Button>
      {sky != null && <Skies city={d.cities[sky]} value={cells[sky].sky} onPick={s => { setCity(sky, { sky: s }); setSky(null); }} onClose={() => setSky(null)} />}
    </main>
  );
}

function Skies({ city, value, onPick, onClose }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className="confirm skies" onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => e.target === ref.current && onClose()}>
      <h2>حالة الطقس في {city}</h2>
      <div>{SKIES.map(([id, name]) => <button type="button" key={id} aria-pressed={id === value} onClick={() => onPick(id)}><img src={icon(id)} alt="" />{name}</button>)}</div>
    </dialog>
  );
}
