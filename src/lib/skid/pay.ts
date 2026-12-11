/* ── 예상 월급 (세전 · 추정) · OT · 내 연차 ──
   주간 07~19 · 야간 19~07 (12시간) · 월급제
   대근 1회 = 12시간 × 시급 × 1.5 · 야간 대근은 22~06시 8시간 × 시급 × 0.5 추가 · 공휴일 대근은 8시간 넘는 4시간 × 시급 × 0.5 추가
   야간 근무가 있는 달: 식대 80,000원 + 기본 OT 8.7시간(× 시급 × 1.5)
   기본급·규칙·OT·연차는 이 휴대폰에만 저장 (서버로 보내지 않음) */
import { fromKey, key, pad, todayKey } from './date';
import { HOL } from './holidays';
import type { Schedule } from './schedule';
import { LS, LSjson } from './storage';

export type Hours3 = [number, number, number];

export interface PayCfg {
  sal: number;
  ann: number;
  /** 입력 방식: 연봉(ann) · 월 기본급(mon) */
  pm: 'ann' | 'mon';
  hb: number;
  bo: number;
  boR: number;
  nt: number;
  ntH: number;
  meal: number;
  sD: Hours3;
  sN: Hours3;
  shift: 'auto' | 'on' | 'off';
  summer: number;
  holi: number;
  bpBase: 'ann' | 'mon';
  mh: number;
  /** 통상시급 직접 입력 (0 이면 자동) */
  hrO: number;
  fix: number;
  /** 통상임금 기본급 가산 % */
  tg: number;
  lab: number;
  fnd: number;
  bd: number;
  /** 생일 달 (0 = 선택 안 함) */
  bM: number;
  /** 연도별 성과급 % */
  bp?: Record<string, number>;
}

export const PAYDEF = {
  hb: 209,
  bo: 8.7,
  boR: 1.5,
  nt: 0.5,
  ntH: 8,
  meal: 80000,
  sD: [8, 4, 0] as Hours3,
  sN: [4, 4, 4] as Hours3,
  shift: 'auto' as const,
  summer: 1100000,
  holi: 300000,
  bpBase: 'ann' as const,
  mh: 50000,
  hrO: 0,
  fix: 0,
  tg: 6,
  lab: 100000,
  fnd: 50000,
  bd: 100000,
  bM: 0,
};

export const PRATE = [1.5, 2, 2.5];

export function payCfg(me: string): PayCfg {
  const o = LSjson<Partial<PayCfg>>('pay_' + me, {});
  const P = Object.assign({ sal: 0, ann: 0 }, PAYDEF, o) as PayCfg;
  if (!P.pm) P.pm = o.sal && !o.ann ? 'mon' : 'ann';
  (['sD', 'sN'] as const).forEach((f) => {
    if (!Array.isArray(P[f]) || P[f].length !== 3) P[f] = PAYDEF[f].slice() as Hours3;
  });
  return P;
}

export function paySave(me: string, o: Partial<PayCfg>) {
  LS('pay_' + me, JSON.stringify(Object.assign(payCfg(me), o)));
}

/** 내가 넣은 OT 일정 */
export interface OtEntry {
  id: string;
  /** 날짜 */
  d: string;
  /** 시작 · 끝 HH:MM */
  s?: string;
  e?: string;
  /** 사유 */
  m?: string;
  /** (예전 형식) 배율별 시간 */
  h?: Hours3;
}

export function payX(me: string): OtEntry[] {
  const a = LSjson<unknown>('payx_' + me, []);
  return Array.isArray(a) ? (a as OtEntry[]) : [];
}
export function payXSave(me: string, a: OtEntry[]) {
  LS('payx_' + me, JSON.stringify(a.slice(-400)));
}

export const hEq = (h: number[]) => h.reduce((t, x, i) => t + (+x || 0) * PRATE[i], 0);
export const hSum = (h: number[]) => h.reduce((a, b) => a + b, 0);

const tMin = (t?: string) => {
  const m = /^(\d\d):(\d\d)$/.exec(t || '');
  return m ? +m[1] * 60 + +m[2] : null;
};

