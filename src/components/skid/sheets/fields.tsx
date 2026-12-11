'use client';

/** 숫자 입력칸: 입력 중에는 그대로 두고, 칸을 벗어나거나 Enter 를 누르면 저장 (원본의 change 이벤트와 같은 타이밍)
 *  value 가 밖에서 바뀌면 key 로 새로 그려서 화면 값을 맞춤 */
export function CommitInput({
  value,
  onCommit,
  ...rest
}: Omit<React.ComponentProps<'input'>, 'value' | 'defaultValue' | 'onBlur' | 'onKeyDown'> & {
  value: string;
  onCommit: (v: string) => void;
}) {
  return (
    <input
      key={value}
      defaultValue={value}
      onBlur={(e) => {
        if (e.currentTarget.value !== value) onCommit(e.currentTarget.value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      {...rest}
    />
  );
}

/** '1,234.5원' 같은 입력 → 숫자 (못 읽으면 0) */
export const num = (v: string | number) => {
  const n = parseFloat(String(v).replace(/[^\d.]/g, ''));
  return isFinite(n) ? n : 0;
};
