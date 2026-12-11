import type { Extra, GroupKey, ShiftCfg } from './types';

export const VERLBL = 'v1125m·Next';
export const APP_NAME = 'SKID 근무표';

/** 기본 근무 조 구성 (서버에 kind:'cfg' id:'shiftcfg' 레코드가 있으면 그걸 씀) */
export const SH_DEF: ShiftCfg = {
  base: '2026-11-07',
  teams: [
    { k: 'A', g12: '오지훈', g3: '고우성', ph: 0 },
    { k: 'B', g12: '우성제', g3: '유승규', ph: 6 },
    { k: 'C', g12: '김영준', g3: '유재혁', ph: 9 },
    { k: 'D', g12: '변영화', g3: '김완승', ph: 3 },
  ],
};

// ==== 인원·근무 순환 변동 (기간별) · 대시보드와 휴대폰이 같은 규칙을 씀 ====
/** 근무 순환이 하루 밀리는 날: 이날은 모든 조가 전날 근무를 한 번 더 (근무표 엑셀 26년 12월 기준: 12/25) */
export const SH_HOLD = ['2026-12-25'];
/** 조 구성원 교체: 2027-02-01 부터 1st·2nd A조 = 박윤혁 (오지훈은 평일 주간으로) */
export const SH_SWAP: { k: string; g: GroupKey; from?: string; to?: string; n: string }[] = [
  { k: 'A', g: 'g12', from: '2027-02-01', n: '박윤혁' },
];
/** 추가 인원: w=짝 조(그 조가 s 근무하는 날 같이 근무) · w="WD" 는 평일 주간(토·일·공휴일 휴무) */
export const SH_EXTRA: Extra[] = [
  {
    n: '박윤혁',
    g: 'g12',
    s: 'D',
    p: [
      { to: '2026-11-30', w: 'CD' },
      { from: '2026-12-02', to: '2027-01-31', w: 'AB' },
    ],
  },
  { n: '오지훈', g: 'g12', s: 'D', p: [{ from: '2027-02-01', w: 'WD' }] },
];

/** 12일 순환: 주간 3 · 휴무 3 · 야간 3 · 휴무 3 */
export const SH_PAT = 'DDDOOONNNOOO';

export const GRP: { g: GroupKey; n: string; c: string }[] = [
  { g: 'g12', n: '1st·2nd', c: 'b' },
  { g: 'g3', n: '3rd', c: 'r' },
];

export const TYPES = ['연차', '반차', '교육', '기타'];
/** 공휴일 휴무: 공휴일 근무를 휴무로 돌림 — 연차 개수에서 빠지지 않고, 내 공휴일 근무수당·야간가산도 없음 */
export const HOFF = '공휴일 휴무';

/** 요일 (일요일부터) */
export const W = '일월화수목금토';

/** 휴가 종류 → 달력 색 클래스 */
export const LVC: Record<string, string> = { 연차: 'yc', 반차: 'bc', 교육: 'ed', 기타: 'et' };
