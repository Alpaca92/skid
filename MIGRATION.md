# 단일 HTML → Next.js 전환 기록

원본: [legacy/index.html](legacy/index.html) (7,630줄 · CSS 약 4,260줄 + 바닐라 JS 약 3,170줄, `innerHTML`로 화면을 그림)
전환 후: Next.js 16 App Router + TypeScript + Tailwind v4 + shadcn/ui

## 1. 무엇이 어디로 갔나

| 원본 (`legacy/index.html`) | 새 위치 |
| --- | --- |
| `<head>` 메타 · manifest 링크 | [src/app/layout.tsx](src/app/layout.tsx) `metadata` / `viewport`, [src/app/manifest.ts](src/app/manifest.ts) |
| 확대 방지 스크립트 | [src/app/layout.tsx](src/app/layout.tsx) `NO_ZOOM` 인라인 스크립트 |
| 화면 모드 스크립트 (미디어쿼리 텍스트를 런타임에 바꿈) | next-themes ([src/components/theme-provider.tsx](src/components/theme-provider.tsx)) + 원 퍼짐 전환은 [settings-sheet.tsx](src/components/skid/sheets/settings-sheet.tsx) `ThemeSeg` |
| `<style>` | [src/styles/skid.css](src/styles/skid.css) (다크 모드 `@media` 26곳 → `:where(.dark)` 선택자, 우선순위는 원본과 같음) |
| `/*CONN*/` 접속 · `gasGet` · `gasCall` | [src/lib/skid/api.ts](src/lib/skid/api.ts), 접속 정보 읽기는 [store.ts](src/lib/skid/store.ts) `init` |
| `HOL` | [src/lib/skid/holidays.ts](src/lib/skid/holidays.ts) |
| `SH_DEF` · `SH_HOLD` · `SH_SWAP` · `SH_EXTRA` · `GRP` · `TYPES` | [src/lib/skid/constants.ts](src/lib/skid/constants.ts) |
| `dayShift` · `myDay` · `stOf` · `workers` · `offPeople` · `openReqs` … | [src/lib/skid/schedule.ts](src/lib/skid/schedule.ts) (`Schedule` 클래스) |
| `seal` · `unseal` · `deriveKey` · `setPassword` · `unlock` · `resetVault` | [src/lib/skid/crypto.ts](src/lib/skid/crypto.ts) + [store.ts](src/lib/skid/store.ts) |
| `load` · `saveMany` · 전역 변수 `recs` `me` `Y` `M` `sel` `KEY` `PV` `NQ` … | [src/lib/skid/store.ts](src/lib/skid/store.ts) (zustand) |
| `checkNotes` · `showNote` | [src/lib/skid/notes.ts](src/lib/skid/notes.ts), [notice-bar.tsx](src/components/skid/notice-bar.tsx) |
| `payCfg` · `payCalc` · `otSplit` · `lvInfo` · `lvParse` … | [src/lib/skid/pay.ts](src/lib/skid/pay.ts) |
| `enablePush` · `pushSub` | [src/lib/skid/push.ts](src/lib/skid/push.ts) |
| `shell` · `render` · `allCell` · 달 넘기기 스와이프/슬라이드 | [header.tsx](src/components/skid/header.tsx), [banner.tsx](src/components/skid/banner.tsx), [calendar.tsx](src/components/skid/calendar.tsx) |
| `openSheet` · `closeSheet` · `fitVh` · 키보드 · 끌어내려 닫기 · 좌우 스와이프 | [sheet-host.tsx](src/components/skid/sheet-host.tsx) |
| `openDay` · `openRange` · `openOT` · `openLock` · `openSettings` · `openPay` · `openLeave` | [src/components/skid/sheets/](src/components/skid/sheets/) 의 각 파일 |
| `twoTap` | [two-tap.tsx](src/components/skid/two-tap.tsx) |
| `toast` | sonner (shadcn `Toaster`, 원본 알약 모양으로 스타일) |
| 설정의 토글 | shadcn `Switch` (`size="lg"` 추가) |
| `sw.js` | [public/sw.js](public/sw.js) (아이콘·열기 경로만 절대경로로) |
| 헤더 로고 (base64 두 장) | `public/logo-merck.png`, `public/logo-merck-dark.png` |

## 2. 그대로 지킨 것

- **서버 프로토콜**: Apps Script 요청 형식(`?api=1&op=…&pin=…`, POST 본문, no-cors 재시도, `busy` 재시도)이 원본과 같습니다. 서버 쪽은 고칠 필요가 없습니다.
- **저장 키**: localStorage 키 `skidP_*`(토큰, 이름, 보기, 월급, OT, 연차, 잠금 키, 알림 상태)와 테마 키 `skidP_theme`가 같습니다.
- **암호화 형식**: 일정 레코드와 금고(v1·v2) 형식이 같아서 원본 앱으로 넣은 일정도 열립니다.
- **화면**: 클래스 이름과 CSS를 그대로 써서 모양이 같습니다.

## 3. 검증한 내용

1. **로직 동등성**: 원본 스크립트를 Node VM에서 실행하고 새 TS 모듈과 결과를 비교, **9,107건 모두 일치**
   - 2025-01-01 ~ 2030-12-31 매일의 근무 조(`dayShift`)
   - 10명 × 2026-11 ~ 2027-03 매일의 내 근무 · 상태 · 대근 구해요 (교체·추가 인원·순환 밀림·공휴일 휴무·삭제 레코드 포함)
   - OT 시간 나누기 48×48 전 조합
   - 3명 × 24개월 예상 월급 (연봉·성과급·생일·고정 수당·OT·회사 휴가 내역 포함), 연차 계산, 회사 휴가 붙여넣기 해석
