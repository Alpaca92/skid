export function BadLink() {
  return (
    <div className="card pin">
      <h2>SKID 근무표</h2>
      <p>본인 전용 링크로 들어와 주세요</p>
      <div className="empty" style={{ textAlign: 'left', lineHeight: 1.6 }}>
        사무실 대시보드의 <b>근무조</b> 창에서 내 이름의 QR을 휴대폰 카메라로 찍으면 열려요.
        <br />
        예전에 받은 링크라면 팀 비밀번호가 바뀌었을 수 있어요. 새 QR을 받아 주세요.
      </div>
    </div>
  );
}
