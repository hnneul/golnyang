/* 약관 창: 로그인과 사장님 가입 화면이 함께 씀 */
document.body.insertAdjacentHTML("beforeend", `
  <dialog class="terms" id="terms" aria-label="약관">
    <header>이용약관</header>
    <nav></nav>
    <div class="docs" tabindex="0">
      <article id="service" data-tab="이용약관">
        <h2>서비스 이용약관</h2>
        <p>골냥이의 이용 방법과 서비스 범위를 안내해요.</p>
        <h3>1. 서비스 이용</h3>
        <p>손님은 로그인 없이 근처 할인과 가게 정보를 둘러볼 수 있어요.<br />사장님은 가게 계정으로 로그인해 할인 정보를 등록해요.</p>
        <h3>2. 할인 정보</h3>
        <p>할인 가격과 기간, 수량은 가게가 올린 정보를 기준으로 해요.<br />방문 전 상세 내용을 확인해 주세요.</p>
        <h3>3. 이용 시 지켜 주세요</h3>
        <p>다른 사람의 계정을 사용하거나<br />사실과 다른 할인 정보를 올리지 않아요.</p>
        <h3>4. 시연 범위</h3>
        <p>현재 화면은 시연용이에요. 가게 로그인은 준비된 계정을 사용하고, 실제 사업자 승인과 알림은 진행하지 않아요.</p>
      </article>
      <article id="privacy" data-tab="개인정보">
        <h2>개인정보 수집·이용</h2>
        <p>어떤 정보가 어떤 목적으로 쓰이는지 확인해요.</p>
        <h3>수집 항목</h3>
        <p>사장님 가입 화면에서는 대표자 이름, 휴대폰 번호, 이메일, 비밀번호를 입력해요.</p>
        <h3>이용 목적</h3>
        <p>계정 구분과 로그인, 가게 등록 신청자 확인을 위한 항목이에요.</p>
        <h3>동의 선택</h3>
        <p>필수 항목과 선택 항목은 구분해요. 선택 소식 수신에 동의하지 않아도 기본 이용 흐름은 계속할 수 있어요.</p>
        <h3>견본 안내</h3>
        <p>실제 수집 여부, 보유 기간과 처리 방법은 운영 정책에 맞춰 확정할 항목이에요. 시연에는 실제 개인정보를 입력하지 않아요.</p>
      </article>
      <article id="business" data-tab="사업자 정보">
        <h2>사업자 정보 확인·보관</h2>
        <p>가게 등록 신청을 위해 확인하는 정보를 안내해요.</p>
        <h3>확인할 정보</h3>
        <p>사업자등록번호, 사업자등록증에 기재된 상호·대표자·주소를 확인하는 흐름이에요.</p>
        <h3>이용 목적</h3>
        <p>신청한 가게와 사업자 정보가 일치하는지 확인하고 가게 등록을 검토하기 위한 항목이에요.</p>
        <h3>시연에서의 처리</h3>
        <p>등록번호 조회와 등록증 검토는 화면 예시로 보여 줘요. 실제 기관 조회나 승인 처리는 하지 않아요.</p>
        <h3>견본 안내</h3>
        <p>보관 기간, 접근 권한과 파기 방법은 실제 운영 정책에 맞춰 확정할 항목이에요.</p>
      </article>
      <article id="location-terms" data-tab="위치기반">
        <h2>위치기반 서비스 이용약관</h2>
        <p>위치를 이용해 가까운 할인을 찾는 방법을 안내해요.</p>
        <h3>위치를 쓰는 목적</h3>
        <p>현재 위치를 기준으로 반경 1km 안의 할인 가게를 찾는 데 사용해요.</p>
        <h3>위치 이용 선택</h3>
        <p>둘러보기를 시작하거나 내 위치로 보기를 누를 때 동의 여부를 정해요. 다음에 하기를 누르면 기존 기준 위치로 계속 볼 수 있어요.</p>
        <h3>위치 저장</h3>
        <p>이 화면의 시연 흐름에서는 실제 GPS를 요청하거나 위치 기록을 저장하지 않아요.</p>
        <h3>시연 기준 위치</h3>
        <p>시연에서는 미리 정해 둔 위치를 사용해요. 실제 기기 위치와 다를 수 있어요.</p>
      </article>
      <article id="policy">
        <h2>개인정보처리방침</h2>
        <p>서비스의 개인정보 처리 내용을 살펴보는 공개 문서예요.</p>
        <h3>계정과 가게 정보</h3>
        <p>사장님 계정 정보와 가게 등록 정보의 처리 범위를 안내하는 문서예요.</p>
        <h3>손님 둘러보기</h3>
        <p>손님은 가입 없이 둘러볼 수 있어서 이름이나 연락처를 받지 않아요.</p>
        <h3>위치 이용</h3>
        <p>내 위치로 보기의 목적과 이용 선택은 위치기반 서비스 안내에서 따로 확인할 수 있어요.</p>
        <h3>시연용 견본</h3>
        <p>처리 주체, 보유 기간, 위탁·제공 여부, 문의처는 실제 운영 정책 확정 후 작성할 항목이에요. 이 견본은 서비스의 확정된 처리방침이 아니에요.</p>
      </article>
    </div>
    <form method="dialog"><button class="main-btn big-btn">확인</button></form>
  </dialog>
`);

/* ---------- 약관: ids는 탭으로 함께 보여줄 문서, current는 지금 보는 문서 ---------- */
function openTerms(ids, current) {
  const terms = document.getElementById("terms"), nav = terms.querySelector("nav"), docs = terms.querySelector(".docs");
  nav.hidden = terms.querySelector("header").hidden = ids.length === 1;
  nav.replaceChildren(...ids.map((id) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = document.getElementById(id).dataset.tab;
    if (id === current) b.ariaCurrent = "true";
    b.onclick = () => { openTerms(ids, id); nav.querySelector("[aria-current]").focus(); };
    return b;
  }));
  for (const doc of docs.children) doc.hidden = doc.id !== current;
  if (!terms.open) terms.showModal();
  docs.scrollTop = 0;
}
