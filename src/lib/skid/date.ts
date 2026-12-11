import { W } from './constants';
import type { Rec } from './types';

export const pad = (n: number) => String(n).padStart(2, '0');

/** Date → 'YYYY-MM-DD' (로컬 시간 기준) */
export const key = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

/** 'YYYY-MM-DD' → 로컬 자정 Date */
export const fromKey = (k: string) => new Date(k + 'T00:00');

/** 'YYYY-MM-DD' → 1970-01-01 부터 지난 날 수 (시간대 영향 없음) */
export const dNum = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 864e5);
};

export const todayKey = () => key(new Date());

export const addDays = (k: string, n: number) => {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return key(d);
};

/** 두 날짜 사이 일수 (양 끝 포함) */
export const spanDays = (a: string, b: string) =>
  Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5) + 1;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const recU = (r: Rec) => r.u || r.at || 0;

/** 레코드를 고칠 때 새 수정시각: 지금, 단 기존 값보다는 항상 크게 (충돌 판정용) */
export const nextU = (r: Rec, now = Date.now()) => Math.max(now, recU(r) + 1);

/** '12/25(목)' */
export const md_ = (k: string) => {
  const d = fromKey(k);
  return d.getMonth() + 1 + '/' + d.getDate() + '(' + W[d.getDay()] + ')';
};

/** '12/25' */
export const mdShort = (k: string) => `${+k.slice(5, 7)}/${+k.slice(8)}`;

/** '13:30' → '오후 1:30' */
export const tLbl = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + String(m).padStart(2, '0');
};

/** 30분 단위 시간 (00:00 ~ 23:30) */
export const SLOTS = Array.from({ length: 48 }, (_, i) => pad(Math.floor(i / 2)) + ':' + (i % 2 ? '30' : '00'));

export const won = (x: number) => Math.round(x).toLocaleString('ko-KR') + '원';
