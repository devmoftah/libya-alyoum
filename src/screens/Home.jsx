import { useEffect, useRef, useState } from 'react';
import { Icon, usePicker, useUi } from '../ui.jsx';
import { templates, thumb } from '../lib/post.js';
import { programs } from '../lib/programs.js';
import { daily, thumb as dailyThumb } from '../lib/daily.js';
import { canMakeVideo, installed, isIOS } from '../lib/platform.js';
import * as engine from '../lib/engine.js';

const BASE = import.meta.env.BASE_URL;
const seen = () => { try { return localStorage.getItem('install-hint') === 'off'; } catch { return false; } };

export default function Home() {
  const { nav, say } = useUi();
  const [hint, setHint] = useState(isIOS && !installed && !seen());
  useEffect(() => { engine.ready().catch(() => {}); }, []);
  const tpl = useRef();                          // the program chosen before the video, if any
  const pick = usePicker('video/*', file => nav.push({ name: 'video', file, tpl: tpl.current }));
  const video = program => { tpl.current = program; canMakeVideo ? pick() : say(isIOS
    ? 'قالب الفيديو يحتاج iOS 16.4 أو أحدث. حدّث نظام الآيفون، ومنشورات الصور تعمل معك الآن.'
    : 'هذا المتصفح لا يدعم صناعة الفيديو. افتح الرابط في أحدث نسخة من Chrome.'); };
  const close = () => { setHint(false); try { localStorage.setItem('install-hint', 'off'); } catch {} };

  return (
    <main className="screen home">
      <img className="brand" src={`${BASE}img/brand.png`} alt="ليبيا اليوم" />
      {hint && (
        <aside className="hint">
          <Icon n="ios" size={24} />
          <p><b>ثبّته كتطبيق على الآيفون</b>من Safari اضغط «مشاركة»، ثم «إضافة إلى الشاشة الرئيسية».</p>
          <button type="button" onClick={close} aria-label="إخفاء"><Icon n="x" size={18} /></button>
        </aside>
      )}
      <h1>اختر القالب</h1>
      <p className="soft">فيديو، أو صور، أو مواقيت الصلاة والطقس</p>
      <button type="button" className="vcard" onClick={() => video()}>
        <img src={`${BASE}img/template_preview.jpg`} alt="" />
        <span><b>فيديو</b><small>العنوان المتحرك والشعار والخاتمة</small></span>
        <i><Icon n="play" size={24} /></i>
      </button>
      <button type="button" className="bcard" onClick={() => nav.push({ name: 'batch' })}>
        <i style={{ '--r': 1 }} /><i className="wide" style={{ '--r': 3 / 2 }} />
        <span><b>مجموعة صور</b><small>القالب فوق كل الصور دفعة واحدة</small></span>
      </button>
      <h2>النشرة اليومية</h2>
      <div className="grid daily">
        {Object.values(daily).map(d => (
          <button type="button" key={d.id} className="pcard" onClick={() => nav.push({ name: 'daily', kind: d.id })}>
            <img src={dailyThumb(d)} alt="" />
            <span>{d.name}</span>
          </button>
        ))}
      </div>
      <h2>فيديو البرامج</h2>
      <div className="grid three">
        {programs.map(p => (
          <button type="button" key={p.id} className="pcard" onClick={() => video(p)}>
            <img src={`${BASE}programs/thumbs/${p.id}.jpg`} alt="" />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      <h2>منشور صورة</h2>
      <div className="grid">
        {templates.map(t => (
          <button type="button" key={t.id} className="pcard" onClick={() => nav.push({ name: 'post', initial: t.id })}>
            <img src={thumb(t)} alt="" />
            <span><i style={{ background: t.swatch }} />{t.name}</span>
          </button>
        ))}
      </div>
    </main>
  );
}
