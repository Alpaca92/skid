# SKID 근무표

교대 근무표 PWA. 내 근무(주간·야간·휴무), 대근 신청·지정, 암호화된 개인 일정, OT, 예상 월급, 연차를 휴대폰에서 봅니다.
데이터는 Google Apps Script 웹앱(사무실 대시보드와 같은 시트)에 저장합니다.

> 원래 GitHub Pages에 올린 단일 `index.html`이었고, Next.js로 옮겼습니다. 원본은 [legacy/](legacy/)에 있습니다.
> 무엇을 어디로 옮겼는지, 동작이 달라진 점은 [MIGRATION.md](MIGRATION.md)에 정리했습니다.

## 기술 스택

| 영역 | 사용 |
| --- | --- |
| 프레임워크 | Next.js 16 (App Router, SSR · 정적 프리렌더, `cacheComponents`) |
| 언어 | TypeScript (strict) |
| UI | shadcn/ui (base-nova · Base UI), Tailwind CSS v4 |
| 상태 | zustand |
| 테마 | next-themes (자동 · 라이트 · 다크) |
| 알림 | sonner (토스트), Web Push + 서비스워커 |
| PWA | `app/manifest.ts`, `public/sw.js` |

## 시작하기

Node.js 20.9 이상이 필요합니다.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # 프로덕션 빌드
npm start        # 빌드한 앱 실행
npm run lint
```

환경 변수는 없습니다. 접속 정보는 사람마다 다른 **개인 링크**로 받습니다.

```
https://<배포 주소>/?u=<개인 토큰>&a=<Apps Script 배포 ID>
```

- 한 번 열면 휴대폰(localStorage)에 기억되므로 다음부터는 `?u=&a=` 없이 열어도 됩니다.
- 링크가 없거나 토큰이 틀리면 "본인 전용 링크로 들어와 주세요" 화면이 나옵니다.
- 로컬에서 볼 때도 `http://localhost:3000/?u=...&a=...`처럼 개인 링크 값을 붙여 엽니다.

## 폴더 구조

```
src/
  app/
    layout.tsx          html·head, viewport, 확대 방지 스크립트, ThemeProvider
    page.tsx            서버 컴포넌트 → <SkidApp/> ('불러오는 중' 뼈대까지 SSR)
    manifest.ts         PWA 매니페스트 (/manifest.webmanifest)
    globals.css         Tailwind v4 · shadcn 토큰 (SKID 색과 연결)
  styles/skid.css       원본 화면 스타일 (점진적으로 Tailwind로 옮길 대상)
  lib/skid/             화면과 무관한 로직 (React 없이 테스트 가능)
    constants.ts        조 구성 · 순환 규칙 · 인원 변동 (SH_DEF, SH_SWAP, SH_EXTRA, SH_HOLD)
    holidays.ts         공휴일 (2025~2030)
    schedule.ts         근무 계산 (dayShift, Schedule 클래스: myDay·openReqs 등)
    records.ts          서버에 보낼 레코드 만들기 (근무 변경 · 대근 신청/취소 · 일정 삭제)
    pay.ts              예상 월급 · OT 나누기 · 연차
    crypto.ts           개인 일정 암호화 (AES-GCM, PBKDF2)
    api.ts              Google Apps Script 호출
    push.ts             Web Push 구독
    notes.ts            '내 근무 변화' 알림 비교
    store.ts            zustand 스토어 (불러오기 · 저장 · 잠금 · 창 상태)
  components/
    skid/               화면 (헤더 · 안내 띠 · 달력 · 아래 창들)
      sheets/           날짜 · 여러 날 일정 · OT · 잠금 · 설정 · 예상 월급 · 연차
    ui/                 shadcn 컴포넌트 (button, switch, sonner)
public/
  sw.js                 알림용 서비스워커
  icon-192.png, icon-512.png, logo-merck*.png
legacy/                 변환 전 원본 (index.html, sw.js, manifest.json) · 참고용
```

## 자주 하는 수정

- **조 구성·순환 기준일 변경**: `lib/skid/constants.ts`의 `SH_DEF`. 서버에 `kind:'cfg', id:'shiftcfg'` 레코드가 있으면 그 값이 먼저 쓰입니다.
- **사람 교체·추가 인원·순환이 하루 밀리는 날**: 같은 파일의 `SH_SWAP`, `SH_EXTRA`, `SH_HOLD`. 사무실 대시보드도 같은 규칙을 쓰므로 함께 바꿔야 합니다.
- **공휴일 추가**: `lib/skid/holidays.ts`.
- **월급 계산 규칙 기본값**: `lib/skid/pay.ts`의 `PAYDEF`. 사용자가 바꾼 값은 각 휴대폰에만 저장됩니다.
- **shadcn 컴포넌트 추가**: `npx shadcn@latest add <이름>`.

## 데이터와 개인정보

| 데이터 | 어디에 |
| --- | --- |
| 근무 변경 · 대근 · 근무표 설정 | 서버 (Google 시트) |
| 개인 일정 | 서버에 **암호문만**. 키는 이 휴대폰에만 있고, 잠금 비밀번호를 만들면 비밀번호로 감싼 키를 서버 금고에 둠 |
| 기본급·월급 규칙, OT, 연차 개수, 회사 휴가 내역 | 이 휴대폰 localStorage만 (서버로 보내지 않음) |

localStorage 키(`skidP_*`)는 원본과 같습니다. 다만 브라우저 저장소는 **주소(도메인)마다 따로**라서 배포 주소가 바뀌면 기존 휴대폰의 저장값은 넘어오지 않습니다. MIGRATION.md의 "배포 전 확인"을 보세요.

## 배포

SSR을 쓰므로 GitHub Pages(정적 호스팅)가 아니라 Node 서버가 필요합니다. Vercel이 가장 간단합니다(레포 연결 후 기본 설정 그대로).
다른 서버에서는 `npm run build && npm start`로 띄웁니다. 웹 푸시와 홈 화면 설치는 **HTTPS에서만** 됩니다.
