'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { fromKey, tLbl, won } from '@/lib/skid/date';
import { hEq, hSum, hTxt, otH, otSplit, payCfg, payX, payXSave } from '@/lib/skid/pay';
import { useSchedule, useSkid } from '@/lib/skid/store';
import { TimeOptions } from './day-sheet';
import { TwoTap } from '../two-tap';

/** OT 일정 (날짜 창에서 따로 여는 창) · 이 휴대폰에만 저장 */
export function OtSheet({ k }: { k: string }) {
  const sch = useSchedule();
  const me = useSkid((s) => s.me),
    bumpLocal = useSkid((s) => s.bumpLocal),
    openSheet = useSkid((s) => s.openSheet),
    openDay = useSkid((s) => s.openDay);
  useSkid((s) => s.localRev); // OT 를 넣고 빼면 다시 그림

  const o = sch.st(k),
    d = fromKey(k);
  const df =
    o.st === 'day' || o.st === 'subD' ? ['19:00', '21:00'] : o.st === 'night' || o.st === 'subN' ? ['07:00', '09:00'] : ['07:00', '19:00'];
  const [s, setS] = useState(df[0]);
  const [e, setE] = useState(df[1]);
  const [why, setWhy] = useState('');
  if (!sch.mine) return null;

  const P = payCfg(me),
    hr = (+P.sal || 0) / (+P.hb || 209),
    ot = payX(me).filter((x) => x.d === k),
    hh = otSplit(s, e),
    tot = hSum(hh);

  const add = () => {
    if (s === e) {
      toast('시작과 끝 시간이 같아요');
      return;
    }
    payXSave(
      me,
      payX(me).concat([{ id: 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), d: k, s, e, m: why.trim().slice(0, 30) }]),
    );
    toast('OT를 넣었어요 · 예상 월급에 반영돼요');
    bumpLocal();
    openDay(k, { animate: true });
  };

  return (
    <>
      <div className="dsHead">
        <button className="dsX back" type="button" id="xBtn" aria-label="뒤로" onClick={() => openDay(k, { animate: true })}>
          ‹
        </button>
        <b>
          {d.getMonth() + 1}월 {d.getDate()}일 OT
        </b>
        <span />
      </div>
      <div className="otSec">
        <div className="otWhy">
          {o.st === 'off' || o.st === 'lv' ? '휴무 출근 (MDD·SKID 지원 등)' : '근무 끝나고 추가 근무'} · 내 근무 <b>{o.lab}</b>
        </div>
        {ot.length > 0 && (
          <ul className="otL">
            {ot.map((x) => {
              const h = otH(x),
                t = hSum(h);
              return (
                <li key={x.id}>
                  <div className="otI">
                    <b className="otTm">
                      {x.s ? `${tLbl(x.s)} ~ ${tLbl(x.e!)}` : 'OT'} <em>{t}시간</em>
                    </b>
                    <span className="otD">
                      {x.m && <i className="otM">{x.m}</i>}
                      {hTxt(h)}
                      {hr ? (
                        <>
                          {' · '}
                          <b>{won(hEq(h) * hr)}</b>
                        </>
                      ) : null}
                    </span>
                  </div>
                  <TwoTap
                    className="del txt"
                    aria-label="OT 취소"
                    label="취소"
                    confirm="한 번 더 누르면 취소"
                    onConfirm={() => {
                      payXSave(
                        me,
                        payX(me).filter((y) => y.id !== x.id),
                      );
                      toast('OT를 취소했어요');
                      bumpLocal();
                      openSheet({ kind: 'ot', k });
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <div className="otAdd">
          <label className="otLb">
            시작
            <select value={s} onChange={(ev) => setS(ev.target.value)}>
              <TimeOptions allDay={false} />
            </select>
          </label>
          <span className="otTil">~</span>
          <label className="otLb">
            끝
            <select value={e} onChange={(ev) => setE(ev.target.value)}>
              <TimeOptions allDay={false} />
            </select>
          </label>
          <label className="otLb otRs">
            사유
            <input list="xML" maxLength={30} placeholder="예: MDD" autoComplete="off" value={why} onChange={(ev) => setWhy(ev.target.value)} />
          </label>
          <datalist id="xML">
            <option value="MDD" />
            <option value="SKID 지원" />
            <option value="교육" />
            <option value="설비 점검" />
          </datalist>
          <button className="addBtn" type="button" onClick={add}>
            OT 추가
          </button>
        </div>
        <div className="otPv">
          {tot ? (
            <>
              <span>
                <b>{tot}시간</b> · {hTxt(hh)}
              </span>
              {hr ? (
                <span className="otWon">
                  약 <b>{won(hEq(hh) * hr)}</b>
                </span>
              ) : (
                <small>⚙ 설정 › 예상 월급에서 기본급을 넣으면 금액도 보여요</small>
              )}
            </>
          ) : (
            '시작과 끝 시간을 골라 주세요'
          )}
        </div>
      </div>
      <p className="hint2">8시간까지 150%, 넘으면 200% · 22~06시는 처음부터 200%(8시간 넘으면 250%) · 이 휴대폰에만 저장돼요</p>
    </>
  );
}
