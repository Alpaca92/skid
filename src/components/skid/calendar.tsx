'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { GRP, W } from '@/lib/skid/constants';
import { key, pad } from '@/lib/skid/date';
import { HOL } from '@/lib/skid/holidays';
import { otH, otMap, hSum } from '@/lib/skid/pay';
import { bigLabel, lvc, workers, type Schedule } from '@/lib/skid/schedule';
import { eventsOf, useSchedule, useSkid } from '@/lib/skid/store';
import type { ShiftCode } from '@/lib/skid/types';
import { SyncLabel } from './sync-label';

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Calendar() {
  const Y = useSkid((s) => s.Y),
    M = useSkid((s) => s.M),
    sel = useSkid((s) => s.sel),
    view = useSkid((s) => s.view),
    pv = useSkid((s) => s.pv),
    me = useSkid((s) => s.me),
    localRev = useSkid((s) => s.localRev),
    openDay = useSkid((s) => s.openDay);
  const sch = useSchedule();
  const OTM = useMemo(() => (sch.mine ? otMap(me) : {}), [sch, me, localRev]); // eslint-disable-line react-hooks/exhaustive-deps

  const gridRef = useRef<HTMLDivElement>(null),
    wrapRef = useRef<HTMLDivElement>(null),
    ymRef = useRef<HTMLElement>(null);
  /** 달을 넘길 때: 지금 달력을 사진처럼 복사해 두었다가 새 달과 함께 위/아래로 이어지게 움직임 */
  const pending = useRef<{ dir: number; snap: HTMLElement | null; from: number } | null>(null);
  const flashToday = useRef(false);

  const snapGrid = () => {
    const g = gridRef.current;
    if (!g) return null;
    const c = g.cloneNode(true) as HTMLElement;
    c.removeAttribute('id');
    c.classList.add('ghost');
    c.setAttribute('aria-hidden', 'true');
    c.style.transform = g.style.transform;
    c.style.opacity = g.style.opacity;
    return c;
  };

  const goRef = useRef((dir: number, from = 0) => {
    const s = useSkid.getState();
    let y = s.Y,
      m = s.M + dir;
    if (m < 0) {
      m = 11;
      y--;
    }
    if (m > 11) {
      m = 0;
      y++;
    }
    pending.current = { dir, snap: snapGrid(), from };
    s.setYM(y, m);
  });

  const goToday = () => {
    const s = useSkid.getState(),
      t = new Date(),
      d = (t.getFullYear() - s.Y) * 12 + (t.getMonth() - s.M);
    if (d) {
      pending.current = { dir: d > 0 ? 1 : -1, snap: snapGrid(), from: 0 };
      flashToday.current = true;
      s.setYM(t.getFullYear(), t.getMonth());
    } else doFlash();
  };
  const doFlash = () => {
    const tc = gridRef.current?.querySelector<HTMLElement>('.day.isToday');
    if (tc) {
      tc.classList.remove('flash');
      void tc.offsetWidth;
      tc.classList.add('flash');
    }
  };

  // 새 달이 그려진 직후 슬라이드
  useLayoutEffect(() => {
    const p = pending.current;
    pending.current = null;
    if (flashToday.current) {
      flashToday.current = false;
      doFlash();
    }
    const g = gridRef.current,
      gw = wrapRef.current,
      ym = ymRef.current;
    if (!p || !p.snap || !g || !gw || !ym || reduceMotion()) return;
    const { dir, snap, from } = p;
    try {
      gw.querySelectorAll('.grid.ghost').forEach((x) => x.remove());
      g.getAnimations().forEach((a) => a.cancel());
      const h = gw.clientHeight || 400,
        ease = 'cubic-bezier(.22,.9,.28,1)',
        dur = Math.round(460 - Math.min(Math.abs(from) / h, 1) * 160);
      gw.appendChild(snap);
      snap.animate(
        [
          { transform: `translateY(${from}px)`, opacity: snap.style.opacity || 1 },
          { transform: `translateY(${-dir * h}px)`, opacity: 0.15 },
        ],
        { duration: dur, easing: ease, fill: 'forwards' },
      ).onfinish = () => snap.remove();
      g.animate(
        [
          { transform: `translateY(${dir * h + from}px)`, opacity: 0.3 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: dur, easing: ease },
      );
      ym.animate(
        [
          { transform: `translateY(${dir * 10}px)`, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 300, easing: 'ease-out' },
      );
    } catch {}
  }, [Y, M]);

  // 보기(내 근무 ↔ 전체) 바꿀 때 살짝 커지며 나타남
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    try {
      gridRef.current?.animate(
        [
          { opacity: 0.25, transform: 'scale(.985)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1)' },
      );
    } catch {}
  }, [view]);

  // 위·아래로 밀어서 달 넘기기 (아이폰 사파리의 좌우 '뒤로 가기' 제스처와 겹치지 않게) · 손가락을 따라 움직이다 넘어감
  useEffect(() => {
    const gw = wrapRef.current;
    if (!gw) return;
    let sx: number | null = null,
      sy = 0,
      dy = 0,
      drag = false,
      t0 = 0;
    const start = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        sx = null;
        return;
      }
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      dy = 0;
      drag = false;
      t0 = Date.now();
    };
    const move = (e: TouchEvent) => {
      if (sx == null) return;
      const dx = e.touches[0].clientX - sx;
      dy = e.touches[0].clientY - sy;
      if (!drag && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) drag = true;
      if (drag) {
        e.preventDefault();
        const gg = gridRef.current!;
        gg.getAnimations().forEach((a) => a.cancel());
        const h = gw.clientHeight || 400,
          r = dy / (1 + Math.abs(dy) / h); // 끝으로 갈수록 살짝 무겁게
        gg.style.transform = `translateY(${r}px)`;
        gg.style.opacity = String(1 - Math.min(Math.abs(r) / h, 0.5));
      }
    };
    const end = () => {
      if (sx == null) return;
      sx = null;
      const gg = gridRef.current!;
      if (!drag) return;
      const h = gw.clientHeight || 400,
        r = dy / (1 + Math.abs(dy) / h),
        fast = Math.abs(dy) / Math.max(1, Date.now() - t0) > 0.5;
      if (Math.abs(r) > h * 0.18 || (fast && Math.abs(dy) > 30)) {
        gg.style.transform = '';
        gg.style.opacity = '';
        goRef.current(dy < 0 ? 1 : -1, r);
      } else {
        gg.animate(
          [
            { transform: `translateY(${r}px)`, opacity: gg.style.opacity || 1 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1)' },
        );
        gg.style.transform = '';
        gg.style.opacity = '';
      }
    };
    gw.addEventListener('touchstart', start, { passive: true });
    gw.addEventListener('touchmove', move, { passive: false });
    gw.addEventListener('touchend', end, { passive: true });
    gw.addEventListener('touchcancel', end, { passive: true });
    return () => {
      gw.removeEventListener('touchstart', start);
      gw.removeEventListener('touchmove', move);
      gw.removeEventListener('touchend', end);
      gw.removeEventListener('touchcancel', end);
    };
  }, []);

  // ── 이번 달 칸들 ──
  const f = new Date(Y, M, 1),
    s0 = new Date(f);
  s0.setDate(1 - f.getDay());
  const n = new Date(Y, M + 1, 0).getDate() + f.getDay() > 35 ? 42 : 35,
    tk = key(new Date()),
    m = sch.mine;
  const days = Array.from({ length: n }, (_, i) => {
    const d = new Date(s0);
    d.setDate(s0.getDate() + i);
    return d;
  });

  return (
    <section className="card" id="cal">
      <div className="nav">
        <button className="ib" id="prv" type="button" aria-label="이전 달" onClick={() => goRef.current(-1)}>
          ‹
        </button>
        <b id="ym" ref={ymRef}>
          {Y}.{pad(M + 1)}
        </b>
        <button className="ib" id="nxt" type="button" aria-label="다음 달" onClick={() => goRef.current(1)}>
          ›
        </button>
        <SyncLabel />
        <button className="today" id="tdy" type="button" onClick={goToday}>
          오늘
        </button>
      </div>
      <div className="wk">
        {[...W].map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="gridWrap" ref={wrapRef}>
        <div className="grid" id="grid" ref={gridRef} style={{ '--rows': n / 7 } as React.CSSProperties}>
          {days.map((d) => {
            const k = key(d),
              hol = HOL[k],
              o = sch.st(k),
              evs = eventsOf(pv, k);
            const cls = [
              'day',
              'st-' + o.st,
              d.getMonth() !== M && 'out',
              d.getDay() === 0 && 'sun',
              d.getDay() === 6 && 'sat',
              hol && 'hol',
              k === tk && 'isToday',
              k === sel && 'sel',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={k}
                type="button"
                className={cls}
                data-k={k}
                aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일${hol ? ' ' + hol : ''} ${o.lab}${evs.length ? ' 일정 ' + evs.length + '개' : ''}`}
                onClick={() => openDay(k)}
              >
                <span className="dn">{d.getDate()}</span>
                {view === 'all' ? (
                  <AllCell k={k} sch={sch} />
                ) : (
                  <>
                    {m && <span className={`big b-${o.st}${lvc(o)}`}>{bigLabel(o)}</span>}
                    {m && o.st === 'off' && <ReqTags k={k} sch={sch} />}
                    {o.st.startsWith('sub') && <span className="bsub">{sch.myDay(k)?.by || ''}</span>}
                    {OTM[k] && <OtBadge L={OTM[k]} />}
                  </>
                )}
                {hol && <span className="hn">{hol}</span>}
                <span className="evs">
                  {evs.slice(0, 2).map((e) => (
                    <span key={e.id} className="ev">
                      {e.t}
                    </span>
                  ))}
                  {evs.length > 2 && <span className="more">+{evs.length - 2}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** 쉬는 날 같은 팀에 대근 미정이 있으면 '주간/야간 대근 구해요' */
function ReqTags({ k, sch }: { k: string; sch: Schedule }) {
  const R = sch.openReqs(k);
  if (!R.length || !sch.mine) return null;
  const Wk = workers(k, sch.dayShift(k), sch.mine.g);
  return (['D', 'N'] as ShiftCode[])
    .filter((S) =>
      R.some((x) => {
        const w = Wk.find((w) => w.n === x.who);
        return (w ? w.s : 'D') === S;
      }),
    )
    .map((S) => (
      <span key={S} className={`req rq${S}`}>
        {S === 'D' ? '주간' : '야간'} 대근 구해요
      </span>
    ));
}

function OtBadge({ L }: { L: { m?: string; s?: string; e?: string; h?: [number, number, number]; id: string; d: string }[] }) {
  const h = L.reduce((t, x) => t + hSum(otH(x)), 0),
    rs = [...new Set(L.map((x) => String(x.m || '').trim()).filter(Boolean))],
    why = rs.length ? rs.join('·') : 'OT';
  return (
    <span className="otb" title={`${why} ${h}시간`}>
      <span className="otW">{why}</span>
      <span className="otH">{h}h</span>
    </span>
  );
}

/** 전체 보기: 그날 내 그룹의 주간·야간 조 + 근무 변경 표시 (이름은 날짜를 누르면 표로) */
function AllCell({ k, sch }: { k: string; sch: Schedule }) {
  const ds = sch.dayShift(k),
    g = sch.mine ? sch.mine.g : GRP[0].g,
    ws = workers(k, ds, g),
    sg = sch.subsOf(k).filter((z) => z.grp === g);
  const line = (s: ShiftCode, lab: string) => {
    const L = ws.filter((w) => w.s === s);
    if (!L.length) return null;
    const t = s === 'D' ? ds.D : ds.N;
    const me1 = L.some((w) => w.n === sch.me);
    const sb = L.filter((w) => sg.some((z) => z.who === w.n && z.sub)).length,
      nd = L.filter((w) => sg.some((z) => z.who === w.n && !z.sub)).length;
    const cls = ['al', 'al' + s, t && 't' + t.k, sb && 'hasSub', nd && 'need', me1 && 'mine'].filter(Boolean).join(' ');
    return (
      <span className={cls} title={nd ? `${s === 'D' ? '주간' : '야간'} 대근 구해요` : sb ? `대근 ${sb}건` : ''}>
        {nd ? <i className="aln">!</i> : null}
        <b>
          {lab}
          {t ? t.k : ''}
        </b>
        {L.length > 1 && !t ? L.length : ''}
        {sb && !nd ? <i className="alc">⇄{sb > 1 ? sb : ''}</i> : null}
      </span>
    );
  };
  return (
    <span className="alWrap">
      {line('D', '주')}
      {line('N', '야')}
    </span>
  );
}
