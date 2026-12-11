/* ── 개인 일정 암호화 (이 휴대폰 안에서만 풀림) ──
   일정마다 AES-GCM 256 · 잠금 비밀번호를 만들면 PBKDF2(310,000회)로 만든 키로 데이터 키를 감싸 서버 금고(vault)에 둠 */
import type { SealedPart } from './types';

const enc = new TextEncoder(),
  dec = new TextDecoder();

export const b64 = (u: ArrayBuffer | Uint8Array) => {
  const a = new Uint8Array(u);
  let s = '';
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s);
};
export const ub64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** base64url → Uint8Array (VAPID 공개키) */
export const u8 = (b: string) => {
  const p = '='.repeat((4 - (b.length % 4)) % 4),
    r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(r, (c) => c.charCodeAt(0));
};

export async function deriveKey(pass: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );
}

export async function seal(obj: unknown, k: CryptoKey): Promise<SealedPart> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(obj)));
  return { iv: b64(iv), c: b64(c) };
}

export async function unseal<T = unknown>(r: { iv?: string; c?: string }, k: CryptoKey): Promise<T> {
  const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ub64(r.iv || '') }, k, ub64(r.c || ''));
  return JSON.parse(dec.decode(p));
}

export const newDK = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

export const impDK = (raw: ArrayBuffer) =>
  crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);

export const exportJwk = (k: CryptoKey) => crypto.subtle.exportKey('jwk', k);

export const importJwk = (j: JsonWebKey) =>
  crypto.subtle.importKey('jwk', j, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);

/** 데이터 키를 비밀번호로 감쌈 (vault v2) */
export async function wrapKey(pass: string, key: CryptoKey) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12)),
    pk = await deriveKey(pass, salt);
  const w = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    pk,
    new Uint8Array(await crypto.subtle.exportKey('raw', key)),
  );
  return { v: 2, salt: b64(salt), iv: b64(iv), c: b64(w) };
}

/** 비밀번호로 금고를 열어 데이터 키를 꺼냄 · 틀리면 null
 *  v1 금고는 비밀번호 키가 곧 데이터 키 */
export async function unwrapKey(
  pass: string,
  v: { v?: number; salt?: string; iv?: string; c?: string },
): Promise<CryptoKey | null> {
  const pk = await deriveKey(pass, ub64(v.salt || ''));
  try {
    if (v.v === 2)
      return await impDK(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ub64(v.iv || '') }, pk, ub64(v.c || '')));
    await unseal(v, pk);
    return pk;
  } catch {
    return null;
  }
}
