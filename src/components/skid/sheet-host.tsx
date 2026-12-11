'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addDays } from '@/lib/skid/date';
import { useSkid, type SheetState } from '@/lib/skid/store';
import { DaySheet } from './sheets/day-sheet';
import { LeaveSheet } from './sheets/leave-sheet';
import { LockSheet } from './sheets/lock-sheet';
import { OtSheet } from './sheets/ot-sheet';
import { PaySheet } from './sheets/pay-sheet';
import { RangeSheet } from './sheets/range-sheet';
import { SettingsSheet } from './sheets/settings-sheet';

const ident = (s: SheetState) => s.kind + ':' + ('k' in s ? s.k : '');
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isField = (el: Element | null) => !!el && /INPUT|SELECT|TEXTAREA/.test(el.tagName);

/** 아래에서 올라오는 창 (+ 뒤 어두운 막) */
export function SheetHost() {
  const sheet = useSkid((s) => s.sheet),
    seq = useSkid((s) => s.sheetSeq),
    closeSheet = useSkid((s) => s.closeSheet);
  const ref = useRef<HTMLDivElement>(null);

  // 닫힐 때도 내용을 남겨 둬서 내려가는 동안 보이게
  const [shown, setShown] = useState(sheet);
  if (sheet && sheet !== shown) setShown(sheet);
  const cur = sheet || shown;
  const id = cur ? ident(cur) : '';

  // 등장 애니메이션 (처음 열 때 · 다른 창으로 넘어갈 때) — CSS 애니메이션을 다시 재생하려고 class 를 직접 붙였다 뗌
  useLayoutEffect(() => {
    const sh = ref.current;
    if (!seq || !sh) return;
    sh.classList.remove('sIn');
    void sh.offsetWidth;
    sh.classList.add('sIn');
    const t = setTimeout(() => sh.classList.remove('sIn'), 700);
    return () => clearTimeout(t);
  }, [seq]);

  // 다른 창으로 바뀌면 맨 위부터
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [id]);

  // 실제로 보이는 화면 높이(주소창·툴바 제외)를 따라가서 창이 위로 넘치지 않게
  // 아이폰은 키보드가 올라와도 화면 크기가 그대로라 아래 창이 키보드 뒤로 숨음 → 키보드 바로 위에 창을 붙임
  // 주의: 아이폰 사파리는 키보드가 올라오면 innerHeight 도 같이 줄어듦 → 화면 전체 높이는 clientHeight(키보드와 무관)로 계산
  useEffect(() => {
    const sh = ref.current!;
    let t: ReturnType<typeof setTimeout> | undefined;
    const fitVh = () => {
      const vv = window.visualViewport,
        h = vv ? vv.height : innerHeight,
        LH = Math.max(document.documentElement.clientHeight || 0, 0) || innerHeight,
        kb = vv ? Math.max(0, Math.round(LH - vv.height - vv.offsetTop)) : 0;
      if (kb > 80) {
        sh.classList.add('kb');
        sh.style.bottom = kb + 'px';
        sh.style.setProperty('max-height', Math.round(h - 8) + 'px', 'important');
        const ae = document.activeElement;
        if (ae && sh.contains(ae) && isField(ae)) {
          clearTimeout(t);
          t = setTimeout(() => keepVisible(sh, ae as HTMLElement), 60);
        }
      } else {
        sh.classList.remove('kb');
        sh.style.bottom = '';
        sh.style.removeProperty('max-height');
        document.documentElement.style.setProperty('--avh', Math.round(h) + 'px');
      }
    };
    // 입력칸을 누르면 키보드가 다 올라온 뒤 그 칸이 창 가운데 오도록
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (!isField(el)) return;
      [120, 350, 650].forEach((d) =>
        setTimeout(() => {
          fitVh();
          if (document.activeElement === el) keepVisible(sh, el);
        }, d),
      );
    };
    const onFocusOut = () => setTimeout(fitVh, 250);
    fitVh();
    window.scrollTo(0, 0);
    addEventListener('resize', fitVh);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', fitVh);
    vv?.addEventListener('scroll', fitVh);
    sh.addEventListener('focusin', onFocusIn);
    sh.addEventListener('focusout', onFocusOut);
    return () => {
      clearTimeout(t);
      removeEventListener('resize', fitVh);
      vv?.removeEventListener('resize', fitVh);
      vv?.removeEventListener('scroll', fitVh);
      sh.removeEventListener('focusin', onFocusIn);
      sh.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  // 아래로 끌어내리면 닫기 (맨 위에서만)
  useEffect(() => {
    const sh = ref.current!;
    let y0: number | null = null;
    const start = (e: TouchEvent) => {
      y0 = sh.scrollTop <= 0 ? e.touches[0].clientY : null;
    };
    const end = (e: TouchEvent) => {
      if (y0 == null) return;
      const dy = e.changedTouches[0].clientY - y0;
      y0 = null;
      const ae = document.activeElement;
      if (dy > 90 && sh.scrollTop <= 0 && !(ae && /INPUT|SELECT/.test(ae.tagName))) useSkid.getState().closeSheet();
    };
    sh.addEventListener('touchstart', start, { passive: true });
    sh.addEventListener('touchend', end, { passive: true });
    return () => {
      sh.removeEventListener('touchstart', start);
      sh.removeEventListener('touchend', end);
    };
  }, []);

  /* 날짜 창 좌우 스와이프: 왼쪽으로 밀면 전날, 오른쪽으로 밀면 다음날 */
  useEffect(() => {
    const sh = ref.current!;
    let x0: number | null = null,
      y0 = 0,
      dx = 0,
      on = false;
    const skip = (t: EventTarget | null) =>
      t instanceof Element && t.closest('input,textarea,select,.chips,.allIn,[contenteditable]');
    const start = (e: TouchEvent) => {
      if (sh.dataset.v !== 'day' || e.touches.length > 1 || skip(e.target)) {
        x0 = null;
        return;
      }
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      dx = 0;
      on = false;
    };
    const move = (e: TouchEvent) => {
      if (x0 == null) return;
      const t = e.touches[0];
      dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (!on) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) on = true;
        else if (Math.abs(dy) > 12) {
          x0 = null;
          return;
        }
      }
      if (on) {
        sh.style.transition = 'none';
        sh.style.transform = `translate3d(${dx * 0.35}px,0,0)`;
        sh.style.opacity = String(1 - Math.min(0.35, Math.abs(dx) / 700));
      }
    };
    const end = () => {
      if (x0 == null) return;
      x0 = null;
      const go = on && Math.abs(dx) > 60;
      on = false;
      sh.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1),opacity .22s';
      sh.style.transform = '';
      sh.style.opacity = '';
      setTimeout(() => {
        sh.style.transition = '';
      }, 240);
      if (!go) return;
      const st = useSkid.getState();
      if (st.sheet?.kind !== 'day') return;
      const dir = dx < 0 ? -1 : 1,
        k = addDays(st.sheet.k, dir);
      st.goDay(k);
      requestAnimationFrame(() => {
        if (reduceMotion()) return;
        [...sh.children]
          .filter((c) => !c.classList.contains('grab'))
          .forEach((c, i) => {
            try {
              c.animate(
                [
                  { opacity: 0, transform: `translate3d(${dir * -28}px,0,0)` },
                  { opacity: 1, transform: 'none' },
                ],
                { duration: 260, delay: i * 18, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
              );
            } catch {}
          });
      });
      try {
        navigator.vibrate?.(8);
      } catch {}
    };
    sh.addEventListener('touchstart', start, { passive: true });
    sh.addEventListener('touchmove', move, { passive: true });
    sh.addEventListener('touchend', end, { passive: true });
    sh.addEventListener('touchcancel', end, { passive: true });
    return () => {
      sh.removeEventListener('touchstart', start);
      sh.removeEventListener('touchmove', move);
      sh.removeEventListener('touchend', end);
      sh.removeEventListener('touchcancel', end);
    };
  }, []);

  const tall = cur && (cur.kind === 'day' || cur.kind === 'ot');
  const cls = ['sheet', sheet && 'on', tall && 'tall'].filter(Boolean).join(' ');

  return (
    <>
      <div className={'dim' + (sheet ? ' on' : '')} id="dim" onClick={closeSheet} />
      <div
        className={cls}
        id="sheet"
        role="dialog"
        aria-modal="true"
        ref={ref}
        data-k={cur && 'k' in cur ? cur.k : ''}
        data-v={cur?.kind === 'day' ? 'day' : ''}
      >
        <div className="grab" />
        {cur && <SheetBody key={id} s={cur} />}
      </div>
    </>
  );
}

