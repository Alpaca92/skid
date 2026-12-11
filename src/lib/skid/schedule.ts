import { GRP, HOFF, LVC, SH_DEF, SH_EXTRA, SH_HOLD, SH_PAT, SH_SWAP, TYPES } from './constants';
import { dNum, fromKey } from './date';
import { HOL } from './holidays';
import type { DayShift, Extra, GroupKey, Mine, MyDay, Rec, ShiftCfg, ShiftCode, StInfo, Team, Worker } from './types';

// ─────────────────────────── 레코드와 무관한 순수 함수 ───────────────────────────

const holdN = (k: string, base: string) => SH_HOLD.filter((h) => h > base && h <= k).length;

const memberAt = (t: Team, g: GroupKey, k: string) => {
  let n = t[g];
  SH_SWAP.forEach((w) => {
    if (w.k === t.k && w.g === g && (!w.from || k >= w.from) && (!w.to || k <= w.to)) n = w.n;
  });
  return n;
};

/** 그날 기준 조 구성 (교체 반영) */
const atDay = (t: Team, k: string): Team => {
  let o: Team | null = null;
  GRP.forEach((G) => {
    const n = memberAt(t, G.g, k);
    if (n !== t[G.g]) {
      o = o || { ...t };
      o[G.g] = n;
    }
  });
  return o || t;
};

export const shiftOf = (t: Team, k: string, c: ShiftCfg) =>
  SH_PAT[(((dNum(k) - dNum(c.base) - holdN(k, c.base) + (+t.ph || 0)) % 12) + 12) % 12];

export function dayShift(k: string, c: ShiftCfg): DayShift {
  const r: DayShift = { D: null, N: null, off: [] };
  for (const t0 of c.teams) {
    const t = atDay(t0, k),
      s = shiftOf(t0, k, c);
    if (s === 'D' && !r.D) r.D = t;
    else if (s === 'N' && !r.N) r.N = t;
    else r.off.push(t);
  }
  return r;
}

export type ExtraOn = Extra & { s: ShiftCode; wd?: 1 };

export function extrasOn(k: string, ds: DayShift): ExtraOn[] {
  const out: ExtraOn[] = [];
  SH_EXTRA.forEach((x) => {
    const P = x.p.find((p) => (!p.from || k >= p.from) && (!p.to || k <= p.to));
    if (!P) return;
    const s = P.s || x.s;
    if (P.w === 'WD') {
      const d = fromKey(k).getDay();
      if (d > 0 && d < 6 && !HOL[k]) out.push({ ...x, s, wd: 1 });
      return;
    }
    const t = s === 'D' ? ds.D : ds.N;
    if (t && P.w.includes(t.k)) out.push({ ...x, s });
  });
  return out;
}

export const allMembers = (g: GroupKey, c: ShiftCfg) => [
  ...new Set(
    [
      ...c.teams.map((t) => t[g]),
      ...SH_SWAP.filter((w) => w.g === g).map((w) => w.n),
      ...SH_EXTRA.filter((x) => x.g === g).map((x) => x.n),
    ].filter(Boolean),
  ),
];

export function workers(k: string, ds: DayShift, g: GroupKey): Worker[] {
  const L: Worker[] = [];
  if (ds.D) L.push({ n: ds.D[g], s: 'D', k: ds.D.k });
  if (ds.N) L.push({ n: ds.N[g], s: 'N', k: ds.N.k });
  extrasOn(k, ds)
    .filter((x) => x.g === g)
    .forEach((x) => L.push({ n: x.n, s: x.s, x: 1 }));
  return L.filter((w) => w.n);
}

export function offPeople(k: string, ds: DayShift, g: GroupKey, c: ShiftCfg) {
  const on = new Set(workers(k, ds, g).map((w) => w.n));
  return allMembers(g, c).filter((n) => !on.has(n));
}

export const typesOn = (k: string) => (HOL[k] ? [HOFF, ...TYPES] : TYPES);

export function stOf(md: MyDay | null): StInfo {
  if (!md) return { st: 'off', b: '', lab: '휴무' };
  if (md.cls) return { st: 'lv', b: md.lab === HOFF ? '휴무' : md.lab.slice(0, 2), lab: md.lab };
  if (md.lab === '대근')
    return {
      st: md.s === 'N' ? 'subN' : 'subD',
      b: '대근',
      lab: (md.s === 'N' ? '야간' : '주간') + ' 대근',
    };
  return { st: md.s === 'N' ? 'night' : 'day', b: md.s === 'N' ? '야' : '주', lab: md.lab };
}

