/** localStorage 래퍼 · 모든 키 앞에 'skidP_' (원본 앱과 같은 키라 기존 휴대폰 데이터가 그대로 이어짐)
 *  LS(k) 읽기 · LS(k, v) 쓰기 · LS(k, null) 지우기 */
export function LS(k: string): string | null;
export function LS(k: string, v: string | null): void;
export function LS(k: string, v?: string | null): string | null | void {
  try {
    if (v === undefined) return localStorage.getItem('skidP_' + k);
    if (v === null) localStorage.removeItem('skidP_' + k);
    else localStorage.setItem('skidP_' + k, v);
  } catch {
    return null;
  }
}

export function LSjson<T>(k: string, fallback: T): T {
  try {
    const v = JSON.parse(LS(k) || 'null');
    return v == null ? fallback : (v as T);
  } catch {
    return fallback;
  }
}

/** 원본 테마 키 (next-themes storageKey 로 그대로 씀) */
export const THEME_KEY = 'skidP_theme';
