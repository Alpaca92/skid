import type { ApiResult, Rec } from './types';

/** 접속 정보: 주소의 ?u=개인토큰&a=구글배포ID (한 번 열면 이 휴대폰에 기억) */
export interface Conn {
  tok: string;
  aid: string;
  /** Google Apps Script 웹앱 주소 */
  api: string;
  /** 이 앱의 주소 (푸시 알림 구독에 씀) */
  page: string;
  ready: boolean;
}

export const gasUrl = (aid: string) => (aid ? 'https://script.google.com/macros/s/' + aid + '/exec' : '');

export async function gasGet(url: string, q: Record<string, string>): Promise<ApiResult> {
  const u =
    url +
    (url.includes('?') ? '&' : '?') +
    'api=1&' +
    Object.entries(q)
      .map(([k, v]) => k + '=' + encodeURIComponent(v))
      .join('&') +
    '&_=' +
    Date.now();
  const r = await fetch(u, { redirect: 'follow', cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const t = await r.text();
  try {
    return JSON.parse(t);
  } catch {
    throw new Error('notjson');
  }
}

/** 쓰기 요청은 POST → 다시 읽어서 확인할 때 쓰는 읽기 op */
const READ_BACK: Record<string, string> = {
  save: 'list',
  setpref: 'pref',
  testmail: 'pref',
  subscribe: 'pref',
  unsubscribe: 'pref',
  testpush: 'pref',
};

export type Op = 'list' | 'save' | 'pref' | 'setpref' | 'testmail' | 'subscribe' | 'unsubscribe' | 'testpush' | 'note';

export async function gasCall(
  url: string,
  pin: string,
  op: Op,
  recs?: Rec[],
  extra?: Record<string, unknown>,
): Promise<ApiResult> {
  const isW = (op === 'save' && recs && recs.length) || (!!READ_BACK[op] && op !== 'save'),
    q = { pin, op: READ_BACK[op] || op };
  if (isW) {
    const body = JSON.stringify({ op, pin, recs, pref: extra });
    try {
      const r = await fetch(url, { method: 'POST', body, redirect: 'follow', cache: 'no-store' });
      return JSON.parse(await r.text());
    } catch {
      // CORS 로 응답을 못 읽으면: no-cors 로 다시 보내고 → 읽기 op 로 결과 확인
      await fetch(url, { method: 'POST', body, mode: 'no-cors', redirect: 'follow', cache: 'no-store' });
      const g = await gasGet(url, q);
      if (op === 'testmail' || op === 'testpush') g.sent = 'unknown';
      return g;
    }
  }
  return gasGet(url, q);
}
