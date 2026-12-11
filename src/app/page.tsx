import { SkidApp } from '@/components/skid/skid-app';

/** 서버에서는 '불러오는 중' 뼈대까지 미리 그려 보내고(SSR · 정적 프리렌더),
 *  개인 링크(?u=&a=)·근무 데이터는 휴대폰마다 달라서 브라우저에서 불러옴 */
export default function Page() {
  return <SkidApp />;
}
