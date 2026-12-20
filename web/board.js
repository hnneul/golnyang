/* 가게와 할인 불러오기: 지도·상세·관리 화면이 함께 씀. 주소에 demo=1이 있으면 서버 없이 예시 데이터를 씀 */
async function loadBoard() {
  const q = new URLSearchParams(location.search), demo = q.get("demo") === "1";
  const url = demo ? "owner-demo.json" : "/api/board?" + new URLSearchParams({ at: q.get("at") || "" });
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error("가게 정보를 불러오지 못했어요");
  const data = await res.json();
  if (demo) {
    try { // 예시에서 바꾼 할인은 이 탭에만 남김
      const local = JSON.parse(sessionStorage.getItem("owner-local-deals"));
      if (Array.isArray(local)) data.deals = local;
    } catch {}
  }
  return data;
}