/** OT 시간 → 150·200·250% 나누기: 8시간까지 150%, 넘으면 200% · 22~06시는 +50% (처음부터 200%, 8시간 넘으면 250%) */
export function otSplit(s?: string, e?: string): Hours3 {
  const a = tMin(s);
  let b = tMin(e);
  if (a == null || b == null) return [0, 0, 0];
  if (b <= a) b += 1440;
  const h: Hours3 = [0, 0, 0];
  for (let t = a; t < b; t += 30) {
    const el = (t - a) / 60,
      hod = (t % 1440) / 60,
      night = hod >= 22 || hod < 6;
    h[(el >= 8 ? 1 : 0) + (night ? 1 : 0)] += 0.5;
  }
  return h;
}

export const otH = (x: OtEntry): Hours3 => (Array.isArray(x.h) && !x.s ? x.h : otSplit(x.s, x.e));

export const hTxt = (h: number[]) =>
  ['150%', '200%', '250%']
    .map((t, i) => (+h[i] ? `${t} ${+h[i]}h` : ''))
    .filter(Boolean)
    .join(' · ') || '0시간';

export function otMap(me: string) {
  const o: Record<string, OtEntry[]> = {};
  payX(me).forEach((x) => {
    (o[x.d] = o[x.d] || []).push(x);
  });
  return o;
}

/** 통상시급 자동: (기본급 × (1 + 6%) + (여름휴가수당 + 설·추석 상여 2회) ÷ 12) ÷ 209, 원 단위 올림
 *  — 2026년 9월(기본급 4,018,323 → 21,058) · 이전 4월(기본급 3,826,974 → 20,088) 급여명세서 두 장과 정확히 일치 */
export function payHr(P: PayCfg) {
  if (+P.hrO > 0) return +P.hrO;
  const sal = +P.sal || 0;
  if (!sal) return 0;
  const tg = P.tg == null ? 6 : +P.tg || 0,
    fixY = (+P.summer || 0) + (+P.holi || 0) * 2;
  return Math.ceil((sal * (1 + tg / 100) + fixY / 12) / (+P.hb || 209));
}

export interface PayLine {
  k: string;
  N: boolean;
  h: number[];
  amt: number;
  by?: string;
  nm?: string;
}
export interface PayBonus {
  t: string;
  note: string;
  amt: number;
  bonus?: 1;
}

