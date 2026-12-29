import { useEffect, useState } from 'react';
import { PH, PW } from '../lib/post.js';
import { ar } from '../lib/platform.js';
import { Button, Frame, Icon, useUi } from '../ui.jsx';
import SaveButtons from './SaveButtons.jsx';

export default function PostDone({ file, w = PW, h = PH }) {
  const { nav } = useUi();
  const [url, setUrl] = useState();
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  return (
    <main className="screen done">
      <div className="ready"><i><Icon n="check" size={24} w={2.6} /></i><div><h1>الصورة جاهزة</h1><p className="soft">صورة PNG · {ar(w)}×{ar(h)}</p></div></div>
      <Frame w={w} h={h}>{url && <img src={url} alt="المنشور النهائي" />}</Frame>
      <SaveButtons file={file} what="الصورة" />
      <div className="two"><Button kind="bare" icon="edit" onClick={nav.back}>تعديل</Button><Button kind="bare" icon="plus" onClick={nav.home}>منشور جديد</Button></div>
    </main>
  );
}
