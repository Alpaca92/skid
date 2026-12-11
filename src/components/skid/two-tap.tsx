'use client';

import { useEffect, useState } from 'react';

/** 한 번 누르면 확인 문구로 바뀌고, 3.5초 안에 한 번 더 누르면 실행 (지우기·취소 같은 되돌리기 어려운 동작) */
export function TwoTap({
  className,
  label,
  confirm = '한 번 더 누르면 실행',
  onConfirm,
  ...rest
}: Omit<React.ComponentProps<'button'>, 'onClick'> & {
  label: React.ReactNode;
  confirm?: string;
  onConfirm: () => void;
}) {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!ask) return;
    const t = setTimeout(() => setAsk(false), 3500);
    return () => clearTimeout(t);
  }, [ask]);
  return (
    <button
      type="button"
      {...rest}
      className={[className, ask && 'ask'].filter(Boolean).join(' ')}
      onClick={() => {
        if (!ask) return setAsk(true);
        setAsk(false);
        onConfirm();
      }}
    >
      {ask ? confirm : label}
    </button>
  );
}
