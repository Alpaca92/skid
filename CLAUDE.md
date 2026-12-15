@AGENTS.md

# SKID 근무표 — 작업 규칙

교대 근무표 PWA (Next.js). 개요·실행 방법은 [README.md](README.md), 단일 HTML에서 옮긴 기록은 [MIGRATION.md](MIGRATION.md).

## 1. 기술 스택 (고정)

**아래 목록 밖의 패키지는 설치하지 않는다.** 꼭 필요하면 먼저 사용자에게 이유를 말하고 허락을 받는다.
이미 있는 것으로 해결되는지 먼저 확인한다 (예: 상태 → zustand, 토스트 → sonner, 아이콘 → lucide-react, 클래스 합치기 → `cn`).

| 영역 | 패키지 | 메모 |
| --- | --- | --- |
| 프레임워크 | `next` 16.5 (App Router, Turbopack) | `cacheComponents` 켜짐. 학습 데이터와 API가 다를 수 있으니 `node_modules/next/dist/docs/`를 먼저 읽는다 |
| UI 런타임 | `react` / `react-dom` 19.3 | |
| 언어 | `typescript` 5 (strict) | 경로 별칭 `@/*` → `src/*` |
| 스타일 | `tailwindcss` 4 (+ `@tailwindcss/turbopack`), `tw-animate-css` | 설정 파일 없음 (CSS 안의 `@theme`) |
| UI 컴포넌트 | shadcn/ui (`shadcn` CLI, style `base-nova`), `@base-ui/react`, `class-variance-authority`, `cn` | Radix 아님 — Base UI 기반 |
| 아이콘 | `lucide-react` | |
| 상태 | `zustand` 5 | 스토어는 하나: `src/lib/skid/store.ts` |
| 테마 | `next-themes` | `attribute="class"`, storageKey `skidP_theme` |
| 토스트 | `sonner` (shadcn `Toaster`) | |
| 린트 | `eslint` 10 + `eslint-config-next` | `npm run lint` |

쓰지 않는 것 (넣지 않는다): 다른 상태 관리(Redux, Jotai 등), CSS-in-JS, Radix 직접 사용, 날짜 라이브러리(dayjs, date-fns — `lib/skid/date.ts` 사용), 데이터 패칭 라이브러리(React Query, SWR), 별도 백엔드/DB, PWA 플러그인(next-pwa 등).
백엔드는 **Google Apps Script 웹앱**(사무실 대시보드와 같은 시트)이고, 요청 형식은 바꾸지 않는다 (`lib/skid/api.ts`).

shadcn 컴포넌트는 `npx shadcn@latest add <이름>`으로만 추가한다 (→ `src/components/ui/`). 이것은 허용된 설치다.

## 2. 폴더 구조

```
src/
  app/                  라우트 · 레이아웃만. 화면 로직을 두지 않는다
    layout.tsx          html/head, metadata·viewport, 확대 방지 스크립트, ThemeProvider
    page.tsx            서버 컴포넌트 → <SkidApp/> 렌더만
    manifest.ts         PWA 매니페스트
    globals.css         Tailwind import, shadcn 토큰 ↔ SKID 색 연결
  styles/skid.css       원본 화면 스타일 (Tailwind로 옮겨 가는 중, 새로 추가하지 않음)
  lib/
    utils.ts            shadcn cn
    skid/               도메인 로직 — React·DOM 없이 돌아가야 함 (store.ts, push.ts 제외)
      types.ts          공용 타입 (Rec, Team, DayShift, MyDay …)
      constants.ts      조 구성·순환·인원 변동·그룹·휴가 종류
      holidays.ts       공휴일 표
      date.ts           날짜 키·포맷·uid·nextU 등 유틸
      storage.ts        localStorage 래퍼 LS / LSjson (키 앞에 skidP_)
      schedule.ts       근무 계산 + Schedule 클래스
      records.ts        서버에 보낼 레코드 만들기
      pay.ts            월급·OT·연차 계산과 그 저장값
      crypto.ts         개인 일정 암호화
      notes.ts          '내 근무 변화' 알림 비교
      api.ts            Apps Script 호출
      push.ts           Web Push 구독 (브라우저 전용)
      store.ts          zustand 스토어 + useSchedule, eventsOf
  components/
    theme-provider.tsx  next-themes 래퍼
    ui/                 shadcn 생성 컴포넌트 (필요할 때만 수정)
    skid/               앱 화면
      skid-app.tsx      루트 클라이언트 컴포넌트 (init, 자동 새로고침, Toaster)
      header / banner / calendar / notice-bar / sync-label / bad-link / two-tap
      sheet-host.tsx    아래에서 올라오는 창 틀 (키보드·스와이프 처리)
      sheets/           창 내용: day, range, ot, lock, settings, pay, leave, fields(공용 입력)
public/                 sw.js(알림 서비스워커), 아이콘, 로고
legacy/                 변환 전 원본 — 참고용, 수정·import 금지, 린트 제외
```

