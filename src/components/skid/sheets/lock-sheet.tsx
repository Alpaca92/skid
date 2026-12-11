'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useSkid } from '@/lib/skid/store';
import { TwoTap } from '../two-tap';

/** 잠금 비밀번호 (선택): 만들기 · 바꾸기 · 풀기 */
export function LockSheet({ mode }: { mode?: 'change' }) {
  const vault = useSkid((s) => s.vault());
  if (!vault || mode === 'change') return <MakePassword change={!!vault} />;
  return <Unlock />;
}

function Close() {
  const closeSheet = useSkid((s) => s.closeSheet);
  return (
    <button className="x" type="button" id="xBtn" aria-label="닫기" onClick={closeSheet}>
      ✕
    </button>
  );
}

function MakePassword({ change }: { change: boolean }) {
  const setPassword = useSkid((s) => s.setPassword),
    closeSheet = useSkid((s) => s.closeSheet);
  const [a, setA] = useState(''),
    [b, setB] = useState(''),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  const go = async () => {
    if (a.length < 6) return setErr('6자리 이상으로 만들어 주세요');
    if (a !== b) return setErr('두 번 입력한 비밀번호가 달라요');
    setBusy(true);
    if (await setPassword(a)) closeSheet();
    else setBusy(false);
  };
  return (
    <>
      <h2>
        {change ? '비밀번호 바꾸기' : '잠금 비밀번호 만들기'}
        <Close />
      </h2>
      <p className="lead">
        내 일정은 이미 <b>이 휴대폰 안에서 암호화</b>되어 저장돼요. 비밀번호를 만들면 <b>휴대폰을 바꾸거나 홈 화면 앱에서도</b> 내 일정을 볼 수 있어요.
        다른 작업자와 관리자는 볼 수 없어요.
      </p>
      <div className="pwf">
        <input type="password" autoComplete="new-password" placeholder="비밀번호 (6자리 이상)" maxLength={40} value={a} onChange={(e) => setA(e.target.value)} />
        <input type="password" autoComplete="new-password" placeholder="한 번 더 입력" maxLength={40} value={b} onChange={(e) => setB(e.target.value)} />
      </div>
      <div className="warn">잊어버리면 아무도 되살릴 수 없어요. 생일·전화번호처럼 남이 알 만한 숫자는 피해 주세요.</div>
      <div className="err">{err}</div>
      <button className="add" type="button" disabled={busy} onClick={() => void go()}>
        {busy ? '저장 중…' : '저장'}
      </button>
    </>
  );
}

function Unlock() {
  const unlock = useSkid((s) => s.unlock),
    resetVault = useSkid((s) => s.resetVault),
    closeSheet = useSkid((s) => s.closeSheet);
  const [pw, setPw] = useState(''),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const t = setTimeout(() => ref.current?.focus(), 300);
    return () => clearTimeout(t);
  }, []);
  const go = async () => {
    if (!pw) return;
    setBusy(true);
    if (await unlock(pw)) {
      closeSheet();
      toast('내 일정을 열었어요');
    } else {
      setErr('비밀번호가 맞지 않아요');
      setBusy(false);
    }
  };
  return (
    <>
      <h2>
        내 일정 잠금 풀기
        <Close />
      </h2>
      <div className="pwf">
        <input
          ref={ref}
          type="password"
          autoComplete="current-password"
          placeholder="잠금 비밀번호"
          maxLength={40}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void go()}
        />
      </div>
      <div className="err">{err}</div>
      <button className="add" type="button" disabled={busy} onClick={() => void go()}>
        {busy ? '여는 중…' : '열기'}
      </button>
      <TwoTap
        className="linkBtn"
        label="비밀번호를 잊었어요"
        confirm="내 일정을 모두 지우고 새로 시작 (한 번 더)"
        onConfirm={async () => {
          if (await resetVault()) {
            closeSheet();
            toast('내 일정을 지웠어요 · 새로 시작해요');
          }
        }}
      />
    </>
  );
}
