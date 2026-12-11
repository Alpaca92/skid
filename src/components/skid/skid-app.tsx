'use client';

import { useEffect } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { useSkid } from '@/lib/skid/store';
import { Banner } from './banner';
import { BadLink } from './bad-link';
import { Calendar } from './calendar';
import { Header } from './header';
import { NoticeBar } from './notice-bar';
import { SheetHost } from './sheet-host';

export function SkidApp() {
  const phase = useSkid((s) => s.phase);
  const view = useSkid((s) => s.view);

  useEffect(() => {
    useSkid.getState().init();
  }, []);

  /* 자동 새로고침: 화면으로 돌아올 때 · 30초마다 (창이 열려 있지 않을 때) */
  useEffect(() => {
    const ready = () => !!useSkid.getState().conn?.ready;
    const onVis = () => {
      const s = useSkid.getState();
      if (!document.hidden && ready() && Date.now() - s.lastSync > 15000) void s.load(true);
    };
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(() => {
      const s = useSkid.getState();
      if (!document.hidden && ready() && !s.sheet) void s.load(true);
    }, 30000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('vAll', view === 'all');
  }, [view]);

  return (
    <>
      <div className="app" id="app">
        {phase === 'boot' && <div className="loading">불러오는 중…</div>}
        {phase === 'bad' && <BadLink />}
        {phase === 'app' && (
          <>
            <Header />
            <Banner />
            <Calendar />
          </>
        )}
      </div>
      <SheetHost />
      <Toaster
        position="bottom-center"
        duration={2400}
        visibleToasts={1}
        offset={{ bottom: 'calc(22px + env(safe-area-inset-bottom))' }}
        mobileOffset={{ bottom: 'calc(22px + env(safe-area-inset-bottom))' }}
        toastOptions={{
          unstyled: true,
          // 원본 토스트 모양: 화면 아래 가운데 알약
          classNames: {
            toast: 'flex! w-full justify-center bg-transparent pointer-events-none',
            content: 'rounded-full bg-skid-ink px-4 py-2.5 text-[13.5px] font-extrabold whitespace-nowrap text-skid-bg',
          },
        }}
      />
      <NoticeBar />
    </>
  );
}
