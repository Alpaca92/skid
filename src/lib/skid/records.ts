/* 서버에 저장할 레코드 만들기 (근무 변경 · 대근 신청/취소 · 일정 삭제)
   화면 코드에서는 이 함수들로 레코드를 만들고 store.save / saveMany 로 보냄 */
import { GRP } from './constants';
import { nextU, uid } from './date';
import type { GroupKey, Rec } from './types';

/** 근무 변경 등록 (사유 · 대근자, 대근자가 없으면 미정) */
export function subRec(k: string, me: string, g: GroupKey, type: string, sub: string): Rec {
  const G = GRP.find((x) => x.g === g)!,
    t = Date.now();
  return {
    id: uid(),
    date: k,
    text: `${me} ${type}` + (sub ? ` · ${sub} 대근` : ' · 미정'),
    c: G.c,
    kind: 'sub',
    grp: g,
    who: me,
    type,
    sub,
    at: t,
    u: t,
    by: me,
  };
}

/** 근무 변경 취소 */
export const delSubRec = (x: Rec, me: string): Rec => ({ id: x.id, del: 1, kind: 'sub', date: x.date, u: nextU(x), ed: me });

/** 미정인 근무 변경에 내가 대근 신청 */
export const claimRec = (x: Rec, me: string): Rec => ({
  ...x,
  sub: me,
  text: `${x.who} ${x.type} · ${me} 대근`,
  u: nextU(x),
  ed: me,
  claim: { by: me, at: Date.now() },
});

/** 내 대근 취소 → 다시 미정 */
export const unclaimRec = (x: Rec, me: string): Rec => ({
  ...x,
  sub: '',
  text: `${x.who} ${x.type} · 미정`,
  u: nextU(x),
  ed: me,
  claim: undefined,
});

/** 내 일정(암호화 레코드) 지우기 */
export const delPrivRecs = (rs: Rec[], me: string): Rec[] => {
  const t = Date.now();
  return rs.map((r) => ({ id: r.id, kind: 'priv', owner: me, del: 1, u: nextU(r, t) }));
};
