/* ── 휴대폰 알림 (Web Push) ──
   서버(Google Apps Script)가 내용 없는 알림 신호를 보내면 → 서비스워커(public/sw.js)가 내 알림 내용을 가져와 보여 줌 */
import { u8 } from './crypto';
import { useSkid } from './store';

export const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function pushSub() {
  try {
    const r = await navigator.serviceWorker.ready;
    return await r.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/** 알림 켜기 → 'ok' · 'denied' · 'default' */
export async function enablePush(): Promise<NotificationPermission | 'ok'> {
  const st = useSkid.getState(),
    page = st.conn?.page || '';
  if (Notification.permission === 'denied') return 'denied';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm;
  const r = await navigator.serviceWorker.ready;
  let vap = st.pref?.vapid;
  if (!vap) {
    const x = await st.call('pref');
    if (x.pref) useSkid.setState({ pref: { ...x.pref, vapid: x.vapid, push: x.push } });
    vap = x.vapid;
  }
  let sub = await r.pushManager.getSubscription();
  if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(vap || '') });
  const x = await st.call('subscribe', undefined, { endpoint: sub.endpoint, page });
  if (!x || !x.ok) throw new Error('subscribe');
  const y = await st.call('setpref', undefined, { alarm: true, page });
  if (y && y.pref) useSkid.setState((s) => ({ pref: { ...s.pref, ...y.pref, push: x.push } }));
  return 'ok';
}