export function payCalc(sch: Schedule, y: number, mo: number, P: PayCfg) {
  const n = new Date(y, mo + 1, 0).getDate(),
    hr = payHr(P),
    r = (x: number) => Math.round(x);
  let d = 0,
    nn = 0,
    nights = 0,
    rot = 0;
  const L: PayLine[] = [],
    H: PayLine[] = [];
  for (let i = 1; i <= n; i++) {
    const k = y + '-' + pad(mo + 1) + '-' + pad(i),
      md = sch.myDay(k),
      o = sch.st(k),
      dw = new Date(y, mo, i).getDay();
    if (o.st === 'night') nights++;
    /* 공휴일 정규 근무 = 12시간 OT: 150% 8시간 + 200% 4시간 (주간·야간 같음) · 공휴일 야간도 22~06시 8시간 야간 가산(×0.5)은 따로 붙음
       — 2026년 11월 급여명세서(OTX0.5 48시간 = 야간 6회, 10/9 한글날 야간 포함) 기준 */
    if (HOL[k] && (o.st === 'day' || o.st === 'night')) {
      const h = [8, 4, 0];
      H.push({ k, N: o.st === 'night', h, nm: HOL[k], amt: hEq(h) * hr });
    }
    const s0 = sch.mine && sch.myShift(k);
    if (s0 && (s0 === 'N' || dw === 0 || dw === 6 || HOL[k])) rot++;
    if (o.st === 'subD' || o.st === 'subN') {
      const N = o.st === 'subN',
        h = N ? P.sN : P.sD;
      if (N) nn++;
      else d++;
      L.push({ k, N, h, amt: hEq(h) * hr, by: md?.by || '' });
    }
  }
  const ym = y + '-' + pad(mo + 1),
    X = payX(sch.me)
      .filter((x) => String(x.d || '').slice(0, 7) === ym)
      .sort((a, b) => (a.d + (a.s || '') < b.d + (b.s || '') ? -1 : 1))
      .map((x) => {
        const h = otH(x);
        return { ...x, hh: h, amt: hEq(h) * hr };
      });
  const shift = P.shift === 'on' ? true : P.shift === 'off' ? false : rot > 0;
  const bo = shift ? r(P.bo * hr * P.boR) : 0,
    ntT = r(nights * P.ntH * hr * P.nt),
    meal = shift && nights + nn > 0 ? +P.meal || 0 : 0,
    subT = r(L.reduce((a, x) => a + x.amt, 0)),
    holT = r(H.reduce((a, x) => a + x.amt, 0)),
    xT = r(X.reduce((a, x) => a + x.amt, 0));
  /* 상여: 월급 받는 달 기준 — 7월 여름휴가수당 · 설날/추석이 있는 달 명절상여 · 4월 성과급(연도별 %) */
  const py = mo === 11 ? y + 1 : y,
    pm = mo === 11 ? 1 : mo + 2,
    pk = py + '-' + pad(pm),
    B: PayBonus[] = [];
  if (pm === 7 && +P.summer) B.push({ t: '여름휴가수당', note: '7월 월급', amt: +P.summer });
  if (pm === 5 && +P.lab) B.push({ t: '노동절 상품권', note: '5월', amt: +P.lab });
  if (pm === 10 && +P.fnd) B.push({ t: '창립기념일 상품권', note: '10월', amt: +P.fnd });
  if (+P.bM && pm === +P.bM && +P.bd) B.push({ t: '생일 상품권', note: `${+P.bM}월 생일`, amt: +P.bd });
  Object.keys(HOL)
    .filter((k) => k.slice(0, 7) === pk && /^(설날|추석)$/.test(HOL[k]))
    .forEach((k) => {
      if (+P.holi) B.push({ t: HOL[k] + ' 상여', note: `${+k.slice(5, 7)}/${+k.slice(8)} ${HOL[k]}`, amt: +P.holi });
    });
  if (pm === 1) {
    const Lv = lvInfo(sch, py - 1, P, hr);
    if (Lv.left && Lv.left > 0 && Lv.amt > 0)
      B.push({
        t: '연차 미사용 수당',
        note: `${py - 1}년 남은 ${Lv.left}개 × ${Lv.h}시간 × ${Lv.rt}`,
        amt: Lv.amt,
      });
  }
  let bpct: number | null = null,
    bbase = 0;
  if (pm === 4) {
    const bp = P.bp || {};
    bpct = bp[py] != null && (bp[py] as unknown) !== '' ? +bp[py] : null;
    bbase = P.bpBase === 'mon' ? +P.sal || 0 : +P.ann || (+P.sal || 0) * 12;
    if (bpct)
      B.push({
        t: '성과급',
        note: `${P.bpBase === 'mon' ? '월 기본급' : '연봉'} ${Math.round(bbase).toLocaleString('ko-KR')}원 × ${bpct}%`,
        amt: r((bbase * bpct) / 100),
        bonus: 1,
      });
  }
  const bnT = r(B.reduce((a, x) => a + x.amt, 0));
  /* 명절 근무 수당: 설날·추석(연휴 포함) 날 근무하면 하루 5만원 — 근무표 근무 + 휴무 출근(OT) 모두, 같은 날은 1번 */
  const MD = [...new Set([...H.map((x) => x.k), ...X.map((x) => x.d)].filter((k) => /설날|추석/.test(HOL[k] || '')))].sort();
  const mhT = r(MD.length * (P.mh == null ? 50000 : +P.mh || 0)),
    fixT = r(+P.fix || 0);
  return {
    hr,
    d,
    nn,
    nights,
    shift,
    L,
    H,
    X,
    bo,
    ntT,
    meal,
    subT,
    holT,
    xT,
    B,
    bnT,
    py,
    pm,
    bpct,
    MD,
    mhT,
    fixT,
    total: r((+P.sal || 0) + bo + ntT + meal + subT + holT + xT + bnT + mhT + fixT),
  };
}
export type PayResult = ReturnType<typeof payCalc>;

/* ── 내 연차: 올해 받은 개수 − 근무표에 올린 내 연차(1)·반차(0.5) = 남은 연차
   · 미사용분은 다음 해 1월 월급에 (8시간 × 1.5 × 통상시급)/개 ── */
export interface LvCfg {
  /** 연도별 받은 개수 */
  tot: Record<string, number>;
  /** 1개당 시간 · 배율 */
  h: number;
  rt: number;
  /** 연도별 회사 휴가 내역 (근무표에 안 올린 지난 연차) */
  ext?: Record<string, string[]>;
}

