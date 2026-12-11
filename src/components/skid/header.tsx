'use client';

import { useSkid, type View } from '@/lib/skid/store';

const VIEWS: [View, string][] = [
  ['me', '내 근무'],
  ['all', '전체'],
];

export function Header() {
  const me = useSkid((s) => s.me);
  const view = useSkid((s) => s.view);
  const setView = useSkid((s) => s.setView);
  const openSheet = useSkid((s) => s.openSheet);

  return (
    <header>
      <h1 className="hLogo" aria-label="SKID 근무">
        {/* eslint-disable-next-line @next/next/no-img-element -- 작은 고정 로고 (최적화 불필요) */}
        <img className="lgL" alt="Merck" src="/logo-merck.png" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="lgD" alt="Merck" src="/logo-merck-dark.png" />
      </h1>
      <div className="vsw" id="vsw" role="tablist" aria-label="보기" data-v={view}>
        <i className="th" aria-hidden="true" />
        {VIEWS.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="tab"
            data-v={v}
            aria-selected={view === v}
            onClick={() => v !== view && setView(v)}
          >
            {l}
          </button>
        ))}
      </div>
      <button className="meBtn" id="meBtn" type="button" aria-label="설정" onClick={() => openSheet({ kind: 'settings' })}>
        <i />
        {me}
        <span className="gear">⚙</span>
      </button>
    </header>
  );
}
