import { useEffect, useState } from 'react';
import { Icon, usePicker, useUi } from '../ui.jsx';
import { templates, thumb } from '../lib/post.js';
import { canMakeVideo, installed, isIOS } from '../lib/platform.js';
import * as engine from '../lib/engine.js';

const BASE = import.meta.env.BASE_URL;
const seen = () => { try { return localStorage.getItem('install-hint') === 'off'; } catch { return false; } };

export default function Home() {
  const { nav, say } = useUi();
  const [hint, setHint] = useState(isIOS && !installed && !seen());
  useEffect(() => { engine.ready().catch(() => {}); }, []);
  const pick = usePicker('video/*', file => nav.push({ name: 'video', file }));
  const video = () => canMakeVideo ? pick() : say(isIOS
    ? 'قالب الفيديو يحتاج iOS 16.4 أو أحدث. حدّث نظام الآيفون، ومنشورات الصور تعمل معك الآن.'
    : 'هذا المتصفح لا يدعم صناعة الفيديو. افتح الرابط في أحدث نسخة من Chrome.');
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
      <p className="soft">فيديو، أو مجموعة صور، أو منشور صورة</p>
      <button type="button" className="vcard" onClick={video}>
        <img src={`${BASE}img/template_preview.jpg`} alt="" />
        <span><b>فيديو</b><small>العنوان المتحرك والشعار والخاتمة</small></span>
        <i><Icon n="play" size={24} /></i>
      </button>
      <button type="button" className="bcard" onClick={() => nav.push({ name: 'batch' })}>
        <i style={{ '--r': 1 }} /><i className="wide" style={{ '--r': 16 / 9 }} />
        <span><b>مجموعة صور</b><small>القالب فوق كل الصور دفعة واحدة</small></span>
      </button>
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
