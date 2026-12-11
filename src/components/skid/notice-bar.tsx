'use client';

import { useState } from 'react';
import { useSkid } from '@/lib/skid/store';

/** 내 근무 변화 알림 바: 위에서 내려오고, 여러 건이면 하나씩 */
export function NoticeBar() {
  const notes = useSkid((s) => s.notes),
    shiftNote = useSkid((s) => s.shiftNote),
    goDay = useSkid((s) => s.goDay);
  const cur = notes[0];
  // 마지막 알림 내용을 남겨 둬서 닫힐 때도 내용이 보인 채로 올라감
  const [last, setLast] = useState(cur);
  if (cur && cur !== last) setLast(cur);
  const n = cur || last;
  return (
    <div className={'nbar' + (n ? (cur ? ' on ' : ' ') + (n.c || '') : '')} id="nbar" role="alert" aria-live="assertive">
      {n && (
        <>
          <span className="ni">🔔</span>
          <span className="nt">
            {n.t}
            {notes.length > 1 && (
              <>
                {' '}
                <small>외 {notes.length - 1}건</small>
              </>
            )}
          </span>
          <button
            type="button"
            className="nb"
            onClick={() => {
              if (!cur) return;
              shiftNote();
              goDay(cur.k);
            }}
          >
            보기
          </button>
          <button type="button" className="nx" aria-label="닫기" onClick={shiftNote}>
            ✕
          </button>
        </>
      )}
    </div>
  );
}
