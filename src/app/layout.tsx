import type { Metadata, Viewport } from 'next';
import { ThemeProvider } from '@/components/theme-provider';
import { THEME_KEY } from '@/lib/skid/storage';
import './globals.css';

export const metadata: Metadata = {
  title: 'SKID 근무표',
  description: 'SKID 교대 근무표 · 대근 · 내 일정 · 예상 월급',
  applicationName: 'SKID 근무표',
  appleWebApp: { capable: true, title: 'SKID 근무표', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  // 실제 색은 ThemeColorSync 가 화면 모드에 맞춰 바꿈
  themeColor: '#5B4BD8',
};

/** 실수로 확대되지 않게: 두 번 탭·두 손가락 확대 막기 (아이폰 사파리는 viewport 설정만으로는 안 막힘) */
const NO_ZOOM = `(function(){var p={passive:false};['gesturestart','gesturechange','gestureend'].forEach(function(t){document.addEventListener(t,function(e){e.preventDefault()},p)});document.addEventListener('touchmove',function(e){if(e.touches&&e.touches.length>1)e.preventDefault()},p)})()`;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_ZOOM }} />
      </head>
      <body>
        <ThemeProvider
          attribute="class"
          storageKey={THEME_KEY}
          defaultTheme="system"
          enableSystem
          enableColorScheme
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
