
const roles = document.querySelectorAll('.role');
const submit = document.querySelector('.submit');
const notice = document.querySelector('.notice');
roles.forEach(role => role.addEventListener('click', () => {
  roles.forEach(item => item.setAttribute('aria-pressed', String(item === role)));
  submit.textContent = role.dataset.role === 'owner' ? '사장님으로 로그인' : '손님으로 로그인';
  notice.textContent = '';
}));
const visibility = document.querySelector('.visibility');
const password = document.querySelector('#password');
visibility.addEventListener('click', () => {
  const showing = password.type === 'password';
  password.type = showing ? 'text' : 'password';
  visibility.setAttribute('aria-pressed', String(showing));
  visibility.setAttribute('aria-label', showing ? '비밀번호 숨기기' : '비밀번호 표시');
});
document.querySelector('.login-form').addEventListener('submit', event => {
  event.preventDefault();
  notice.textContent = '로그인 화면 시안이에요. 로그인 기능은 아직 연결되지 않았어요.';
});
document.querySelectorAll('[data-message]').forEach(button => button.addEventListener('click', () => {
  notice.textContent = button.dataset.message;
}));
