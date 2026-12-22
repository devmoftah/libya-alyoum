import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';

export const Ui = createContext(null);
export const useUi = () => useContext(Ui);

const P = {
  back: <path d="M9 6l6 6-6 6" />,
  play: <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />,
  stop: <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  down: <><path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 19h14" /></>,
  share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" /></>,
  ios: <><path d="M12 3v12" /><path d="M8 6.5L12 3l4 3.5" /><path d="M7.5 10H6a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18 10h-1.5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  edit: <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" />,
  image: <><rect x="3" y="4.5" width="18" height="15" rx="3" /><circle cx="8.5" cy="9.5" r="1.6" /><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4" /></>,
  make: <><path d="M12 3l1.8 4.6L18 9.5l-4.2 1.9L12 16l-1.8-4.6L6 9.5l4.2-1.9z" /><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></>,
  fit: <path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
};
export const Icon = ({ n, size = 20, w = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
);

export const Button = ({ icon, kind = 'red', children, ...p }) => (
  <button type="button" className={`btn ${kind}`} {...p}>{icon && <Icon n={icon} size={kind === 'red' ? 22 : 20} />}<span>{children}</span></button>
);

export const Top = ({ title, onBack, action }) => (
  <header className="top">
    <button type="button" className="back" onClick={onBack} aria-label="رجوع"><Icon n="back" size={22} /></button>
    <h1>{title}</h1>
    <div className="act">{action}</div>
  </header>
);

/** A rounded frame of the given shape, as large as the free space allows. */
export const Frame = ({ w, h, children, className = '' }) => (
  <div className="space"><div className={`frame ${className}`} style={{ '--r': w / h }}>{children}</div></div>
);

/** Shows a canvas that lives outside React. */
export function CanvasHost({ canvas, label }) {
  const ref = useRef();
  useLayoutEffect(() => { ref.current.append(canvas); }, [canvas]);
  return <div className="canvas" ref={ref} role="img" aria-label={label} />;
}

/** Text field with the kashida (ـ) key. */
export function Field({ label, swatch, value, onChange, hint, multi, bold, enterKeyHint }) {
  const ref = useRef();
  const caret = useRef(null);
  useLayoutEffect(() => {
    if (caret.current != null) { ref.current.setSelectionRange(caret.current, caret.current); caret.current = null; }
    if (multi) { const e = ref.current; e.style.height = 'auto'; e.style.height = Math.min(e.scrollHeight, 84) + 'px'; }
  }, [value, multi]);
  const tatweel = () => {
    const e = ref.current, a = e.selectionStart ?? value.length, b = e.selectionEnd ?? a;
    caret.current = a + 1;
    e.focus();
    onChange(value.slice(0, a) + 'ـ' + value.slice(b));
  };
  const Tag = multi ? 'textarea' : 'input';
  return (
    <label className="field">
      <span className="lab">{swatch && <i style={{ background: swatch }} />}{label}</span>
      <span className="box">
        <Tag ref={ref} dir="rtl" {...(multi ? { rows: 1 } : { type: 'text' })} value={value} placeholder={hint} autoComplete="off" autoCorrect="off" spellCheck={false}
          enterKeyHint={enterKeyHint} className={bold ? 'b' : ''} onChange={e => onChange(e.target.value)}
          onKeyDown={e => { if (!multi && e.key === 'Enter') { e.preventDefault(); const all = [...document.querySelectorAll('.layer:not([hidden]) .box input,.layer:not([hidden]) .box textarea')]; const nx = all[all.indexOf(ref.current) + 1]; nx ? nx.focus() : ref.current.blur(); } }} />
        <button type="button" aria-label="إضافة مدّ" onPointerDown={e => e.preventDefault()} onClick={e => { e.preventDefault(); tatweel(); }}><i /></button>
      </span>
    </label>
  );
}

export function Confirm({ title, text, yes, no, onYes, onNo }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className="confirm" onCancel={e => { e.preventDefault(); onNo(); }}>
      <h2>{title}</h2><p>{text}</p>
      <div><button type="button" onClick={onNo} autoFocus>{no}</button><button type="button" className="danger" onClick={onYes}>{yes}</button></div>
    </dialog>
  );
}

/** Opens the phone's own picker (library, camera or files). */
export function usePicker(accept, onFile) {
  const cb = useRef(onFile); cb.current = onFile;
  const [input] = useState(() => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept });
    i.style.display = 'none';
    i.onchange = () => { const f = i.files[0]; i.value = ''; if (f) cb.current(f); };
    return i;
  });
  useEffect(() => { document.body.append(input); return () => input.remove(); }, [input]);
  return () => input.click();
}