function SheetBody({ s }: { s: SheetState }) {
  switch (s.kind) {
    case 'day':
      return <DaySheet k={s.k} />;
    case 'range':
      return <RangeSheet k0={s.k} t0={s.t} tm0={s.tm} />;
    case 'ot':
      return <OtSheet k={s.k} />;
    case 'lock':
      return <LockSheet mode={s.mode} />;
    case 'settings':
      return <SettingsSheet />;
    case 'pay':
      return <PaySheet />;
    case 'leave':
      return <LeaveSheet back={s.back} />;
  }
}

/** 창 안에서 직접 스크롤: 입력 묶음(입력칸+추가 버튼)이 창 아래쪽에 보이게, 위 제목줄에 가리지 않게 */
function keepVisible(sh: HTMLElement, el: HTMLElement) {
  const box = (el.closest('.addEv,.pwf') as HTMLElement) || el,
    sr = sh.getBoundingClientRect(),
    br = box.getBoundingClientRect(),
    hd = sh.querySelector('.dsHead,h2'),
    top = sr.top + (hd ? hd.getBoundingClientRect().height + 22 : 24);
  let d = 0;
  if (br.bottom > sr.bottom - 10) d = br.bottom - (sr.bottom - 10);
  if (br.top - d < top) d = br.top - top;
  if (Math.abs(d) > 1) sh.scrollTop += d;
}