### 새 코드를 어디에 둘까

- 계산·규칙·데이터 변환 → `lib/skid/<주제>.ts` (순수 함수, 필요하면 `Schedule` 메서드). 컴포넌트 안에 계산을 길게 쓰지 않는다.
- 서버에 저장하는 레코드 모양 → `lib/skid/records.ts`에 함수로 만들고 `store.save` / `saveMany`로 보낸다.
- 여러 화면이 쓰는 상태 → `store.ts`. 한 창 안에서만 쓰는 입력값 → 그 컴포넌트의 `useState`.
- 새 아래 창 → `components/skid/sheets/<이름>-sheet.tsx` + `store.ts`의 `SheetState`에 종류 추가 + `sheet-host.tsx`의 `SheetBody`에 연결.
- 새 shadcn 컴포넌트 → `components/ui/`. 앱 전용 조합 컴포넌트는 `components/skid/`.
- 라우트를 늘리지 않는다 (앱은 `/` 한 페이지 + 아래 창 구조).

## 3. 코드 컨벤션

### 파일·이름
- 파일명은 kebab-case (`day-sheet.tsx`), 컴포넌트는 PascalCase named export (`export function DaySheet`). default export는 Next 파일 규칙(`page`, `layout`, `manifest`)에만.
- 원본에서 온 짧은 이름은 그대로 둔다 (`me`, `recs`, `k`(날짜 키 'YYYY-MM-DD'), `ds`(dayShift), `md`(myDay), `o`(stOf 결과), `HOL`, `GRP`, `LS`). 원본·대시보드와 대조하기 쉽게 하려는 것.
- 날짜는 문자열 키 `'YYYY-MM-DD'`로 다루고 `date.ts`의 `key`·`fromKey`·`addDays`를 쓴다. `new Date('YYYY-MM-DD')`(UTC 해석)를 직접 쓰지 않는다.

### 스타일 (포매터 없음 — 주변 코드에 맞춘다)
- 작은따옴표, 세미콜론, 들여쓰기 2칸, 한 줄 약 130자. 단, `components/ui/`의 shadcn 생성 파일은 생성된 스타일(큰따옴표)을 그대로 둔다.
- 주석·화면 문구·문서는 한국어. 화면 문구는 원본처럼 쉬운 존댓말 ("~했어요", "~해 주세요").

### React · Next
- `app/`의 파일은 서버 컴포넌트로 둔다. 브라우저 API·상태가 필요한 것만 `'use client'`.
- 개인 링크(`?u=&a=`)와 데이터는 휴대폰마다 다르므로 **브라우저에서** 불러온다. 서버 컴포넌트에서 `searchParams`·`cookies`를 읽지 않는다 (정적 프리렌더가 깨짐).
- 렌더 중에 `Date.now()`·`Math.random()`·`localStorage`를 새로 호출하는 코드를 늘리지 않는다 (`react-hooks/purity` 린트). 레코드 생성은 `records.ts`, 시각은 이벤트 핸들러 안에서.
- 이펙트 안에서 바로 `setState` 하지 않는다 (`react-hooks/set-state-in-effect`). 계산으로 얻을 수 있는 값은 렌더에서 계산한다.
- zustand는 `useSkid((s) => s.필드)`처럼 필요한 것만 고른다. 근무 계산은 `useSchedule()`로 받는다.
- 이 휴대폰에만 저장하는 값(월급·OT·연차)을 바꾼 뒤에는 `bumpLocal()`을 불러 다시 그린다.
- 터치 제스처(`touchmove`에서 `preventDefault`)는 `addEventListener(..., { passive: false })`로 이펙트에서 붙인다.
- 아래 창의 내용 컴포넌트는 **Fragment를 반환**한다. CSS(`.sheet.sIn > *:nth-child(n)`)가 `.sheet`의 직계 자식을 기준으로 애니메이션하기 때문.
- 지우기·취소처럼 되돌리기 어려운 동작은 `TwoTap` 버튼을 쓴다.

