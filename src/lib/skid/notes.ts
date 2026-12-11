/* ── 내 근무 변화 알림 바 (휴대폰 알림이 꺼져 있어도 앱을 열면 위에서 내려옴) ──
   · 내 연차에 누가 대근을 신청/취소했을 때 · 누가 나를 대근으로 지정/해제했을 때
   지난번에 본 상태(subSt_<me>)와 비교해서 바뀐 것만 알림 */
import { md_, todayKey } from './date';
import type { Schedule } from './schedule';
import { LS, LSjson } from './storage';
import type { Note } from './types';

export function diffNotes(sch: Schedule, silent?: boolean): Note[] {
  if (!sch.mine) return [];
  const me = sch.me,
    tk = todayKey(),
    L = sch.live.filter((x) => x.kind === 'sub' && (x.date || '') >= tk);
  const st = LSjson<Record<string, string | number> | null>('subSt_' + me, null);
  const cur: Record<string, string | number> = {};
  L.forEach((x) => {
    if (x.who === me) cur['o:' + x.id] = x.sub || '';
    else if (x.sub === me) cur['i:' + x.id] = x.who || '';
  });
  const add: Note[] = [];
  if (st && !silent) {
    L.forEach((x) => {
      const k = x.date as string,
        d = md_(k);
      if (x.who === me) {
        const p = st['o:' + x.id];
        if (p === undefined && x.sub && x.claim && x.claim.by === x.sub && x.claim.at > (+st._t || 0))
          add.push({ k, t: `${x.sub}님이 ${d} ${x.type} 대근을 신청했어요`, c: 'ok' });
        else if (p !== undefined && p !== (x.sub || ''))
          add.push(
            x.sub
              ? { k, t: `${x.sub}님이 ${d} ${x.type} 대근을 신청했어요`, c: 'ok' }
              : { k, t: `${p}님이 ${d} 대근 신청을 취소했어요 · 지금 미정`, c: 'warn' },
          );
      } else if (x.sub === me && st['i:' + x.id] === undefined && !(x.claim && x.claim.by === me))
        add.push({ k, t: `${x.who}님이 ${d} ${x.type} 대근으로 나를 지정했어요`, c: 'ok' });
    });
    Object.keys(st).forEach((k) => {
      if (k.startsWith('i:') && cur[k] === undefined) {
        const x = sch.find(k.slice(2));
        if (x && !x.del && (x.date || '') >= tk && x.sub !== me)
          add.push({ k: x.date as string, t: `${st[k]}님 ${md_(x.date as string)} 대근에서 빠졌어요`, c: 'warn' });
      }
    });
  }
  cur._t = Date.now();
  LS('subSt_' + me, JSON.stringify(cur));
  return add;
}
