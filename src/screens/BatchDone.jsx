import { useEffect, useState } from 'react';
import { ar } from '../lib/platform.js';
import { Button, Icon, useUi } from '../ui.jsx';
import SaveButtons from './SaveButtons.jsx';

export default function BatchDone({ files, f }) {
  const { nav } = useUi();
  const [urls, setUrls] = useState([]);
  useEffect(() => { const u = files.map(x => URL.createObjectURL(x)); setUrls(u); return () => u.forEach(URL.revokeObjectURL); }, [files]);
  return (
    <main className="screen done">
      <div className="ready"><i><Icon n="check" size={24} w={2.6} /></i><div><h1>{files.length > 1 ? 'الصور جاهزة' : 'الصورة جاهزة'}</h1><p className="soft">العدد: {ar(files.length)} · {ar(f.w)}×{ar(f.h)}</p></div></div>
      <div className="photos" style={{ '--r': f.w / f.h, '--n': f.w > f.h ? 2 : 3, marginTop: 0 }}>{urls.map((u, i) => <div key={u}><img src={u} alt={`الصورة ${ar(i + 1)}`} loading="lazy" decoding="async" /></div>)}</div>
      <SaveButtons files={files} what={files.length > 1 ? 'الصور' : 'الصورة'} />
      <div className="two"><Button kind="bare" icon="edit" onClick={nav.back}>تعديل</Button><Button kind="bare" icon="plus" onClick={nav.home}>مجموعة جديدة</Button></div>
    </main>
  );
}
