'use client';

import { useState } from 'react';
import { GRP, HOFF, W } from '@/lib/skid/constants';
import { fromKey, md_, SLOTS, tLbl, uid } from '@/lib/skid/date';
import { claimRec, delPrivRecs, delSubRec, subRec, unclaimRec } from '@/lib/skid/records';
import { HOL } from '@/lib/skid/holidays';
import { hSum, otH, payX } from '@/lib/skid/pay';
import { bigText, extrasOn, lvc, typesOn } from '@/lib/skid/schedule';
import { seal } from '@/lib/skid/crypto';
import { LS } from '@/lib/skid/storage';
import { eventsOf, useSchedule, useSkid } from '@/lib/skid/store';
import type { GroupKey, Rec, ShiftCode, Team } from '@/lib/skid/types';
import { toast } from 'sonner';
import { TwoTap } from '../two-tap';

/** 시간 고르기: 하루 종일 + 30분 단위 */
export function TimeOptions({ allDay = true }: { allDay?: boolean }) {
  return (
    <>
      {allDay && <option value="">하루 종일</option>}
      {SLOTS.map((v) => (
        <option key={v} value={v}>
          {tLbl(v)}
        </option>
      ))}
    </>
  );
}

/** 날짜 창: 내 근무 · 근무 변경 · 대근 구해요 · 내 일정 · OT · 그날 전체 근무표 */
export function DaySheet({ k }: { k: string }) {
  const sch = useSchedule();
  const st = useSkid();
  const { me, pv, recs } = st;
  // 근무 변경 입력 (사유 · 대근자)
  const [chg, setChg] = useState<{ type: string | null; sub: string; open: boolean }>({ type: null, sub: '', open: false });
  const [eT, setET] = useState('');
  const [eTm, setETm] = useState('');
  const [adding, setAdding] = useState(false);
  const [allOpen, setAllOpen] = useState(() => LS('allOpen') === '1');

  const ds = sch.dayShift(k),
    subs = sch.subsOf(k),
    d = fromKey(k),
    hol = HOL[k],
    m = sch.mine,
    md = sch.myDay(k),
    o = sch.st(k),
    evs = eventsOf(pv, k),
    xs = extrasOn(k, ds);

  const nm = (n: string, g: GroupKey) => {
    const x = subs.find((s) => s.grp === g && s.who === n);
    const meC = n === me || (x && x.sub === me) ? ' me' : '';
    if (!x) return <span className={'nm' + meC}>{n}</span>;
    return (
      <>
        <span className={'nm' + meC}>{x.sub ? x.sub : <s>{n}</s>}</span>
        <span className="chg">
          {n} {x.type} → {x.sub ? <em>{x.sub} 대근</em> : '미정'}
        </span>
      </>
    );
  };
  const row = (lab: string, t: Team | null, sh: ShiftCode) => (
    <tr>
      <th>
        {lab}
        {t && (
          <>
            {' '}
            <span className={'c t' + t.k}>{t.k}</span>
          </>
        )}
      </th>
      {GRP.map((G) => (
        <td key={G.g}>
          {t ? nm(t[G.g] || '-', G.g) : '-'}
          {xs
            .filter((x) => x.s === sh && x.g === G.g)
            .map((x) => (
              <div key={x.n} className="plus">
                + {nm(x.n, G.g)}
              </div>
            ))}
        </td>
      ))}
    </tr>
  );

  const myOut = m && subs.find((z) => z.grp === m.g && z.who === me),
    s0 = sch.myShift(k, ds);
  const canChg = !!(s0 && !myOut),
    opn = canChg && (chg.open || !!chg.type);
  const reqs = sch.openReqs(k);
  const ot = m ? payX(me).filter((x) => x.d === k) : [],
    otTot = ot.reduce((t, x) => t + hSum(otH(x)), 0);

  // ── 동작 ──
  const claim = (x: Rec) => {
    const cur = sch.find(x.id);
    if (!cur || cur.sub) return;
    st.save(claimRec(cur, me), `대근 신청했어요 · ${cur.who}님에게 알림이 가요`).then((ok) => {
      if (ok) st.pushNote(`대근 신청 완료 · ${md_(k)} ${cur.who}님 ${cur.type} 대신 근무해요 (${cur.who}님에게 알렸어요)`, 'ok', k);
    });
  };
  const unclaim = (id: string) => {
    const x = sch.find(id);
    if (!x || x.sub !== me) return;
    st.save(unclaimRec(x, me), '대근을 취소했어요').then((ok) => {
      if (ok) st.pushNote(`대근 취소 완료 · ${md_(k)} ${x.who}님에게 알렸어요`, 'warn', k);
    });
  };
  const addChange = () => {
    const { type, sub } = chg;
    if (!type || !m) return;
    if (sub && !sch.offPeople(k, m.g).includes(sub)) {
      toast('대근은 그날 휴무자만 가능해요');
      return;
    }
    setChg({ type: null, sub: '', open: false });
    st.save(subRec(k, me, m.g, type, sub), '근무 변경을 등록했어요 · 대시보드에도 반영돼요');
  };
  const cancelChange = (id: string) => {
    const x = sch.find(id);
    if (!x || x.who !== me) return;
    st.save(delSubRec(x, me), '근무 변경을 취소했어요');
  };
  const addEvent = async () => {
    const t = eT.trim();
    if (!t) {
      document.getElementById('eT')?.focus();
      return;
    }
    setAdding(true);
    if (!(await st.ensureKey())) {
      setAdding(false);
      st.openSheet({ kind: 'lock' });
      return;
    }
    const s = await seal({ d: k, t, tm: eTm }, useSkid.getState().key!);
    setET('');
    setETm('');
    await st.save({ id: 'p' + uid(), kind: 'priv', owner: me, ...s, u: Date.now() }, '일정을 저장했어요');
    setAdding(false);
  };
  const delEvent = (id: string) => {
    const r = sch.find(id);
    if (r) st.saveMany(delPrivRecs([r], me), '일정을 지웠어요');
  };
  const delGroup = (g: string) => {
    const rs = Object.entries(pv)
      .filter(([, e]) => e.v.g === g)
      .map(([id]) => recs.find((x) => x.id === id))
      .filter((r): r is Rec => !!r);
    if (rs.length) st.saveMany(delPrivRecs(rs, me), `${rs.length}일 일정을 모두 지웠어요`);
  };

  let mySection: React.ReactNode = null;
  if (m) {
    const used = new Set(subs.filter((x) => x.grp === m.g && x.sub).map((x) => x.sub)),
      cand = chg.type ? sch.offPeople(k, m.g).filter((n) => n !== me && !used.has(n)) : [];
    const mi = md && md.lab === '대근' ? subs.find((z) => z.grp === m.g && z.sub === me) : undefined;
    mySection = (
      <>
        <div className="dsRow myRow">
          <span className="rl">내 근무</span>
          <span className="rv">
            <span className={`big b-${o.st}${lvc(o)}`}>{bigText(o)}</span>
            {md?.by && <small>{md.by}님 대신</small>}
          </span>
          {canChg && (
            <button
              className={'chgTg' + (opn ? ' on' : '')}
              type="button"
              id="chgTg"
              aria-expanded={!!opn}
              onClick={() => setChg((c) => (c.open || c.type ? { type: null, sub: '', open: false } : { ...c, open: true }))}
            >
              근무 변경
            </button>
          )}
        </div>
        {myOut ? (
          <div className="chgNow">
            <span>
              <b>{myOut.type}</b> ·{' '}
              {myOut.sub
                ? myOut.sub + ' 대근' + (myOut.claim && myOut.claim.by === myOut.sub ? ' (신청)' : '')
                : '대근 구해요 · 신청이 오면 알려 드려요'}
            </span>
            <TwoTap className="chip danger" label="변경 취소" confirm="한 번 더 누르면 취소" onConfirm={() => cancelChange(myOut.id)} />
          </div>
        ) : opn ? (
          <div className="chgBox">
            <div className="chips">
              {typesOn(k).map((t) => (
                <button
                  key={t}
                  className={'chip' + (chg.type === t ? ' on' : '')}
                  type="button"
                  onClick={() => setChg((c) => ({ ...c, type: c.type === t ? null : t }))}
                >
                  {t}
                </button>
              ))}
            </div>
            {chg.type === HOFF && (
              <div className="pvHint">연차에서 빠지지 않아요 · 이날 내 공휴일 근무수당은 없어요 · 대근자를 고르면 그 사람은 대근으로 계산돼요</div>
            )}
            {chg.type && (
              <>
                <span className="rl sub">
                  대근자 <small>그날 휴무자</small>
                </span>
                <div className="chips">
                  {cand.map((n) => (
                    <button key={n} className={'chip' + (chg.sub === n ? ' on' : '')} type="button" onClick={() => setChg((c) => ({ ...c, sub: n }))}>
                      {n}
                    </button>
                  ))}
                  <button className={'chip' + (chg.sub === '' ? ' on' : '')} type="button" onClick={() => setChg((c) => ({ ...c, sub: '' }))}>
                    미정
                  </button>
                </div>
                <div className="pvHint">미정으로 올리면 그날 휴무자가 대근을 신청할 수 있어요</div>
                <button className="add" id="fAdd" type="button" onClick={addChange}>
                  {chg.type}
                  {chg.sub ? ' · ' + chg.sub + ' 대근' : ' · 미정'} 등록
                </button>
              </>
            )}
          </div>
        ) : md && md.lab === '대근' ? (
          <div className="chgNow">
            <span>
              <b>
                {md.by}님 {mi ? mi.type : ''}
              </b>{' '}
              대신 대근
            </span>
            {mi && <TwoTap className="chip danger" label="대근 취소" confirm="한 번 더 누르면 취소" onConfirm={() => unclaim(mi.id)} />}
          </div>
        ) : null}
      </>
    );
  }

  return (
    <>
      <div className="dsHead">
        <button className="dsX" type="button" id="xBtn" aria-label="닫기" onClick={st.closeSheet}>
          ✕
        </button>
        <b>
          {d.getMonth() + 1}월 {d.getDate()}일 ({W[d.getDay()]})
        </b>
        {hol ? <span className="hb">{hol}</span> : <span />}
      </div>
      {/* 1) 내 근무 + 근무 변경 */}
      {mySection}
      {/* 1-2) 대근 구해요: 미정인 같은 팀 연차 → 그날 휴무인 내가 신청 */}
      {reqs.length > 0 && (
        <div className="dsSec">
          <span className="rl">
            대근 구해요 <small>신청하면 연차 쓴 분에게 알림이 가요</small>
          </span>
          <ul className="evl">
            {reqs.map((x) => (
              <li key={x.id} className="reqLi">
                <span className="et">
                  {x.who} {x.type}
                </span>
                <TwoTap className="chip claim" label="대근 신청" confirm="한 번 더 누르면 신청" onConfirm={() => claim(x)} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* 2) 내 일정 (암호화) */}
      <div className="dsSec">
        <span className="rl">내 일정</span>
        {st.locked() ? (
          <div className="lockBox">
            <span>🔒 내 일정이 잠겨 있어요</span>
            <button className="add" type="button" id="goLock" onClick={() => st.openSheet({ kind: 'lock' })}>
              잠금 풀기
            </button>
          </div>
        ) : (
          <>
            {evs.length > 0 && (
              <ul className="evl">
                {evs.map((e) => (
                  <li key={e.id}>
                    <span className="tm">{e.tm ? (/^\d{2}:\d{2}$/.test(e.tm) ? tLbl(e.tm) : e.tm) : '하루 종일'}</span>
                    <span className="et">
                      {e.t}
                      {e.g && (e.gn || 0) > 1 && (
                        <>
                          {' '}
                          <small className="gTag">
                            {e.gi}/{e.gn}일
                          </small>
                        </>
                      )}
                    </span>
                    {e.g && (e.gn || 0) > 1 && (
                      <TwoTap className="del txt" aria-label="기간 전체 취소" label="전체 취소" confirm="전체 삭제" onConfirm={() => delGroup(e.g!)} />
                    )}
                    <TwoTap className="del txt" aria-label="일정 취소" label="취소" confirm="삭제" onConfirm={() => delEvent(e.id)} />
                  </li>
                ))}
              </ul>
            )}
            <div className="addEv">
              <input
                id="eT"
                maxLength={100}
                placeholder="메모·일정 입력 (예: 병원, 여행)"
                autoComplete="off"
                enterKeyHint="done"
                value={eT}
                onChange={(e) => setET(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void addEvent();
                  }
                }}
              />
              <select id="eTm" aria-label="시간 (30분 단위)" value={eTm} onChange={(e) => setETm(e.target.value)}>
                <TimeOptions />
              </select>
              <button className="addBtn" id="eAdd" type="button" disabled={adding} onClick={() => void addEvent()}>
                추가
              </button>
            </div>
            <button className="rgGo" id="rgGo" type="button" onClick={() => st.openSheet({ kind: 'range', k, t: eT, tm: eTm })}>
              📅 여러 날 한번에 넣기
            </button>
            <div className="pvHint">🔒 나만 보는 일정이에요</div>
          </>
        )}
      </div>
      {/* 2-2) OT (버튼 → 따로 창) */}
      {m && (
        <button className="otGo" type="button" id="otGo" onClick={() => st.openSheet({ kind: 'ot', k }, { animate: true })}>
          <span className="otIc">OT</span>
          <span className="otGt">
            {ot.length ? (
              <>
                <b>OT {otTot}시간</b>
                <small>{ot.map((x) => (x.s ? `${tLbl(x.s)}~${tLbl(x.e!)}` : 'OT')).join(' · ')}</small>
              </>
            ) : (
              <>
                <b>OT 일정 넣기</b>
                <small>{o.st === 'off' || o.st === 'lv' ? '휴무 출근 (MDD·SKID 지원 등)' : '근무 끝나고 추가 근무'}</small>
              </>
            )}
          </span>
          <i>›</i>
        </button>
      )}
      {/* 3) 그날 전체 근무표 (접기) */}
      <details
        className="allF"
        data-f="all"
        open={allOpen}
        onToggle={(e) => {
          const op = (e.currentTarget as HTMLDetailsElement).open;
          setAllOpen(op);
          LS('allOpen', op ? '1' : null);
        }}
      >
        <summary>그날 전체 근무표</summary>
        <div className="allIn">
          <table className="tbl">
            <thead>
              <tr>
                <th />
                {GRP.map((G) => (
                  <th key={G.g}>{G.n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row('주간', ds.D, 'D')}
              {row('야간', ds.N, 'N')}
            </tbody>
          </table>
          <div className="off">휴무 · {ds.off.map((t) => `${t.k}조 (${t.g12 || ''}·${t.g3 || ''})`).join(', ') || '-'}</div>
          {subs.length > 0 && (
            <ul className="subl">
              {subs.map((x) => (
                <li key={x.id}>
                  <span className={'g ' + x.grp}>{GRP.find((G) => G.g === x.grp)?.n || ''}</span>
                  <span>
                    {x.who} {x.type} → {x.sub ? x.sub + ' 대근' : <span className="mj">미정</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </>
  );
}