2. **화면 비교**: 같은 가짜 서버 데이터로 원본과 새 앱을 헤드리스 Chrome(모바일 390×844)에 띄워 픽셀 비교
   - 달력 · 날짜 창: 0.00% 차이
   - 일정 추가 · 전체 보기 · 설정 · 다크 · 예상 월급: 0.15~1.2% (아래 4번의 의도한 차이와 1px 내외 위치)
   - 일정 저장(암호화 레코드 POST), 예상 월급 합계, 다크 배경색이 두 앱에서 같음, 새 앱 콘솔 에러 0건
3. `npm run build`, `npm run lint`, `tsc` 통과

이 검증용 스크립트는 레포에 넣지 않았습니다. 테스트를 붙일 때는 4번 "남은 일"을 보세요.

## 4. 달라진 점

| 항목 | 원본 | 지금 | 이유 |
| --- | --- | --- | --- |
| 동기화 실패 표시 | '연결 안 됨'이 바로 지워짐 | 다음 동기화 성공까지 '연결 안 됨' 유지 | 원본은 곧바로 시각으로 덮어써서 사실상 안 보였음 |
| 일정 추가 후 입력칸 | 창을 다시 그려 포커스가 사라짐 | 포커스 유지 | 여러 개를 연달아 넣기 쉬움 |
| 버전 표기 | `v1125m·GitHub` | `v1125m·Next` | 어느 쪽 앱인지 구분 |
| 휴대폰 알림 안내 | `PAGE`가 없으면 "새 QR로 열어 주세요" | 항상 알림 설정 표시 | Next 앱은 주소가 항상 있음 |
| 다크 모드 적용 | `<html data-theme>` + 미디어쿼리 텍스트 교체 | `<html class="dark">` (next-themes) | 서버 렌더링과 맞고, 첫 화면 깜빡임 없음 |
| 자동 모드 저장값 | 키를 지움 | `skidP_theme = "system"` | next-themes 방식 (예전 `light`/`dark` 값은 그대로 읽힘) |

## 5. 배포 전 확인 (중요)

1. **주소가 바뀝니다.** GitHub Pages 주소에서 새 서버 주소로 옮기면
   - 사무실 대시보드가 만드는 **개인 링크·QR의 주소를 새 주소로** 바꿔야 합니다.
   - 브라우저 저장소는 주소마다 따로라서, 새 주소로 처음 열 때는 **개인 링크로 한 번 열어야** 하고, 휴대폰에만 있던 값(월급 설정, OT, 연차, 잠금 키)은 넘어오지 않습니다. 잠금 비밀번호를 만들어 둔 사람은 비밀번호로 일정을 다시 열 수 있고, 비밀번호가 없던 사람의 일정은 새 주소에서 열 수 없습니다. 필요하면 옮기기 전에 원본 앱에서 잠금 비밀번호를 만들어 두라고 안내하세요.
   - 홈 화면에 추가한 앱과 알림 구독도 주소별이라, 새 주소에서 다시 추가하고 알림을 다시 켜야 합니다. Apps Script가 알림을 보낼 때 쓰는 `page` 값도 새 주소로 바뀝니다.
2. **HTTPS**에서 서비스해야 서비스워커·푸시·설치가 됩니다.
3. 아이폰 홈 화면 앱(standalone)에서 알림 켜기 · 키보드 위 창 위치 · 위아래 스와이프로 달 넘기기를 실제 기기에서 한 번 확인하세요. 헤드리스 Chrome으로는 iOS 사파리 고유 동작을 확인할 수 없었습니다.

## 6. 남은 일 (점진적으로)

- **CSS → Tailwind**: [src/styles/skid.css](src/styles/skid.css)의 클래스를 컴포넌트별로 Tailwind 유틸리티로 옮기기. 다 옮기면 [globals.css](src/app/globals.css)에서 preflight(`@import 'tailwindcss'`)를 켜고 skid.css를 지웁니다.
  - 지금은 skid.css가 레이어 밖에 있어서 **같은 요소에 Tailwind 유틸리티를 붙여도 skid.css가 이깁니다.** 원본 클래스가 붙은 요소에 Tailwind를 쓸 때는 그 클래스의 CSS를 함께 옮기거나 `!`(important) 수식어를 쓰세요.
  - shadcn의 `--muted`는 원본 CSS의 `--muted`(회색 글자색)와 이름이 겹칩니다. 그래서 `globals.css`에서는 `--color-muted`·`--color-muted-foreground`를 원본 변수에 바로 연결했습니다. 새 토큰을 추가할 때 이름이 겹치지 않는지 확인하세요.
- **테스트**: `lib/skid`는 React 없이 돌아가므로 Vitest로 단위 테스트를 붙이기 좋습니다. 위 3번의 동등성 비교를 고정 데이터 스냅샷 테스트로 옮기는 것을 추천합니다.
- **오프라인**: 지금 서비스워커는 알림만 처리합니다. 오프라인 열람이 필요하면 Serwist 등으로 캐시를 추가하세요.
- **Apps Script 호출 프록시(선택)**: Next 라우트 핸들러로 서버에서 대신 호출하면 브라우저의 no-cors 재시도가 필요 없어집니다. 단, 서비스워커의 알림 내용 조회도 함께 바꿔야 합니다.
