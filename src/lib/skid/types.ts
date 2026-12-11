/** 근무 형태: D 주간 · N 야간 */
export type ShiftCode = 'D' | 'N';
/** 근무 그룹: 1st·2nd(g12) · 3rd(g3) */
export type GroupKey = 'g12' | 'g3';

export interface Team {
  k: string;
  g12: string;
  g3: string;
  /** 12일 순환에서의 위상 */
  ph: number;
}

export interface ShiftCfg {
  base: string;
  teams: Team[];
}

/** 서버(Google Apps Script)에 저장되는 레코드. kind 로 종류를 구분 */
export interface Rec {
  id: string;
  kind?: 'sub' | 'priv' | 'cfg' | string;
  del?: 1 | 0 | boolean;
  /** 마지막 수정 시각 (충돌 판정용) */
  u?: number;
  at?: number;
  // ── kind: 'sub' (근무 변경 · 대근)
  date?: string;
  text?: string;
  /** sub: 그룹 색상 · priv: 암호문(base64) */
  c?: string;
  grp?: GroupKey;
  who?: string;
  type?: string;
  sub?: string;
  by?: string;
  ed?: string;
  claim?: { by: string; at: number };
  // ── kind: 'priv' (암호화된 개인 일정 · 잠금 금고)
  owner?: string;
  iv?: string;
  salt?: string;
  v?: number;
  // ── kind: 'cfg'
  cfg?: ShiftCfg;
  [extra: string]: unknown;
}

/** 암호화 결과 (priv 레코드에 펼쳐 넣음) */
export type SealedPart = { iv: string; c: string };

export interface DayShift {
  D: Team | null;
  N: Team | null;
  off: Team[];
}

export interface Worker {
  n: string;
  s: ShiftCode;
  k?: string;
  x?: 1;
}

export interface Extra {
  n: string;
  g: GroupKey;
  s: ShiftCode;
  wd?: 1;
  p: { from?: string; to?: string; w: string; s?: ShiftCode }[];
}

export interface Mine {
  g: GroupKey;
}

export interface MyDay {
  s?: ShiftCode;
  lab: string;
  cls?: 'lv';
  ext?: 1;
  by?: string;
}

export type DayState = 'off' | 'lv' | 'day' | 'night' | 'subD' | 'subN';

export interface StInfo {
  st: DayState;
  b: string;
  lab: string;
}

/** 복호화된 개인 일정 */
export interface PrivEvent {
  /** 날짜 YYYY-MM-DD */
  d: string;
  /** 내용 */
  t: string;
  /** 시간 HH:MM (없으면 하루 종일) */
  tm?: string;
  /** 여러 날 일정 묶음 id · 순번 · 전체 일수 */
  g?: string;
  gi?: number;
  gn?: number;
}

export interface Pref {
  alarm?: boolean;
  vapid?: string;
  push?: unknown;
  [k: string]: unknown;
}

export interface ApiResult {
  ok?: boolean;
  err?: string;
  recs?: Rec[];
  me?: string;
  denied?: boolean;
  pref?: Pref;
  vapid?: string;
  push?: unknown;
  sent?: 'sent' | 'limit' | 'fail' | 'unknown' | string;
  note?: { title?: string; body?: string };
}

export interface Note {
  k: string;
  t: string;
  c: 'ok' | 'warn';
}