export function lvCfg(me: string): LvCfg {
  return Object.assign({ tot: {}, h: 8, rt: 1.5 }, LSjson<Partial<LvCfg>>('lv_' + me, {}));
}
export function lvSave(me: string, o: LvCfg) {
  LS('lv_' + me, JSON.stringify(o));
}

/** 회사 휴가 내역 날짜 모음 (달력·월급에서 연차로 계산) */
export function lvExtSet(me: string) {
  const e = lvCfg(me).ext || {};
  return new Set(Object.values(e).flat());
}

export interface LvUse {
  k: string;
  t: string;
  n: number;
  ext?: 1;
}

export function lvUsed(sch: Schedule, y: number): LvUse[] {
  const ys = String(y),
    me = sch.me,
    L = sch.live
      .filter(
        (x) =>
          x.kind === 'sub' &&
          x.who === me &&
          String(x.date || '').slice(0, 4) === ys &&
          (x.type === '연차' || x.type === '반차'),
      )
      .map((x) => ({ k: x.date as string, t: x.type as string, n: x.type === '반차' ? 0.5 : 1 }))
      .sort((a, b) => (a.k < b.k ? -1 : 1));
  const seen = new Set<string>(),
    days = new Set<string>(),
    out: LvUse[] = [];
  for (const x of L) {
    const id = x.k + x.t;
    if (seen.has(id)) continue;
    seen.add(id);
    days.add(x.k);
    out.push(x);
  }
  const ext = lvCfg(me).ext || {};
  (ext[ys] || []).forEach((k) => {
    if (!days.has(k)) {
      days.add(k);
      out.push({ k, t: '연차', n: 1, ext: 1 });
    }
  });
  return out.sort((a, b) => (a.k < b.k ? -1 : 1));
}

/** 회사 휴가 목록 붙여넣기 → 그해 연차 날짜 (공가·특가·교육 등은 뺌) */
export function lvParse(txt: string, y: number) {
  const out = new Set<string>();
  String(txt || '')
    .replace(/\r/g, '')
    .replace(/\n\s*~/g, ' ~')
    .split(/\n|;/)
    .forEach((line) => {
      if (/공가|특가|건강검진|이사|Work\s*Life|교육|병가|경조/i.test(line)) return;
      const ds: string[] = [];
      line.replace(
        /(\d{4})[-./](\d{1,2})[-./](\d{1,2})|(?:^|[^\d])(\d{1,2})\/(\d{1,2})(?!\d)/g,
        (m, a, b, c, d, e) => {
          ds.push(a ? a + '-' + pad(+b) + '-' + pad(+c) : y + '-' + pad(+d) + '-' + pad(+e));
          return m;
        },
      );
      if (!ds.length) return;
      const row = /연차|연가|개인사유/.test(line);
      if (/~/.test(line) && ds.length >= 2) {
        const a = fromKey(ds[0]),
          b = fromKey(ds[1]);
        let n = 0;
        for (; a <= b && n < 60; a.setDate(a.getDate() + 1), n++) out.add(key(a));
      } else (row ? ds.slice(0, 1) : ds).forEach((d) => out.add(d));
    });
  return [...out].filter((d) => d.slice(0, 4) === String(y) && !isNaN(fromKey(d).getTime())).sort();
}

export function lvInfo(sch: Schedule, y: number, P?: PayCfg, hr?: number) {
  const C = lvCfg(sch.me),
    tot = C.tot[y] != null && (C.tot[y] as unknown) !== '' ? +C.tot[y] : null,
    U = lvUsed(sch, y),
    used = U.reduce((a, x) => a + x.n, 0),
    tk = todayKey(),
    past = U.filter((x) => x.k <= tk).reduce((a, x) => a + x.n, 0);
  const left = tot == null ? null : Math.max(0, Math.round((tot - used) * 2) / 2);
  P = P || payCfg(sch.me);
  hr = hr != null ? hr : payHr(P);
  return {
    y,
    tot,
    U,
    used,
    past,
    left,
    h: +C.h || 8,
    rt: +C.rt || 1.5,
    hr,
    amt: left != null && hr > 0 ? Math.round(left * (+C.h || 8) * hr * (+C.rt || 1.5)) : 0,
  };
}
