'use client';

import { useEffect, useRef, useState } from 'react';
import { mdShort, tLbl, won } from '@/lib/skid/date';
import { hTxt, PAYDEF, payCalc, payCfg, payHr, paySave, type Hours3, type PayCfg } from '@/lib/skid/pay';
import { useSchedule, useSkid } from '@/lib/skid/store';
import { CommitInput, num } from './fields';

const fmt = (n: number) => (n ? Number(n).toLocaleString('ko-KR') : '');

/** 숫자가 바뀌면 이전 값에서 새 값까지 빠르게 세어 올라감 */
function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLElement>(null),
    last = useRef<number | null>(null);
  useEffect(() => {
    const el = ref.current,
      from = last.current;
    last.current = to;
    if (!el || from == null || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now(),
      D = 420;
    let raf = 0;
    const step = (t: number) => {
      const x = Math.min(1, (t - t0) / D),
        e = 1 - Math.pow(1 - x, 3);
      el.textContent = won(from + (to - from) * e);
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = won(to);
    };
  }, [to]);
  return <b ref={ref}>{won(to)}</b>;
}

/** 예상 월급 (세전 · 추정) */
export function PaySheet() {
  const sch = useSchedule();
  const me = useSkid((s) => s.me),
    bumpLocal = useSkid((s) => s.bumpLocal),
    closeSheet = useSkid((s) => s.closeSheet);
  const [ym, setYm] = useState(() => {
    const s = useSkid.getState();
    return { y: s.Y, mo: s.M };
  });
  const { y, mo } = ym;
  const P = payCfg(me),
    R = payCalc(sch, y, mo, P);
  const save = (o: Partial<PayCfg>) => {
    paySave(me, o);
    bumpLocal();
  };
  const move = (d: number) =>
    setYm(({ y, mo }) => {
      mo += d;
      if (mo < 0) return { y: y - 1, mo: 11 };
      if (mo > 11) return { y: y + 1, mo: 0 };
      return { y, mo };
    });

  const field = (id: string, f: keyof PayCfg, label: string, mode: 'decimal' | 'numeric' = 'decimal', fallback?: number) => (
    <label key={id}>
      {label}
      <CommitInput
        inputMode={mode}
        value={String(P[f] == null && fallback != null ? fallback : (P[f] as number))}
        onCommit={(v) => save({ [f]: num(v) })}
      />
    </label>
  );
  const bonusLine = R.B.find((x) => x.bonus);

  return (
    <>
      <div className="dsHead">
        <button className="dsX" type="button" aria-label="닫기" onClick={closeSheet}>
          ✕
        </button>
        <b>예상 월급</b>
        <span />
      </div>
      <div className="payM">
        <button className="ib" type="button" aria-label="이전 월급" onClick={() => move(-1)}>
          ‹
        </button>
        <b>
          {mo === 11 ? y + 1 : y}년 {mo === 11 ? 1 : mo + 2}월 월급
          <small>
            {mo + 1}월 근무분 ({mo + 1}/1 ~ {mo + 1}/{new Date(y, mo + 1, 0).getDate()})
          </small>
        </b>
        <button className="ib" type="button" aria-label="다음 월급" onClick={() => move(1)}>
          ›
        </button>
      </div>
      <div className="payMode" role="radiogroup">
        <button
          type="button"
          role="radio"
          aria-checked={P.pm !== 'mon'}
          onClick={() => save({ pm: 'ann', sal: P.ann ? Math.round(P.ann / 12) : P.sal, ann: P.ann || (P.sal ? P.sal * 12 : 0) })}
        >
          연봉으로
        </button>
        <button type="button" role="radio" aria-checked={P.pm === 'mon'} onClick={() => save({ pm: 'mon' })}>
          월 기본급으로
        </button>
      </div>
      <label className="payIn">
        <span>{P.pm === 'mon' ? '내 기본급 (월)' : '내 연봉'}</span>
        <CommitInput
          inputMode="numeric"
          placeholder={P.pm === 'mon' ? '예: 3,000,000' : '예: 45,000,000'}
          value={P.pm === 'mon' ? fmt(P.sal) : fmt(P.ann)}
          onCommit={(raw) => {
            const v = num(raw);
            if (P.pm === 'mon') save({ sal: v });
            else save({ ann: v, sal: Math.round(v / 12) });
          }}
        />
        <em>원</em>
      </label>
      {P.pm !== 'mon' && !!P.ann && (
        <div className="pvHint payAnnH">
          연봉 ÷ 12 = 월 기본급 <b>{won(P.sal)}</b>
        </div>
      )}
      {!!P.sal && (
        <label className="payIn payHr">
          <span>
            통상시급<small>비워 두면 자동 계산 · 명세서 값과 다르면 직접 입력</small>
          </span>
          <CommitInput
            inputMode="numeric"
            placeholder={`자동 ${payHr({ ...P, hrO: 0 }).toLocaleString('ko-KR')}`}
            value={+P.hrO > 0 ? fmt(P.hrO) : ''}
            onCommit={(v) => save({ hrO: v.trim() === '' ? 0 : num(v) })}
          />
          <em>원</em>
        </label>
      )}
      {P.sal ? (
        <>
          <div className="payTot">
            <small>세전 예상</small>
            <CountUp to={R.total} />
            <span>
              통상시급 {won(R.hr)} {+P.hrO > 0 ? '(직접 입력)' : '(자동 계산)'}
            </span>
          </div>
          <ul className="payL">
            <Li t="기본급" s={P.pm !== 'mon' && P.ann ? '연봉 ÷ 12' : '월'} v={P.sal} />
            <Li t={`보전수당 ${P.bo}시간`} s={R.shift ? '교대근무' : '교대근무 아님 · 제외'} v={R.bo} />
            <Li t="야간 근무 OT" s={`${R.nights}회 × ${P.ntH}시간 × ${P.nt}`} v={R.ntT} />
            <Li t="식대" s={R.meal ? '교대 · 야간 근무 있음' : R.shift ? '야간 근무 없는 달 · 제외' : '교대근무 아님 · 제외'} v={R.meal} />
            <Li t="대근 OT" s={`주간 ${R.d}회 · 야간 ${R.nn}회`} v={R.subT} />
            {R.L.map((x) => (
              <Li
                key={'s' + x.k}
                cls="sub"
                t={`${mdShort(x.k)} ${x.N ? '야간' : '주간'} 대근${x.by ? ` · ${x.by}님 대신` : ''}`}
                s={hTxt(x.h)}
                v={x.amt}
                tight
              />
            ))}
            {!!R.fixT && <Li t="고정 수당" s="매달" v={R.fixT} />}
            {R.MD.length > 0 && (
              <Li
                cls="bn"
                t="명절 근무 수당"
                s={`${R.MD.map(mdShort).join(' · ')} · ${R.MD.length}일 × ${won(P.mh == null ? 50000 : +P.mh || 0)}`}
                v={R.mhT}
              />
            )}
            <Li
              t="공휴일 근무 OT"
              s={
                R.H.length
                  ? `주간 ${R.H.filter((x) => !x.N).length}회 · 야간 ${R.H.filter((x) => x.N).length}회 · 12시간씩 (150% 8h · 200% 4h)`
                  : '이 달 공휴일 근무 없음'
              }
              v={R.holT}
            />
            {R.H.map((x) => (
              <Li key={'h' + x.k} cls="sub" t={`${mdShort(x.k)} ${x.nm || '공휴일'} · ${x.N ? '야간' : '주간'} 근무`} s={hTxt(x.h)} v={x.amt} tight />
            ))}
            <Li t="OT 일정" s={`달력에 넣은 OT ${R.X.length}건`} v={R.xT} />
            {R.X.map((x) => (
              <li key={'x' + x.id} className="sub">
                <span>
                  {mdShort(x.d)} {x.s ? `${tLbl(x.s)}~${tLbl(x.e!)}` : 'OT'}
                  {x.m && (
                    <>
                      {' · '}
                      <i className="pxm">{x.m}</i>
                    </>
                  )}
                  <small>{hTxt(x.hh)}</small>
                </span>
                <b>{won(x.amt)}</b>
              </li>
            ))}
            {R.B.filter((x) => !x.bonus).map((x) => (
              <Li key={'b' + x.t} cls="bn" t={x.t} s={x.note} v={x.amt} />
            ))}
            {R.pm === 4 && (
              <li className="bn bp">
                <span>
                  성과급 <small>{R.bpct ? bonusLine?.note : `${R.py}년 성과급 %를 넣으면 계산돼요`}</small>
                </span>
                <label className="bpIn">
                  <CommitInput
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={`${R.py}년 성과급 퍼센트`}
                    value={R.bpct != null ? String(R.bpct) : ''}
                    onCommit={(raw) => {
                      const bp = { ...(payCfg(me).bp || {}) },
                        v = raw.trim(),
                        yy = mo === 11 ? y + 1 : y;
                      if (v === '') delete bp[yy];
                      else bp[yy] = num(v);
                      save({ bp });
                    }}
                  />
                  <em>%</em>
                </label>
                <b>{won(R.bpct && bonusLine ? bonusLine.amt : 0)}</b>
              </li>
            )}
          </ul>
        </>
      ) : (
        <div className="pvHint">기본급을 넣으면 이 달 근무표(대근 포함)로 바로 계산해요</div>
      )}
      <div className="pvHint pxHint">
        📅 OT는 달력에서 날짜를 눌러 <b>OT 일정</b>에 시간을 넣으면 여기에 자동으로 더해져요
      </div>
      <details className="payR">
        <summary>계산 규칙 보기·바꾸기</summary>
        <div className="payG">
          {field('pHb', 'hb', '시급 기준시간')}
          {field('pTg', 'tg', '통상임금 기본급 가산 (%)', 'decimal', 6)}
          <label>
            교대근무 (보전수당)
            <select value={P.shift} onChange={(e) => save({ shift: e.target.value as PayCfg['shift'] })}>
              <option value="auto">자동 (근무표로)</option>
              <option value="on">항상 받음</option>
              <option value="off">안 받음</option>
            </select>
          </label>
          {field('pBo', 'bo', '보전수당 시간')}
          {field('pBr', 'boR', '보전수당 배율')}
          {field('pNh', 'ntH', '야간 1회 OT 시간')}
          {field('pNt', 'nt', '야간 OT 배율')}
          {field('pMe', 'meal', '식대 (교대·야간 있는 달)', 'numeric')}
          {field('pSu', 'summer', '여름휴가수당 (7월)', 'numeric')}
          {field('pHo', 'holi', '설날·추석 상여 (각)', 'numeric')}
          {field('pMh', 'mh', '명절 근무 수당 (하루)', 'numeric', 50000)}
          {field('pFx', 'fix', '고정 수당 (매달)', 'numeric', 0)}
          {field('pLb', 'lab', '노동절 상품권 (5월)', 'numeric')}
          {field('pFd', 'fnd', '창립기념일 상품권 (10월)', 'numeric')}
          <label>
            내 생일 달
            <select value={String(+P.bM || 0)} onChange={(e) => save({ bM: +e.target.value })}>
              <option value="0">선택 안 함</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                <option key={m} value={m}>
                  {m}월
                </option>
              ))}
            </select>
          </label>
          {field('pBd', 'bd', '생일 상품권', 'numeric')}
          <label>
            성과급 기준 (4월)
            <select value={P.bpBase === 'mon' ? 'mon' : 'ann'} onChange={(e) => save({ bpBase: e.target.value as PayCfg['bpBase'] })}>
              <option value="ann">연봉 × %</option>
              <option value="mon">월 기본급 × %</option>
            </select>
          </label>
        </div>
        <div className="payG3">
          {(['sD', 'sN'] as const).map((s) => (
            <SubRates key={s} s={s} P={P} onSave={save} />
          ))}
        </div>
        <p className="hint2">
          통상시급 자동 = (기본급 × (1 + {P.tg == null ? 6 : P.tg}%) + (여름휴가수당 + 설·추석 상여) ÷ 12) ÷ {P.hb} (원 단위 올림) · 설날·추석(연휴 포함)에
          근무하면 하루 명절 근무 수당 · 5월 노동절 · 10월 창립기념일 · 생일 달 상품권 · 7월 월급에 여름휴가수당 · 설날·추석이 있는 달 월급에 명절 상여 ·
          4월 월급에 성과급(그해 % × {P.bpBase === 'mon' ? '월 기본급' : '연봉'}) · 교대근무자는 보전수당 {P.bo}시간 × {P.boR} · 내 야간 근무 1회마다{' '}
          {P.ntH}시간 × {P.nt} · 대근은 위 표대로 · 공휴일 정규 근무는 12시간 OT · OT 일정은 8시간까지 150%, 넘으면 200%, 22~06시는 +50% (처음부터 200%)
        </p>
        <button
          className="ghostBtn"
          type="button"
          onClick={() => save({ ...PAYDEF, sD: PAYDEF.sD.slice() as Hours3, sN: PAYDEF.sN.slice() as Hours3 })}
        >
          처음 규칙으로
        </button>
      </details>
      <p className="hint2">세금·보험료를 빼기 전 금액이고, 실제 급여명세서와 다를 수 있어요. 기본급과 추가 OT는 이 휴대폰에만 저장돼요.</p>
    </>
  );
}

function Li({ t, s, v, cls, tight }: { t: string; s: string; v: number; cls?: string; tight?: boolean }) {
  return (
    <li className={cls}>
      <span>
        {t}
        {tight ? '' : ' '}
        <small>{s}</small>
      </span>
      <b>{won(v)}</b>
    </li>
  );
}

function SubRates({ s, P, onSave }: { s: 'sD' | 'sN'; P: PayCfg; onSave: (o: Partial<PayCfg>) => void }) {
  return (
    <>
      <b>{s === 'sD' ? '주간 대근' : '야간 대근'}</b>
      {P[s].map((v, i) => (
        <label key={i}>
          {['150%', '200%', '250%'][i]}
          <CommitInput
            inputMode="decimal"
            value={String(v)}
            onCommit={(raw) => {
              const a = P[s].slice() as Hours3;
              a[i] = num(raw);
              onSave({ [s]: a });
            }}
          />
        </label>
      ))}
    </>
  );
}
