// Plays the kept part of the clip together with the added sound, so both can be heard before the video is made.
// The sound goes through Web Audio because an iPhone ignores the volume of a <video> element.
let ac = null;

export function createPlayer(onStop) {
  let on = null;

  // the added sound is always an <audio>, even when it comes from a video: an iPhone never plays two <video>s at once
  const media = (tag, file, at) => {
    const url = URL.createObjectURL(file);
    const el = Object.assign(document.createElement(tag), { playsInline: true, preload: 'auto', src: `${url}#t=${at}` });
    const gain = ac.createGain();
    ac.createMediaElementSource(el).connect(gain).connect(ac.destination);
    return { el, gain, url };
  };
  const drop = m => { m.el.pause(); m.el.removeAttribute('src'); m.el.load(); m.el.remove(); m.gain.disconnect(); URL.revokeObjectURL(m.url); };

  function stop() {
    if (!on) return;
    const o = on;
    on = null;
    clearInterval(o.timer);
    drop(o.clip);
    if (o.extra) drop(o.extra);
    onStop();
  }

  /** Must be called from a tap. Returns the <video> element to show. */
  function play({ file, a, b, reps, extra, start, volume, extraVolume, onError }) {
    stop();
    ac ||= new AudioContext();
    try { navigator.audioSession.type = 'playback'; } catch {}       // heard even when the iPhone is on silent
    ac.resume?.().catch?.(() => {});
    const o = on = { clip: media('video', file, a), extra: extra && media('audio', extra, start) };
    const fail = e => { if (on === o && e?.name !== 'AbortError') { stop(); onError(); } };
    volumes(volume, extraVolume);
    o.clip.el.play().catch(fail);
    o.extra?.el.play().catch(fail);
    let left = reps;
    o.timer = setInterval(() => {
      const v = o.clip.el, x = o.extra?.el;
      if (v.readyState && (v.currentTime >= b - .04 || v.ended)) {
        if (--left <= 0) return stop();
        v.currentTime = a;
        v.play().catch(fail);
      }
      if (x?.ended) { x.currentTime = start; x.play().catch(fail); }
    }, 40);
    return o.clip.el;
  }

  function volumes(volume, extraVolume) {
    if (!on) return;
    on.clip.gain.gain.value = volume;
    if (on.extra) on.extra.gain.gain.value = extraVolume;
  }
  return { play, stop, volumes };
}
