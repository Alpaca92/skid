'use client';

import { addDays, md_, todayKey } from '@/lib/skid/date';
import { LS, LSjson } from '@/lib/skid/storage';
import { useSchedule, useSkid } from '@/lib/skid/store';
import { useState } from 'react';

/** 안내 띠: 내 연차에 온 대근 신청 · 내일 대근 · 일정 잠김 */
export function Banner() {
  const sch = useSchedule();
  const key = useSkid((s) => s.key);
  const vault = useSkid((s) => s.vault());
  const goDay = useSkid((s) => s.goDay);
  const openSheet = useSkid((s) => s.openSheet);
  const [, rerender] = useState(0);

  const m = sch.mine,
    me = sch.me,
    tk = todayKey(),
    tmk = addDays(tk, 1),
    tsub = m && sch.subsOf(tmk).find((z) => z.grp === m.g && z.sub === me);
  // 내 연차에 대근 신청이 왔을 때 (한 번 보면 사라짐)
  const seen = LSjson<Record<string, 1>>('seenClaim', {});
  const claims = m
    ? sch.live.filter(
        (x) =>
          x.kind === 'sub' &&
          x.who === me &&
          x.sub &&
          x.claim &&
          x.claim.by === x.sub &&
          !seen[x.id + ':' + x.claim.at] &&
          (x.date || '') >= tk,
      )
    : [];

  return (
    <div id="banner">
      {claims.map((x) => {
        const sk = x.id + ':' + x.claim!.at;
        return (
          <button
            key={sk}
            className="bn alert"
            type="button"
            onClick={() => {
              LS('seenClaim', JSON.stringify({ ...LSjson<Record<string, 1>>('seenClaim', {}), [sk]: 1 }));
              rerender((n) => n + 1);
              goDay(x.date as string);
            }}
          >
            <b>
              {x.sub}님이 {md_(x.date as string)} {x.type} 대근을 신청했어요
            </b>
            <span>눌러서 확인 ›</span>
          </button>
        );
      })}
      {tsub && (
        <button className="bn alert" type="button" onClick={() => goDay(tmk)}>
          <b>내일 {md_(tmk)} 대근 근무가 있어요</b>
          <span>
            {tsub.who}님 {tsub.type} 대신 ›
          </span>
        </button>
      )}
      {vault && !key && (
        <button className="bn" type="button" onClick={() => openSheet({ kind: 'lock' })}>
          <b>🔒 내 일정이 잠겨 있어요</b>
          <span>비밀번호를 넣으면 이 휴대폰에서 보여요 ›</span>
        </button>
      )}
    </div>
  );
}
