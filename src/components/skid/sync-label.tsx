'use client';

import { pad } from '@/lib/skid/date';
import { useSkid } from '@/lib/skid/store';

/** 마지막 동기화 시각 · 동기화 중 · 연결 안 됨 */
export function SyncLabel() {
  const busy = useSkid((s) => s.busy),
    lastSync = useSkid((s) => s.lastSync),
    err = useSkid((s) => s.syncErr);
  let t = '',
    cls = 'sync';
  if (busy) t = '동기화 중…';
  else if (err) {
    t = '연결 안 됨';
    cls = 'sync err';
  } else if (lastSync) {
    const d = new Date(lastSync);
    t = pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  return (
    <span className={cls} id="syncLbl">
      {t}
    </span>
  );
}
