import { sb, q } from './app.js';
import { CONFIG } from './config.js';

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const keyBytes = (s) => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const device = () => `${/iPhone/.test(navigator.userAgent) ? 'iPhone' : ios ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows' : 'Dispositivo'} · ${/Edg\//.test(navigator.userAgent) ? 'Edge' : /Firefox/.test(navigator.userAgent) ? 'Firefox' : /Chrome|CriOS/.test(navigator.userAgent) ? 'Chrome' : 'Safari'}`;
let reg = null;
const save = (s) => { const k = s.toJSON().keys; return q(sb.rpc('save_push_subscription', { p_endpoint: s.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_device: device() })); };

export async function initPush() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (typeof e.data?.go === 'string' && e.data.go.startsWith('#')) location.hash = e.data.go; });
  try { reg = await navigator.serviceWorker.register('sw.js'); if (supported() && Notification.permission === 'granted') { const s = await reg.pushManager.getSubscription(); if (s) await save(s); } } catch (e) { console.warn('push', e); }
}
/* on | off | denied | install (iPhone: prima va messa nella Home) | no */
export async function pushState() {
  if (!supported()) return ios && !installed() ? 'install' : 'no';
  if (Notification.permission === 'denied') return 'denied';
  const r = reg || await navigator.serviceWorker.getRegistration(); return Notification.permission === 'granted' && r && await r.pushManager.getSubscription() ? 'on' : 'off';
}
export async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Hai bloccato le notifiche: riattivale dalle impostazioni del browser' : 'Permesso non concesso');
  if (!reg) reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
  await save(await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(CONFIG.vapid) }));
}
export async function disablePush() {
  const r = reg || await navigator.serviceWorker?.getRegistration(), s = await r?.pushManager?.getSubscription(); if (!s) return;
  await sb.from('push_subscriptions').delete().eq('endpoint', s.endpoint); await s.unsubscribe();
}
