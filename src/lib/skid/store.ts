'use client';

import { useMemo } from 'react';
import { toast } from 'sonner';
import { create } from 'zustand';
import { gasCall, gasUrl, type Conn, type Op } from './api';
import { exportJwk, importJwk, newDK, unseal, unwrapKey, wrapKey } from './crypto';
import { fromKey, nextU, recU, todayKey } from './date';
import { diffNotes } from './notes';
import { lvExtSet } from './pay';
import { Schedule } from './schedule';
import { LS } from './storage';
import type { Note, Pref, PrivEvent, Rec } from './types';

/** 아래에서 올라오는 창 종류 */
export type SheetState =
  | { kind: 'day'; k: string }
  | { kind: 'range'; k: string; t: string; tm: string }
  | { kind: 'ot'; k: string }
  | { kind: 'lock'; mode?: 'change' }
  | { kind: 'settings' }
  | { kind: 'pay' }
  | { kind: 'leave'; back?: boolean };

export type View = 'me' | 'all';

interface SkidState {
  conn: Conn | null;
  /** boot: 불러오는 중 · bad: 개인 링크 없음/만료 · app: 달력 */
  phase: 'boot' | 'bad' | 'app';
  me: string;
  recs: Rec[];
  /** 복호화된 내 일정 (레코드 id → 수정시각·내용) */
  pv: Record<string, { u: number; v: PrivEvent }>;
  key: CryptoKey | null;
  Y: number;
  M: number;
  sel: string | null;
  view: View;
  lastSync: number;
  busy: boolean;
  syncErr: boolean;
  pref: Pref | null;
  sheet: SheetState | null;
  /** 바뀔 때마다 창 등장 애니메이션을 다시 재생 */
  sheetSeq: number;
  notes: Note[];
  /** 이 휴대폰에만 저장하는 값(월급·OT·연차)이 바뀌면 올림 → 다시 계산 */
  localRev: number;

  init(): void;
  call(op: Op, list?: Rec[], extra?: Record<string, unknown>): ReturnType<typeof gasCall>;
  load(quiet?: boolean): Promise<void>;
  saveMany(list: Rec[], okMsg: string): Promise<boolean>;
  save(rec: Rec, okMsg: string): Promise<boolean>;

  vault(): Rec | undefined;
  locked(): boolean;
  ensureKey(): Promise<boolean>;
  rememberKey(): Promise<void>;
  setPassword(pass: string): Promise<boolean>;
  unlock(pass: string): Promise<boolean>;
  resetVault(): Promise<boolean>;
  lockNow(): void;

  openSheet(s: SheetState, opt?: { animate?: boolean }): void;
  closeSheet(): void;
  openDay(k: string, opt?: { animate?: boolean }): void;
  /** 그 날짜가 있는 달로 이동하고 날짜 창 열기 */
  goDay(k: string): void;
  setYM(Y: number, M: number): void;
  setView(v: View): void;
  pushNote(t: string, c?: Note['c'], k?: string): void;
  shiftNote(): void;
  bumpLocal(): void;
}

const vaultIdOf = (me: string) => 'vault:' + me;

async function decryptAll(recs: Rec[], me: string, key: CryptoKey | null, prev: SkidState['pv']) {
  if (!key) return prev;
  const pv = { ...prev };
  for (const r of recs) {
    if (r.kind !== 'priv' || r.del || r.id === vaultIdOf(me) || r.owner !== me) continue;
    const c = pv[r.id];
    if (c && c.u === recU(r)) continue;
    try {
      pv[r.id] = { u: recU(r), v: await unseal<PrivEvent>(r, key) };
    } catch {}
  }
  for (const id in pv) {
    const r = recs.find((x) => x.id === id);
    if (!r || r.del) delete pv[id];
  }
  return pv;
}

