import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ui } from './ui.jsx';
import Home from './screens/Home.jsx';
import VideoEditor from './screens/VideoEditor.jsx';
import VideoDone from './screens/VideoDone.jsx';
import PostEditor from './screens/PostEditor.jsx';
import PostDone from './screens/PostDone.jsx';
import Batch from './screens/Batch.jsx';
import BatchPhoto from './screens/BatchPhoto.jsx';
import BatchDone from './screens/BatchDone.jsx';
import Daily from './screens/Daily.jsx';

// Screens form a stack that follows the browser history, so the iPhone's back swipe works.
export default function App() {
  const [stack, setStack] = useState([{ name: 'home' }]);
  const guard = useRef(null);      // a screen can hold "back" (while a video is being made)
  const depth = useRef(1);
  depth.current = stack.length;

  useEffect(() => {
    history.replaceState({ d: 1 }, '');
    const pop = e => {
      const d = e.state?.d ?? 1;
      if (guard.current && d < depth.current) { history.pushState({ d: depth.current }, ''); guard.current(); return; }
      setStack(s => s.slice(0, Math.max(1, Math.min(d, s.length))));
    };
    addEventListener('popstate', pop);
    return () => removeEventListener('popstate', pop);
  }, []);

  const push = useCallback(s => { history.pushState({ d: depth.current + 1 }, ''); setStack(x => [...x, s]); }, []);
  const replace = useCallback(s => setStack(x => [...x.slice(0, -1), s]), []);
  const back = useCallback(() => { if (depth.current > 1) history.back(); }, []);
  const home = useCallback(() => { if (depth.current > 1) history.go(1 - depth.current); }, []);
  const hold = useCallback(fn => { guard.current = fn; }, []);
  const nav = useMemo(() => ({ push, replace, back, home, hold }), [push, replace, back, home, hold]);

  const [toast, setToast] = useState(null);
  const say = useCallback(text => setToast(text ? { text, id: Math.random() } : null), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3800); return () => clearTimeout(t); }, [toast]);

  const Screen = { home: Home, video: VideoEditor, videoDone: VideoDone, post: PostEditor, postDone: PostDone, batch: Batch, batchPhoto: BatchPhoto, batchDone: BatchDone, daily: Daily };
  return (
    <Ui.Provider value={{ nav, say }}>
      {stack.map((s, i) => {
        const S = Screen[s.name];
        // the post editor stays alive under its result, so «تعديل» returns to the same work
        return <div className="layer" key={i + s.name} hidden={i !== stack.length - 1} inert={i !== stack.length - 1}><S {...s} active={i === stack.length - 1} /></div>;
      })}
      <div className="toastbox" role="status" aria-live="polite">{toast && <div className="toast" key={toast.id}>{toast.text}</div>}</div>
    </Ui.Provider>
  );
}
