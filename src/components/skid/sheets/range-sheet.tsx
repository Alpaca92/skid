'use client';

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { HOL } from '@/lib/skid/holidays';
import { addDays, md_, pad, spanDays, todayKey, uid } from '@/lib/skid/date';
import { seal } from '@/lib/skid/crypto';
import { useSkid } from '@/lib/skid/store';
import type { Rec } from '@/lib/skid/types';
import { TimeOptions } from './day-sheet';

const MAXD = 62;

/** 여러 날 일정: 달력에서 날짜를 드래그(또는 시작·끝 두 번 탭)해서 기간을 고르고 한 번에 넣기 */
export function RangeSheet({ k0, t0, tm0 }: { k0: string; t0: string; tm0: string }) {
  const st = useSkid();
  const [vy, setVy] = useState(+k0.slice(0, 4));
  const [vm, setVm] = useState(+k0.slice(5, 7) - 1);
  const [A, setA] = useState(k0);
  const [B, setB] = useState(k0);
  const [tapNext, setTapNext] = useState(false);
  const [t, setT] = useState(t0 || '');
  const [tm, setTm] = useState(tm0 || '');
  const [busy, setBusy] = useState(false);
  const drag = useRef({ on: false, moved: false });
  const gridRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const lo = A <= B ? A : B,
    hi = A <= B ? B : A,
    n = spanDays(lo, hi),
    tk = todayKey();

  const at = (e: React.PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    return el && el.dataset && el.dataset.k && gridRef.current?.contains(el) ? el.dataset.k : null;
  };
  const up = () => {
    if (!drag.current.on) return;
    drag.current.on = false;
    if (tapNext) setTapNext(false);
    else if (!drag.current.moved) setTapNext(true);
  };

  const prevM = () => {
    if (vm === 0) {
      setVm(11);
      setVy(vy - 1);
    } else setVm(vm - 1);
  };
  const nextM = () => {
    if (vm === 11) {
      setVm(0);
      setVy(vy + 1);
    } else setVm(vm + 1);
  };

  const submit = async () => {
    const text = t.trim();
    if (!text) {
      inputRef.current?.focus();
      toast('일정 내용을 입력하세요');
      return;
    }
    if (n > MAXD) return;
    setBusy(true);
    if (!(await st.ensureKey())) {
      setBusy(false);
      st.openSheet({ kind: 'lock' });
      return;
    }
    const key = useSkid.getState().key!,
      g = 'g' + uid(),
      now = Date.now(),
      list: Rec[] = [];
    for (let i = 0; i < n; i++) {
      const s = await seal({ d: addDays(lo, i), t: text, tm, g, gi: i + 1, gn: n }, key);
      list.push({ id: 'p' + uid(), kind: 'priv', owner: st.me, ...s, u: now });
    }
    const ok = await st.saveMany(list, `${n}일 일정을 넣었어요`);
    if (ok) useSkid.getState().openDay(lo);
    else setBusy(false);
  };

  // 이번 달 칸
  const f = new Date(vy, vm, 1),
    nd = new Date(vy, vm + 1, 0).getDate();
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < f.getDay(); i++) cells.push(<button key={'e' + i} className="em" type="button" tabIndex={-1} />);
  for (let d = 1; d <= nd; d++) {
    const k = vy + '-' + pad(vm + 1) + '-' + pad(d),
      w = (f.getDay() + d - 1) % 7,
      c = [HOL[k] ? 'ho' : w === 0 ? 'su' : w === 6 ? 'sa' : ''];
    if (k >= lo && k <= hi) c.push('in');
    if (k === lo) c.push('st');
    if (k === hi) c.push('en');
    if (k === tk) c.push('td');
    cells.push(
      <button key={k} type="button" data-k={k} className={c.join(' ')}>
        {d}
      </button>,
    );
  }

  return (
    <>
      <div className="dsHead">
        <button className="dsX" type="button" id="xBtn" aria-label="뒤로" onClick={() => st.openDay(k0)}>
          ‹
        </button>
        <b>여러 날 일정</b>
        <span />
      </div>
      <div className="rgM">
        <button className="ib" type="button" aria-label="이전 달" onClick={prevM}>
          ‹
        </button>
        <b>
          {vy}.{vm + 1}
        </b>
        <button className="ib" type="button" aria-label="다음 달" onClick={nextM}>
          ›
        </button>
      </div>
      <div className="rgW">
        {[...'일월화수목금토'].map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div
        className="rgG"
        ref={gridRef}
        onPointerDown={(e) => {
          const k = at(e);
          if (!k) return;
          e.preventDefault();
          drag.current = { on: true, moved: false };
          if (tapNext) setB(k);
          else {
            setA(k);
            setB(k);
          }
        }}
        onPointerMove={(e) => {
          if (!drag.current.on) return;
          const k = at(e);
          if (!k || k === B) return;
          if (!tapNext) drag.current.moved = true;
          setB(k);
        }}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={() => {
          if (drag.current.on && drag.current.moved) up();
        }}
      >
        {cells}
      </div>
      <div className="rgSum">
        {md_(lo)}
        {n > 1 ? ` ~ ${md_(hi)}` : ''} · <span style={{ color: 'var(--p)' }}>{n}일</span>
        {tapNext && <small>끝나는 날을 누르세요</small>}
      </div>
      <div className="addEv">
        <input
          ref={inputRef}
          maxLength={100}
          placeholder="일정 입력 (예: 여행, 교육)"
          autoComplete="off"
          enterKeyHint="done"
          value={t}
          onChange={(e) => setT(e.target.value)}
        />
        <select aria-label="시간" value={tm} onChange={(e) => setTm(e.target.value)}>
          <TimeOptions />
        </select>
      </div>
      <button className="rgBtn" type="button" disabled={n > MAXD || busy} onClick={() => void submit()}>
        {n > MAXD ? `최대 ${MAXD}일까지 넣을 수 있어요` : `${n}일 일정 넣기`}
      </button>
      <p className="hint2">
        날짜를 누른 채로 끌면 기간이 골라져요. 다음 달까지 이어지면 시작일을 누르고 › 로 넘겨 끝나는 날을 누르세요. 🔒 나만 보는 일정이에요.
      </p>
    </>
  );
}
