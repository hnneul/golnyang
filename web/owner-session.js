/* Server guards direct navigation; revalidate restored pages and other tabs too. */
(() => {
  const root = document.documentElement;
  const style = document.createElement('style');
  style.textContent = 'html[data-owner-session="pending"] body { visibility: hidden; }';
  document.head.append(style);
  root.dataset.ownerSession = 'pending';
  let checking;
  async function verify() {
    if (checking) return checking;
    root.dataset.ownerSession = 'pending';
    checking = (async () => {
      try {
        const response = await fetch('/api/owner-session', {cache: 'no-store'});
        if (!response.ok) throw new Error('로그인이 필요해요');
        const session = await response.json();
        const url = new URL(location.href);
        if (url.searchParams.get('store') !== session.store_id) {
          url.searchParams.set('store', session.store_id);
          location.replace(url);
          return;
        }
        delete root.dataset.ownerSession;
      } catch {
        location.replace('index.html#owner');
      } finally {
        checking = null;
      }
    })();
    return checking;
  }
  verify();
  window.addEventListener('pageshow', verify);
  window.addEventListener('focus', verify);
  window.addEventListener('storage', event => {
    if (event.key === 'golnyang-owner-logout') verify();
  });
  window.addEventListener('pagehide', () => { root.dataset.ownerSession = 'pending'; });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') verify();
  });
  document.addEventListener('click', async event => {
    const link = event.target.closest('[data-owner-logout]');
    if (!link) return;
    event.preventDefault();
    root.dataset.ownerSession = 'pending';
    try {
      const response = await fetch('/api/logout', {method: 'POST', cache: 'no-store'});
      if (!response.ok) throw new Error('로그아웃 실패');
      try { localStorage.setItem('golnyang-owner-logout', String(Date.now())); } catch {}
      location.replace(link.href);
    } catch {
      delete root.dataset.ownerSession;
      window.alert('로그아웃하지 못했어요. 다시 눌러 주세요.');
    }
  });
})();
