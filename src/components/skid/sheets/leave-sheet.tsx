'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { W } from '@/lib/skid/constants';
import { fromKey, todayKey, won } from '@/lib/skid/date';
import { lvCfg, lvInfo, lvParse, lvSave } from '@/lib/skid/pay';
import { useSchedule, useSkid } from '@/lib/skid/store';
import { CommitInput } from './fields';

/** 내 연차: 받은 개수 − 근무표에 올린 연차·반차 − 회사 내역 = 남은 연차 · 미사용 수당 */
export function LeaveSheet({ back }: { back?: boolean }) {
  const sch = useSchedule();
  const me = useSkid((s) => s.me),
    bumpLocal = useSkid((s) => s.bumpLocal),
    closeSheet = useSkid((s) => s.closeSheet),
    openSheet = useSkid((s) => s.openSheet);
  const [y, setY] = useState(() => new Date().getFullYear());
  const C = lvCfg(me),
    L = lvInfo(sch, y),
    tk = todayKey();
  const extTxt = ((C.ext || {})[y] || []).map((k) => +k.slice(5, 7) + '/' + +k.slice(8)).join(', ');
  const [ext, setExt] = useState<{ y: number; v: string } | null>(null);
  const extVal = ext && ext.y === y ? ext.v : extTxt;

  const update = (fn: (o: ReturnType<typeof lvCfg>) => void) => {
    const o = lvCfg(me);
    fn(o);
    lvSave(me, o);
    bumpLocal();
  };
  const setT = (v: number | '') =>
    update((o) => {
      if (v === '' || isNaN(v)) delete o.tot[y];
      else o.tot[y] = Math.max(0, Math.round(v * 2) / 2);
    });
  const setR = (k: 'h' | 'rt', raw: string) =>
    update((o) => {
      const v = +raw.replace(/[^\d.]/g, '');
      if (v > 0) o[k] = v;
    });

  return (
    <>
      <div className="dsHead">
        <button className="dsX" type="button" aria-label="닫기" onClick={() => (back ? openSheet({ kind: 'settings' }) : closeSheet())}>
          ✕
        </button>
        <b>내 연차</b>
        <span />
      </div>
      <div className="payM">
        <button className="ib" type="button" aria-label="이전 해" onClick={() => setY(y - 1)}>
          ‹
        </button>
        <b>{y}년</b>
        <button className="ib" type="button" aria-label="다음 해" onClick={() => setY(y + 1)}>
          ›
        </button>
      </div>
      <div className="lvRow">
        <span>{y}년에 받은 연차</span>
        <span className="lvStep">
          <button type="button" aria-label="1개 줄이기" onClick={() => setT((+lvCfg(me).tot[y] || 0) - 1)}>
            −
          </button>
          <CommitInput
            inputMode="decimal"
            aria-label="받은 연차 개수"
            placeholder="0"
            value={L.tot == null ? '' : String(L.tot)}
            onCommit={(v) => setT(v.trim() === '' ? '' : +v.replace(/[^\d.]/g, ''))}
          />
          <button type="button" aria-label="1개 늘리기" onClick={() => setT((+lvCfg(me).tot[y] || 0) + 1)}>
            ＋
          </button>
        </span>
      </div>
      {L.tot == null ? (
        <div className="pvHint">회사에서 받은 올해 연차 개수를 넣어 주세요 (이 휴대폰에만 저장)</div>
      ) : (
        <>
          <div className="lvBig">
            <small>남은 연차</small>
            <b>{L.left}개</b>
            <span>
              받은 {L.tot}개 − 사용 {L.used}개{L.used > L.past ? ` (앞으로 쓸 ${L.used - L.past}개 포함)` : ''}
            </span>
            <div className="lvG">
              <span style={{ width: `${L.tot ? Math.min(100, ((L.left || 0) / L.tot) * 100) : 0}%` }} />
            </div>
          </div>
          <div className="lvPay">
            <small>안 쓰고 남기면 → {y + 1}년 1월 월급에 포함</small>
            <b>{L.hr ? won(L.amt) : '—'}</b>
            <small>
              {L.hr
                ? `남은 ${L.left}개 × ${L.h}시간 × ${L.rt} (OT) × 통상시급 ${won(L.hr)} · 1개당 ${won(L.h * L.hr * L.rt)}`
                : '예상 월급 화면에 기본급을 넣으면 금액이 계산돼요'}
            </small>
          </div>
        </>
      )}
      <h3>
        사용 내역 <small style={{ fontWeight: 700, color: 'var(--muted)' }}>근무표에 올린 것 + 회사 내역</small>
      </h3>
      {L.U.length ? (
        <ul className="lvList">
          {L.U.map((x) => (
            <li key={x.k + x.t} className={x.k > tk ? 'fut' : ''}>
              <span>
                {+x.k.slice(5, 7)}/{+x.k.slice(8)} ({W[fromKey(x.k).getDay()]}) {x.t}
                {x.ext && <em>회사 내역</em>}
                {x.k > tk && (
                  <>
                    {' '}
                    <i>예정</i>
                  </>
                )}
              </span>
              <b>−{x.n}</b>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">{y}년에 올린 연차가 없어요</div>
      )}
      <h3>
        회사 휴가 내역 <small style={{ fontWeight: 700, color: 'var(--muted)' }}>근무표에 안 올린 지난 연차</small>
      </h3>
      <div className="lvExt">
        <textarea
          placeholder={'예) 1/13, 1/31, 2/10~2/12\n회사 휴가 목록(연차 줄)을 그대로 붙여 넣어도 돼요'}
          value={extVal}
          onChange={(e) => setExt({ y, v: e.target.value })}
        />
        <div className="row">
          <button
            type="button"
            onClick={() => {
              const D = lvParse(extVal, y);
              update((o) => {
                o.ext = o.ext || {};
                if (D.length) o.ext[y] = D;
                else delete o.ext[y];
              });
              setExt(null);
              toast(D.length ? `${y}년 회사 연차 ${D.length}개 저장` : '비웠어요');
            }}
          >
            {y}년 내역 저장
          </button>
          <button
            type="button"
            className="g"
            onClick={() => {
              update((o) => {
                if (o.ext) delete o.ext[y];
              });
              setExt(null);
              toast('비웠어요');
            }}
          >
            비우기
          </button>
        </div>
        <p className="hint2">
          이 휴대폰에만 저장돼요 (근무표·다른 사람에겐 안 보여요). 저장한 날이 내 근무일이면 달력과 예상 월급에서도 연차로 계산해요. 공가·특가·기타 휴가
          줄은 자동으로 빼요.
        </p>
      </div>
      <details className="payR">
        <summary>미사용 수당 계산 규칙</summary>
        <div className="payG">
          <label>
            1개당 시간
            <CommitInput inputMode="decimal" value={String(C.h)} onCommit={(v) => setR('h', v)} />
          </label>
          <label>
            배율 (OT 150% = 1.5)
            <CommitInput inputMode="decimal" value={String(C.rt)} onCommit={(v) => setR('rt', v)} />
          </label>
        </div>
      </details>
      <p className="hint2">
        연차는 날짜를 눌러 &apos;내 근무 변경&apos;에서 사유를 연차(1개) 또는 반차(0.5개)로 올리면 자동으로 빠져요. 실제 남은 개수는 회사 기준과 다를 수
        있어요.
      </p>
    </>
  );
}