### 스타일 (CSS)
- **새 UI는 Tailwind 유틸리티 + shadcn**으로 만든다. `styles/skid.css`에 새 규칙을 추가하지 않는다.
- `skid.css`는 레이어 밖이라 Tailwind 유틸리티보다 우선한다. 원본 클래스(`.add`, `.chip`, `.sheet h2` …)가 걸린 요소에 유틸리티를 덧붙이면 무시될 수 있다 → 그 클래스의 CSS를 Tailwind로 옮기거나 `!` 수식어를 쓴다.
- Tailwind preflight는 꺼져 있다 (`globals.css`). skid.css를 다 옮기기 전에는 켜지 않는다.
- 색은 하드코딩하지 않고 토큰을 쓴다: shadcn(`bg-primary`, `text-muted-foreground`, `border-border` …) 또는 SKID(`bg-skid-p`, `text-skid-muted`, `bg-skid-surf` …).
- CSS 변수 `--muted`는 원본(회색 글자색) 것이다. shadcn 토큰을 추가할 때 원본 변수(`--bg --surf --soft --line --ink --muted --p --pS --red …`)와 이름이 겹치지 않게 한다.
- 다크 모드는 `<html class="dark">`. Tailwind에서는 `dark:` 변형, CSS에서는 `:where(.dark) …`.

## 4. 데이터·호환성 규칙 (깨면 기존 사용자 데이터가 망가짐)

- localStorage 키는 `LS()`로만 다루고 이름을 바꾸지 않는다 (`skidP_u`, `skidP_a`, `skidP_me`, `skidP_view`, `skidP_pay_<이름>`, `skidP_payx_<이름>`, `skidP_lv_<이름>`, `skidP_k_<이름>`, `skidP_subSt_<이름>`, `skidP_seenClaim`, `skidP_allOpen`, `skidP_lockEach`, `skidP_theme`).
- 서버 레코드 필드(`id kind del u at date grp who type sub claim owner iv c salt v cfg …`)와 의미를 바꾸지 않는다. `c`는 sub 레코드에선 그룹 색, priv 레코드에선 암호문이다.
- 레코드를 고칠 때 `u`는 `nextU(r)`로 올린다 (서버 충돌 판정).
- 개인 일정은 반드시 `seal()`로 암호화해서 보낸다. 평문 일정·월급·OT를 서버로 보내지 않는다.
- 근무 규칙(`SH_DEF`, `SH_SWAP`, `SH_EXTRA`, `SH_HOLD`)은 사무실 대시보드와 같아야 한다. 바꿀 때는 사용자에게 대시보드도 바꿔야 한다고 알린다.
- `public/sw.js`는 Cache Storage `skid-cfg`/`cfg`의 `{api, tok}`를 읽는다 (store `init`에서 넣음). 둘 중 하나를 바꾸면 다른 쪽도 맞춘다.

## 5. 확인 방법

- 작업 후 `npm run lint`와 `npm run build`를 통과시킨다 (타입 검사는 build에 포함 — `LayoutProps` 같은 전역 타입이 build 때 생성되므로 `tsc` 단독보다 build를 기준으로).
- 계산 로직(`schedule.ts`, `pay.ts`)을 바꿨으면 바뀐 결과를 예시 날짜로 직접 확인한다. 원본과 결과를 비교하려면 `legacy/index.html`의 같은 이름 함수가 기준이다.
- 화면 확인은 개인 링크가 필요하다: `http://localhost:3000/?u=<토큰>&a=<배포ID>`.
- 아이폰 사파리 고유 동작(키보드 위 창 위치, 홈 화면 앱 알림)은 실제 기기에서만 확인된다 — 건드렸으면 사용자에게 기기 확인을 요청한다.
