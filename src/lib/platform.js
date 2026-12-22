export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const canMakeVideo = typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined' && typeof OffscreenCanvas !== 'undefined';

/** Arabic-Indic digits and the Arabic decimal separator. */
export const ar = v => String(v).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]).replace('.', '٫');

export function fileName(kind, ext) {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `LibyaAlyoum-${kind}${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
}

export const canShare = file => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };
/** The phone's share sheet. On iPhone it holds «حفظ الفيديو» / «حفظ الصورة», which put the file in Photos. */
export async function share(file) {
  try { await navigator.share({ files: [file] }); return 'done'; }
  catch (e) { return e?.name === 'AbortError' ? 'closed' : 'failed'; }
}
export function download(file) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Keeps the screen on while a video is being made. */
export function keepAwake() {
  let lock = null, on = true;
  const ask = async () => { try { if (on && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', ask);
  ask();
  return () => { on = false; document.removeEventListener('visibilitychange', ask); lock?.release?.().catch(() => {}); };
}
