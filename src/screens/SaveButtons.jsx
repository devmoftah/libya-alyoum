import { useState } from 'react';
import { Button, useUi } from '../ui.jsx';
import { canShare, download, isIOS, share } from '../lib/platform.js';

/** iPhone: one button, because the share sheet is what saves to Photos. Elsewhere: download + share. */
export default function SaveButtons({ file, files = [file], what }) {
  const { say } = useUi();
  const [busy, setBusy] = useState(false);
  const sheet = canShare(files), many = files.length > 1;
  const all = async () => { for (const f of files) { download(f); if (many) await new Promise(ok => setTimeout(ok, 250)); } };   // browsers drop downloads that come all at once
  const open = async () => {
    if (busy) return;
    setBusy(true);
    const r = await share(files);
    if (r === 'failed') { await all(); say(many ? 'افتح الملفات من «التنزيلات» ثم احفظها في الصور.' : 'افتح الملف من «التنزيلات» ثم احفظه في الصور.'); }
    setBusy(false);
  };
  const save = async () => { setBusy(true); await all(); setBusy(false); say('تم الحفظ في التنزيلات ✓'); };
  if (isIOS && sheet) return <>
    <Button icon="ios" onClick={open} disabled={busy}>{many ? 'حفظ أو مشاركة الكل' : 'حفظ أو مشاركة'}</Button>
    <p className="soft mid">للحفظ في الصور اختر «حفظ {what}» من القائمة</p>
  </>;
  return <>
    <Button icon="down" onClick={save} disabled={busy}>{many ? 'حفظ الكل على الجهاز' : 'حفظ على الجهاز'}</Button>
    {sheet && <Button kind="blue" icon="share" onClick={open} disabled={busy}>{many ? 'مشاركة الكل' : 'مشاركة (فيسبوك، واتساب…)'}</Button>}
  </>;
}
