import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// The app is exactly as tall as the free part of the screen, so fields stay visible above the keyboard.
const vv = window.visualViewport;
let full = window.innerHeight;
function fit() {
  const h = vv ? vv.height : window.innerHeight, s = document.documentElement.style;
  full = Math.max(full, window.innerHeight, h);
  s.setProperty('--app-h', h + 'px');
  s.setProperty('--app-top', (vv ? vv.offsetTop : 0) + 'px');
  document.documentElement.classList.toggle('kb', h < full * .78 && /INPUT|TEXTAREA/.test(document.activeElement?.tagName || ''));
}
vv?.addEventListener('resize', fit);
vv?.addEventListener('scroll', fit);
addEventListener('resize', fit);
addEventListener('orientationchange', () => { full = 0; setTimeout(fit, 300); });
addEventListener('focusout', () => setTimeout(() => { window.scrollTo(0, 0); fit(); }, 60));
fit();
// no page zoom: two fingers belong to the picture
for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault(), { passive: false });

createRoot(document.getElementById('root')).render(<App />);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.error));
}