export const useSkid = create<SkidState>()((set, get) => {
  /** 레코드나 키가 바뀐 뒤 복호화해서 반영 */
  const refreshPv = async () => {
    const { recs, me, key, pv } = get();
    set({ pv: await decryptAll(recs, me, key, pv) });
  };

  const checkNotes = (silent?: boolean) => {
    const { recs, me } = get();
    const add = diffNotes(new Schedule(recs, me), silent);
    if (add.length) {
      set((s) => ({ notes: s.notes.concat(add) }));
      try {
        navigator.vibrate?.(60);
      } catch {}
    }
  };

  const restoreKey = async () => {
    const me = get().me,
      s = LS('k_' + me);
    if (!s) return;
    try {
      set({ key: await importJwk(JSON.parse(s)) });
    } catch {
      LS('k_' + me, null);
    }
  };

  return {
    conn: null,
    phase: 'boot',
    me: '',
    recs: [],
    pv: {},
    key: null,
    Y: 2026,
    M: 0,
    sel: null,
    view: 'me',
    lastSync: 0,
    busy: false,
    syncErr: false,
    pref: null,
    sheet: null,
    sheetSeq: 0,
    notes: [],
    localRev: 0,

    init() {
      if (get().conn) return;
      const QS = new URLSearchParams(location.search);
      const tok = QS.get('u') || LS('u') || '',
        aid = QS.get('a') || LS('a') || '';
      if (QS.get('u') && QS.get('a')) {
        LS('u', QS.get('u'));
        LS('a', QS.get('a'));
      }
      const api = gasUrl(aid);
      const conn: Conn = { tok, aid, api, page: location.origin + location.pathname, ready: !!(tok && api) };
      const t = new Date();
      const v = LS('view');
      set({
        conn,
        me: LS('me') || '',
        Y: t.getFullYear(),
        M: t.getMonth(),
        view: v === 'all' ? 'all' : 'me',
      });
      if (!conn.ready) {
        set({ phase: 'bad' });
        return;
      }
      /* 알림용 서비스워커: 알림 신호를 받으면 내 알림 내용을 가져와 보여 줌 */
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
        try {
          caches
            .open('skid-cfg')
            .then((c) => c.put('cfg', new Response(JSON.stringify({ api, tok }))))
            .catch(() => {});
        } catch {}
      }
      void get().load();
    },

    async call(op, list, extra) {
      const c = get().conn;
      if (!c || !c.api) throw new Error('no api');
      return gasCall(c.api, c.tok, op, list || [], extra);
    },

    async load(quiet) {
      if (get().busy) return;
      set({ busy: true, syncErr: false });
      try {
        const r = await get().call('list');
        if (!r || !r.ok) {
          if (r && r.err === 'pin') {
            set({ phase: 'bad' });
            return;
          }
          throw new Error('응답 없음');
        }
        const recs = r.recs || [];
        let me = get().me;
        if (r.me && r.me !== 'admin' && r.me !== me) {
          me = r.me;
          LS('me', me);
        }
        set({ recs, me, lastSync: Date.now() });
        if (!me) {
          set({ phase: 'bad' });
          return;
        }
        if (!get().key) await restoreKey();
        await refreshPv();
        set({ phase: 'app' });
        checkNotes();
      } catch {
        if (!quiet) toast('불러오기 실패 · 인터넷 연결을 확인하세요');
        set({ syncErr: true });
        if (get().me && get().phase === 'boot') set({ phase: 'app' });
      } finally {
        set({ busy: false });
      }
    },

    async saveMany(list, okMsg) {
      const prev = get().recs;
      const next = prev.slice();
      for (const rec of list) {
        const i = next.findIndex((r) => r.id === rec.id);
        if (i >= 0) next[i] = rec;
        else next.push(rec);
      }
      set({ recs: next });
      await refreshPv();
      set({ busy: true, syncErr: false });
      let ok = false;
      try {
        let r = await get().call('save', list);
        // 다른 사람이 저장 중이면 잠깐 기다렸다 다시
        for (let i = 0; i < 3 && r && r.err === 'busy'; i++) {
          await new Promise((z) => setTimeout(z, 2500 + i * 2500));
          r = await get().call('save', list);
        }
        if (!r || !r.ok) throw new Error((r && r.err) || '');
        set({ recs: r.recs || get().recs, lastSync: Date.now() });
        ok = !r.denied;
        toast(r.denied ? '본인 일정·근무만 바꿀 수 있어요' : okMsg);
      } catch {
        set({ recs: prev });
        toast('저장 실패 · 인터넷 연결을 확인하세요');
      } finally {
        set({ busy: false });
      }
      await refreshPv();
      if (ok) checkNotes(true);
      return ok;
    },

    save(rec, okMsg) {
      return get().saveMany([rec], okMsg);
    },

    // ── 잠금 금고 ──
    vault() {
      const { recs, me } = get();
      return recs.find((r) => !r.del && r.id === vaultIdOf(me));
    },
    locked() {
      return !!get().vault() && !get().key;
    },
    async rememberKey() {
      const { me, key } = get();
      if (LS('lockEach') === '1' && get().vault()) {
        LS('k_' + me, null);
        return;
      }
      if (key) LS('k_' + me, JSON.stringify(await exportJwk(key)));
    },
    async ensureKey() {
      if (get().key) return true;
      if (get().vault()) return false;
      set({ key: await newDK() });
      await get().rememberKey();
      return true;
    },
    async setPassword(pass) {
      if (!get().key && get().vault()) return false;
      if (!get().key) set({ key: await newDK() });
      const me = get().me,
        w = await wrapKey(pass, get().key as CryptoKey),
        old = get().recs.find((r) => r.id === vaultIdOf(me));
      const ok = await get().saveMany(
        [{ id: vaultIdOf(me), kind: 'priv', owner: me, ...w, u: old ? nextU(old) : Date.now() }],
        '잠금 비밀번호를 저장했어요',
      );
      if (ok) await get().rememberKey();
      return ok;
    },
    async unlock(pass) {
      const v = get().vault();
      if (!v) return false;
      const k = await unwrapKey(pass, v);
      if (!k) return false;
      set({ key: k });
      await get().rememberKey();
      await refreshPv();
      return true;
    },
    async resetVault() {
      const { recs, me } = get(),
        t = Date.now(),
        L: Rec[] = recs
          .filter((r) => r.kind === 'priv' && !r.del && r.owner === me)
          .map((r) => ({ id: r.id, kind: 'priv', owner: me, del: 1, u: nextU(r, t) }));
      if (L.length && !(await get().saveMany(L, '내 일정을 모두 지웠어요'))) return false;
      LS('k_' + me, null);
      set({ key: null, pv: {} });
      return true;
    },
    lockNow() {
      if (!get().vault()) return;
      LS('k_' + get().me, null);
      set({ key: null, pv: {} });
    },

    // ── 화면 ──
    openSheet(s, opt) {
      const cur = get().sheet;
      set((st) => ({ sheet: s, sheetSeq: !cur || opt?.animate ? st.sheetSeq + 1 : st.sheetSeq }));
    },
    closeSheet() {
      set({ sheet: null, sel: null });
    },
    openDay(k, opt) {
      get().openSheet({ kind: 'day', k }, opt);
      set({ sel: k });
    },
    goDay(k) {
      const d = fromKey(k);
      set({ Y: d.getFullYear(), M: d.getMonth() });
      get().openDay(k);
    },
    setYM(Y, M) {
      set({ Y, M });
    },
    setView(v) {
      LS('view', v);
      set({ view: v });
    },
    pushNote(t, c = 'ok', k) {
      set((s) => ({ notes: s.notes.concat({ t, c, k: k || todayKey() }) }));
      try {
        navigator.vibrate?.(60);
      } catch {}
    },
    shiftNote() {
      set((s) => ({ notes: s.notes.slice(1) }));
    },
    bumpLocal() {
      set((s) => ({ localRev: s.localRev + 1 }));
    },
  };
});

/** 지금 레코드 기준 근무 계산 모델 (레코드·나·이 휴대폰 저장값이 바뀔 때만 새로 만듦) */
export function useSchedule() {
  const recs = useSkid((s) => s.recs),
    me = useSkid((s) => s.me),
    rev = useSkid((s) => s.localRev);
  return useMemo(() => {
    void rev; // 회사 휴가 내역(이 휴대폰 저장)이 바뀌면 다시 만듦
    const ext = me ? lvExtSet(me) : new Set<string>();
    return new Schedule(recs, me, (k) => ext.has(k));
  }, [recs, me, rev]);
}

/** 그날 내 일정 (시간순) */
export function eventsOf(pv: SkidState['pv'], k: string) {
  return Object.entries(pv)
    .filter(([, e]) => e.v.d === k)
    .map(([id, e]) => ({ id, ...e.v }))
    .sort((a, b) => ((a.tm || '~') < (b.tm || '~') ? -1 : (a.tm || '~') > (b.tm || '~') ? 1 : 0));
}