/** 휴가 종류 색 클래스 (' lv-yc' 등) */
export const lvc = (o: StInfo) => (o.st === 'lv' ? ' lv-' + (LVC[o.lab] || 'et') : '');

/** 달력 칸 큰 글씨 */
export const bigLabel = (o: StInfo) =>
  o.st === 'off'
    ? '휴'
    : o.st === 'day'
      ? '주'
      : o.st === 'night'
        ? '야'
        : o.st === 'lv'
          ? o.lab
          : o.st === 'subN'
            ? '야대근'
            : '주대근';

/** 날짜 창 큰 글씨 */
export const bigText = (o: StInfo) =>
  o.st === 'off' ? '휴무' : o.st === 'day' ? '주간' : o.st === 'night' ? '야간' : o.lab;

// ─────────────────────────── 레코드·내 정보에 기대는 계산 ───────────────────────────

/** 지금 레코드 목록 + 나(me) 기준으로 근무를 계산하는 읽기 전용 모델.
 *  레코드가 바뀌면 새로 만들어 씀 (React 에서는 useMemo) */
export class Schedule {
  readonly live: Rec[];
  readonly cfg: ShiftCfg;
  readonly mine: Mine | null;
  private subsCache = new Map<string, Rec[]>();
  private dsCache = new Map<string, DayShift>();

  constructor(
    readonly recs: Rec[],
    readonly me: string,
    /** 회사 휴가 내역(이 휴대폰에만 저장한 지난 연차) */
    readonly lvHas: (k: string) => boolean = () => false,
  ) {
    this.live = recs.filter((r) => !r.del);
    const r = this.live.find((e) => e.kind === 'cfg' && e.id === 'shiftcfg');
    this.cfg = r && r.cfg && r.cfg.teams ? r.cfg : SH_DEF;
    this.mine = null;
    for (const G of GRP)
      if (allMembers(G.g, this.cfg).includes(me)) {
        this.mine = { g: G.g };
        break;
      }
  }

  dayShift(k: string) {
    let v = this.dsCache.get(k);
    if (!v) this.dsCache.set(k, (v = dayShift(k, this.cfg)));
    return v;
  }

  subsOf(k: string) {
    let v = this.subsCache.get(k);
    if (!v)
      this.subsCache.set(
        k,
        (v = this.live.filter((e) => e.kind === 'sub' && e.date === k).sort((a, b) => (a.at || 0) - (b.at || 0))),
      );
    return v;
  }

  myShift(k: string, ds = this.dayShift(k)): ShiftCode | null {
    const m = this.mine;
    if (!m) return null;
    const g = m.g,
      me = this.me;
    if (ds.D && ds.D[g] === me) return 'D';
    if (ds.N && ds.N[g] === me) return 'N';
    const e = extrasOn(k, ds).find((x) => x.n === me && x.g === g);
    return e ? e.s : null;
  }

  myDay(k: string): MyDay | null {
    const m = this.mine;
    if (!m) return null;
    const ds = this.dayShift(k),
      subs = this.subsOf(k),
      g = m.g,
      me = this.me,
      out = subs.find((z) => z.grp === g && z.who === me),
      inn = subs.find((z) => z.grp === g && z.sub === me),
      s = this.myShift(k, ds);
    if (s && out) return { lab: out.type || '', cls: 'lv' };
    if (s && !inn && this.lvHas(k)) return { lab: '연차', cls: 'lv', ext: 1 };
    if (inn) {
      const w = workers(k, ds, g).find((w) => w.n === inn.who);
      return { s: w ? w.s : 'D', lab: '대근', by: inn.who };
    }
    if (s) return { s, lab: s === 'D' ? '주간' : '야간' };
    return null;
  }

  st(k: string) {
    return stOf(this.myDay(k));
  }

  offPeople(k: string, g: GroupKey) {
    return offPeople(k, this.dayShift(k), g, this.cfg);
  }

  /** 대근 구해요: 내가 그날 휴무이고, 같은 그룹에 대근자 미정인 근무 변경이 있으면 */
  openReqs(k: string): Rec[] {
    const m = this.mine;
    if (!m) return [];
    const g = m.g,
      me = this.me,
      subs = this.subsOf(k);
    if (!this.offPeople(k, g).includes(me)) return [];
    if (subs.some((x) => x.grp === g && (x.sub === me || x.who === me))) return [];
    return subs.filter((x) => x.grp === g && !x.sub && x.who !== me);
  }

  find(id: string) {
    return this.recs.find((r) => r.id === id);
  }
}
