/* 발표용: 주소에 at이 없으면 현재 시각을 아래로 고정. 실제 시각으로 보려면 주소에 ?at= (빈 값)을 붙임.
   다른 스크립트가 주소의 at을 읽으므로 맨 먼저 불러야 함 */
(() => {
  const url = new URL(location.href);
  if (url.searchParams.has("at")) return;
  url.searchParams.set("at", "2026-12-23T15:30");
  history.replaceState(history.state, "", url);
})();
