const welcome = document.querySelector('.welcome');
const welcomeFrame = document.querySelector('.welcome-frame');

function fitWelcome() {
  welcome.style.setProperty('--welcome-scale', welcomeFrame.getBoundingClientRect().width / 390);
}
fitWelcome();
new ResizeObserver(fitWelcome).observe(welcomeFrame);

Promise.all([...welcome.querySelectorAll('img')].map(image => image.decode().catch(() => {})))
  .then(() => welcome.classList.add('is-ready'));

document.querySelector('.welcome-start').addEventListener('click', () => {
  sessionStorage.setItem('welcomed', '1');
});
