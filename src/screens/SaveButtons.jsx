import { useState } from 'react';
import { Button, useUi } from '../ui.jsx';
import { canShare, download, isIOS, share } from '../lib/platform.js';

/** iPhone: one button, because the share sheet is what saves to Photos. Elsewhere: download + share. */
export default function SaveButtons({ file, what }) {
  const { say } = useUi();
  const [busy, setBusy] = useState(false);
  const sheet = canShare(file);
  const open = async () => {
    if (busy) return;
    setBusy(true);
    const r = await share(file);
    setBusy(false);
    if (r === 'failed') { download(file); say('افتح الملف من «التنزيلات» ثم احفظه في الصور.'); }
  };
  const save = () => { download(file); say('تم الحفظ في التنزيلات ✓'); };
  if (isIOS && sheet) return <>
    <Button icon="ios" onClick={open} disabled={busy}>حفظ أو مشاركة</Button>
    <p className="soft mid">للحفظ في الصور اختر «حفظ {what}» من القائمة</p>
  </>;
  return <>
    <Button icon="down" onClick={save}>حفظ على الجهاز</Button>
    {sheet && <Button kind="blue" icon="share" onClick={open} disabled={busy}>مشاركة (فيسبوك، واتساب…)</Button>}
  </>;
}
