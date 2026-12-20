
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
  fetch("owner-demo.json").then(response => response.json()).then(data => {
    const store = data.stores.find(item => item.id === query.get("store")) || data.stores[0];
    const set = (id, value) => { document.getElementById(id).textContent = value; };
    set("profileName", store.name);
    set("profileCategory", store.category);
    set("profileIntro", store.intro || "");
    set("profileAddress", store.address || "등록된 주소가 없어요");
    const hours = store.hours;
    set("profileHours", hours.open + " ~ " + hours.close + (hours.closed_days.length ? " · " + hours.closed_days.join(", ") + " 휴무" : ""));
    const img = document.createElement("img");
    img.src = "img/ui/icon_" + store.icon + ".png";
    img.alt = "";
    img.onerror = () => img.remove();
    document.getElementById("profileAvatar").append(img);
  }).catch(() => {
    document.getElementById("myPageStatus").textContent = "가게 정보를 불러오지 못했어요.";
  });
}

const infoDialog = document.getElementById("serviceInfoDialog");
if (infoDialog) {
  document.querySelectorAll("[data-info]").forEach(button => button.addEventListener("click", () => {
    document.getElementById("serviceInfoHeading").textContent = button.dataset.info;
    infoDialog.showModal();
  }));
  document.getElementById("serviceInfoClose").addEventListener("click", () => infoDialog.close());
}
