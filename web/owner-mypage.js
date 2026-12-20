
const query = new URLSearchParams(location.search);
const ownerButton = document.getElementById("ownerMyPage");
if (ownerButton) {
  ownerButton.href = "owner-mypage.html?" + query;
  if (query.get("section") === "deals") {
    const home = document.getElementById("homeView");
    const observer = new MutationObserver(() => {
      if (!home.hidden) {
        document.querySelector(".deals-section").scrollIntoView();
        observer.disconnect();
      }
    });
    observer.observe(home, {attributes:true, attributeFilter:["hidden"]});
  }
}
if (document.getElementById("profileName")) {
  const backQuery = new URLSearchParams(query);
  backQuery.delete("section");
  const homeUrl = () => "owner-map.html?" + backQuery + "#home";
  document.getElementById("myPageBack").href = homeUrl();
  document.getElementById("myStoreLink").href = homeUrl();
  const dealsQuery = new URLSearchParams(backQuery);
  dealsQuery.set("section", "deals");
  document.getElementById("myDealsLink").href = "owner-map.html?" + dealsQuery + "#home";
  loadBoard().then(data => {
    const store = data.stores.find(item => item.id === query.get("store")) || data.stores[0];
    const set = (id, value) => { document.getElementById(id).textContent = value; };
    set("profileName", store.name);
    set("profileCategory", store.category);
    set("profileIntro", store.intro || "");
    set("profileAddress", store.address || "등록된 주소가 없어요");
    const hours = store.hours;
    set("profileHours", hours.open + " ~ " + hours.close + (hours.closed_days.length ? " · " + hours.closed_days.join(", ") + " 휴무" : ""));
    const img = document.createElement("img");
    // stores.json의 icon 값(fruit, coffee 등)은 이미지 파일 이름과 달라서 다른 화면처럼 업종으로 고름
    img.src = "img/ui/icon_" + ({빵집:"bread",과일가게:"apple",정육점:"meat",마트:"cart",카페:"cup",옷가게:"shirt",타로가게:"tarot",소품가게:"gift",레스토랑:"pan",중국집:"bowl",분식집:"pot"}[store.category] || "gift") + ".png";
    img.alt = "";
    img.onerror = () => img.remove();
    document.getElementById("profileAvatar").append(img);
  }).catch(() => {
    document.getElementById("myPageStatus").textContent = "가게 정보를 불러오지 못했어요.";
  });
}

document.querySelectorAll("[data-terms]").forEach(button => button.addEventListener("click", () => {
  const ids = button.dataset.terms.split(" ");
  openTerms(ids, ids[0]);
}));
