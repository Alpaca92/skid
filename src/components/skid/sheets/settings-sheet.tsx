'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { GRP, VERLBL } from '@/lib/skid/constants';
import { lvInfo } from '@/lib/skid/pay';
import { enablePush, isIOS, isStandalone, pushSub, pushSupported } from '@/lib/skid/push';
import { LS } from '@/lib/skid/storage';
import { useSchedule, useSkid } from '@/lib/skid/store';

/** shadcn Switch + 설명 한 줄 */
function Toggle({
  checked,
  disabled,
  onChange,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="sw">
      <Switch size="lg" checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <span>{children}</span>
    </label>
  );
}

const THEMES: [string, string, string][] = [
  ['system', '자동', '휴대폰 설정을 따라가요'],
  ['light', '라이트', '라이트 모드로 바꿨어요'],
  ['dark', '다크', '다크 모드로 바꿨어요'],
];

/** 화면 모드: 누른 곳에서 원이 퍼지며 바뀜 (지원 안 하는 폰은 바로 바꿈) */
function ThemeSeg() {
  const { theme = 'system', setTheme } = useTheme();
  const pick = (m: string, ev: React.MouseEvent<HTMLButtonElement>) => {
    const R = ev.currentTarget.getBoundingClientRect(),
      x = ev.clientX || R.left + R.width / 2,
      y = ev.clientY || R.top + R.height / 2;
    const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const html = document.documentElement;
    const dark = m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (document.startViewTransition && !rm) {
      try {
        const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
        const vt = document.startViewTransition(() => {
          html.classList.toggle('dark', dark);
          html.classList.toggle('light', !dark);
          html.style.colorScheme = dark ? 'dark' : 'light';
          flushSync(() => setTheme(m));
        });
        vt.ready
          .then(() =>
            html.animate(
              { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
              { duration: 460, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' },
            ),
          )
          .catch(() => {});
      } catch {
        setTheme(m);
      }
    } else setTheme(m);
    toast(THEMES.find((t) => t[0] === m)![2]);
  };
  return (
    <div className="thRow">
      <span>화면 모드</span>
      <div className="thSeg" role="radiogroup" aria-label="화면 모드">
        {THEMES.map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={theme === v} onClick={(e) => pick(v, e)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function PushSection() {
  const pref = useSkid((s) => s.pref),
    call = useSkid((s) => s.call);
  const [env, setEnv] = useState<{ kind: 'ios' | 'unsupported' | 'ok'; perm?: NotificationPermission; sub?: boolean } | null>(null);
  // 사용자가 방금 바꾼 값 (없으면 휴대폰 권한·구독·서버 설정으로 계산)
  const [onSet, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      if (isIOS() && !isStandalone()) return live && setEnv({ kind: 'ios' });
      if (!pushSupported()) return live && setEnv({ kind: 'unsupported' });
      const sub = await pushSub();
      if (live) setEnv({ kind: 'ok', perm: Notification.permission, sub: !!sub });
    })();
    return () => {
      live = false;
    };
  }, []);

  if (!env) return null;
  const on = onSet ?? (env.perm === 'granted' && !!env.sub && pref?.alarm !== false);
  if (env.kind === 'ios')
    return (
      <div className="howto">
        <b>아이폰은 먼저 홈 화면에 추가해 주세요</b>
        <ol>
          <li>
            사파리 아래 <b>공유 버튼(□↑)</b> → <b>홈 화면에 추가</b>
          </li>
          <li>
            홈 화면의 <b>SKID 근무표</b> 아이콘으로 열기
          </li>
          <li>
            여기서 <b>알림 켜기</b> (iOS 16.4 이상)
          </li>
        </ol>
      </div>
    );
  if (env.kind === 'unsupported') return <div className="hint2">이 브라우저는 알림을 지원하지 않아요. 크롬이나 삼성 인터넷으로 열어 주세요.</div>;

  const toggle = async (v: boolean) => {
    setBusy(true);
    setOn(v);
    try {
      if (v) {
        const r = await enablePush();
        if (r === 'ok') setMsg({ t: '알림을 켰어요 · 대근 전날 저녁 6시에 알려 드려요', ok: true });
        else {
          setOn(false);
          setMsg({ t: r === 'denied' ? '알림이 차단돼 있어요 · 휴대폰 설정에서 허용해 주세요' : '알림 허용을 눌러야 켜져요' });
        }
      } else {
        const y = await call('setpref', undefined, { alarm: false });
        if (y && y.pref) useSkid.setState((s) => ({ pref: { ...s.pref, ...y.pref } }));
        setMsg({ t: '알림을 껐어요', ok: true });
      }
    } catch {
      setOn(!v);
      setMsg({ t: '설정 실패 · 인터넷 연결을 확인하세요' });
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setBusy(true);
    try {
      const t = await call('testpush');
      const s = t && t.sent;
      setMsg({
        t:
          s === 'sent'
            ? '테스트 알림을 보냈어요 · 몇 초 안에 와요'
            : s === 'limit'
              ? '테스트 알림은 하루 5번까지예요'
              : s === 'fail'
                ? '보내기 실패 · 알림을 껐다가 다시 켜 보세요'
                : '요청했어요 · 몇 초 안에 와요',
        ok: s === 'sent' || s === 'unknown',
      });
    } catch {
      setMsg({ t: '보내기 실패 · 다시 시도해 주세요' });
    }
    setBusy(false);
  };

  return (
    <>
      <Toggle checked={on} disabled={busy} onChange={(v) => void toggle(v)}>
        대근 알림 (전날 저녁 6시 · 내 연차에 대근 신청이 올 때)
      </Toggle>
      {Notification.permission === 'denied' && (
        <div className="err">알림이 차단돼 있어요 · 휴대폰 설정 → 알림에서 이 앱(또는 브라우저)을 허용해 주세요</div>
      )}
      <div className="row2">
        <button className="ghostBtn" type="button" disabled={!on || busy} onClick={() => void test()}>
          테스트 알림 보내기
        </button>
      </div>
      <div className={'err' + (msg?.ok ? ' ok' : '')}>{msg?.t}</div>
    </>
  );
}

function SecuritySection() {
  const vault = useSkid((s) => s.vault()),
    key = useSkid((s) => s.key),
    openSheet = useSkid((s) => s.openSheet),
    lockNow = useSkid((s) => s.lockNow),
    closeSheet = useSkid((s) => s.closeSheet),
    rememberKey = useSkid((s) => s.rememberKey),
    me = useSkid((s) => s.me);
  const [each, setEach] = useState(() => LS('lockEach') === '1');

  if (!vault)
    return (
      <>
        <p className="lead">
          내 일정은 이 휴대폰 안에서 암호화되어 저장돼요. 지금은 <b>이 휴대폰에서만</b> 볼 수 있어요.
        </p>
        <button className="ghostBtn wide" type="button" onClick={() => openSheet({ kind: 'lock' })}>
          잠금 비밀번호 만들기 (선택)
        </button>
        <div className="hint2">만들어 두면 휴대폰을 바꾸거나 홈 화면 앱에서도 내 일정을 볼 수 있어요.</div>
      </>
    );
  if (!key)
    return (
      <>
        <p className="lead">내 일정이 잠겨 있어요.</p>
        <button className="add" type="button" onClick={() => openSheet({ kind: 'lock' })}>
          잠금 풀기
        </button>
      </>
    );
  return (
    <>
      <p className="lead">비밀번호가 설정되어 있어요. 관리자도 내 일정을 볼 수 없어요.</p>
      <Toggle
        checked={each}
        onChange={async (v) => {
          setEach(v);
          LS('lockEach', v ? '1' : null);
          if (v) LS('k_' + me, null);
          else await rememberKey();
          toast(v ? '앱을 열 때마다 비밀번호를 물어요' : '이 휴대폰에서 기억해요');
        }}
      >
        앱을 열 때마다 비밀번호 묻기
      </Toggle>
      <div className="row2">
        <button className="ghostBtn" type="button" onClick={() => openSheet({ kind: 'lock', mode: 'change' })}>
          비밀번호 바꾸기
        </button>
        <button
          className="ghostBtn"
          type="button"
          onClick={() => {
            lockNow();
            closeSheet();
            toast('잠갔어요');
          }}
        >
          지금 잠그기
        </button>
      </div>
    </>
  );
}

/** 설정: 화면 모드 · 연차 · 예상 월급 · 휴대폰 알림 · 보안 */
export function SettingsSheet() {
  const sch = useSchedule();
  const me = useSkid((s) => s.me),
    closeSheet = useSkid((s) => s.closeSheet),
    openSheet = useSkid((s) => s.openSheet),
    pref = useSkid((s) => s.pref),
    call = useSkid((s) => s.call);
  const m = sch.mine;

  // 알림 설정값(VAPID 공개키 등)을 아직 안 받았으면 받아 둠
  useEffect(() => {
    if (pref && pref.vapid != null) return;
    call('pref')
      .then((r) => {
        if (r && r.ok) useSkid.setState({ pref: { ...(r.pref || {}), vapid: r.vapid, push: r.push } });
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const L = m ? lvInfo(sch, new Date().getFullYear()) : null;

  return (
    <>
      <h2>
        설정
        <button className="x" type="button" aria-label="닫기" onClick={closeSheet}>
          ✕
        </button>
      </h2>
      <div className="who">
        <b>{me}</b>
        {m ? ` · ${GRP.find((G) => G.g === m.g)!.n}` : ''}
      </div>
      <ThemeSeg />
      <div className="setDuo">
        {L && (
          <button className="payGo" id="lvGo" type="button" onClick={() => openSheet({ kind: 'leave', back: true })}>
            <b>
              {L.tot != null ? (
                <>
                  연차 <em>{L.left}</em>개
                </>
              ) : (
                '내 연차'
              )}
            </b>
          </button>
        )}
        <button className="payGo" id="payGo" type="button" onClick={() => openSheet({ kind: 'pay' })}>
          <b>예상 월급</b>
        </button>
      </div>
      <h3>대근 알림</h3>
      <PushSection />
      <h3>내 일정 보안</h3>
      <SecuritySection />
      <div className="verL">버전 {VERLBL}</div>
    </>
  );
}
