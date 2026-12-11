'use client';

import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes';
import { useEffect } from 'react';

/** 화면 모드: 자동(휴대폰 설정) · 라이트 · 다크 — <html> 에 .dark 를 붙이고 주소창 색도 맞춤 */
export function ThemeProvider({ children, ...props }: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider {...props}>
      <ThemeColorSync />
      {children}
    </NextThemesProvider>
  );
}

function ThemeColorSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const mt = document.querySelector('meta[name="theme-color"]');
    if (mt) mt.setAttribute('content', resolvedTheme === 'dark' ? '#0F1320' : '#5B4BD8');
  }, [resolvedTheme]);
  return null;
}
