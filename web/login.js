const $ = id => document.getElementById(id);
const roles = document.querySelectorAll('.role');
const form = document.querySelector('.login-form');
const browse = document.querySelector('.browse');
const submit = form.querySelector('.submit');
const notice = document.querySelector('.notice');
const password = $('password');
let owner = false;

function pickRole(role) {
  owner = role === 'owner';
  roles.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.role === role)));
  form.hidden = $('ownerLinks').hidden = !owner;
  browse.hidden = owner;
  notice.textContent = '';
}
roles.forEach(role => role.addEventListener('click', () => pickRole(role.dataset.role)));
pickRole(location.hash === '#owner' ? 'owner' : 'customer'); // 가입·로그아웃에서 돌아오면 사장님부터

const visibility = document.querySelector('.visibility');
visibility.addEventListener('click', () => {
  const showing = password.type === 'password';
  password.type = showing ? 'text' : 'password';
  visibility.setAttribute('aria-pressed', String(showing));
  visibility.setAttribute('aria-label', showing ? '비밀번호 숨기기' : '비밀번호 표시');
});

/* 사장님 로그인: 맞으면 200, 이메일·비밀번호가 틀리면 401. 그 밖의 응답은 모두 서버 문제로 안내 */
form.addEventListener('submit', async event => {
  event.preventDefault();
  notice.textContent = '';
  submit.disabled = true;
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: $('email').value.trim(), password: password.value }),
    });
    if (res.ok) {
      const query = new URLSearchParams(location.search); // 시연용 시각(at)은 그대로 넘김
      query.set('store', (await res.json()).store_id);
      location.href = 'owner-map.html?' + query;
      return;
    }
    notice.textContent = res.status === 401
      ? '이메일 또는 비밀번호가 맞지 않아요. 다시 확인해 주세요.'
      : '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
  } catch {
    notice.textContent = '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
  } finally {
    submit.disabled = false;
  }
});
$('findAccount').onclick = () => {
  notice.textContent = '시연에서는 비밀번호 찾기를 지원하지 않아요. 준비된 가게 계정으로 로그인해 주세요.';
};

/* 손님 둘러보기: 실제 GPS는 쓰지 않고 지도 화면의 시연 위치로 이동 */
$('browse').onclick = () => $('consent').showModal();
$('agree').onchange = () => { $('agreeGo').disabled = !$('agree').checked; };
$('agreeGo').onclick = () => { location.href = 'customer-map.html' + location.search; };
document.querySelector('.later').search = location.search;

/* 약관 */
const CUSTOMER_TERMS = ['service-customer', 'location-terms'];
$('openTerms').onclick = () => {
  const ids = owner ? ['service', 'privacy', 'business'] : CUSTOMER_TERMS;
  openTerms(ids, ids[0]);
};
$('openPolicy').onclick = () => openTerms(['policy'], 'policy');
$('openLocation').onclick = () => openTerms(CUSTOMER_TERMS, 'location-terms');
