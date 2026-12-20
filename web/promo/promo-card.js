/* 홍보 카드: 3종 템플릿 중 하나를 골라 iframe으로 띄우고 데이터를 채운다.
   손님 '오늘의 할인', 사장님 '홍보글'과 '광고 게시 미리보기'에서 함께 쓴다.
   할인은 renderDealPromo로 그린다 (맨 아래).

   renderPromoCard(container, data, opts)
     container : 카드를 넣을 요소 (가로폭에 맞춰 자동 축소)
     data      : {store_name, store_category, headline, body, item, price,
                  sale_price, discount, period, address_short, tags, photo}
     opts.template : 'insta_A'|'B'|'C' 로 고정 (없으면 랜덤)
     opts.seed     : 같은 값이면 늘 같은 템플릿 (할인별 고정용)
*/
(function () {
  var TEMPLATES = ["insta_A", "insta_B", "insta_C"]; // insta_D는 가격 칸이 없어서 뺌

  function hash(s) { s = String(s); var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

  window.pickPromoTemplate = function (seed) {
    var i = seed != null ? hash(seed) % TEMPLATES.length : Math.floor(Math.random() * TEMPLATES.length);
    return TEMPLATES[i];
  };

  window.renderPromoCard = function (container, data, opts) {
    opts = opts || {};
    var pick = opts.template || window.pickPromoTemplate(opts.seed);
    var scale = container.clientWidth / 1080;
    container.style.height = Math.round(1350 * scale) + "px";
    container.style.overflow = "hidden";
    container.innerHTML = "";

    var ifr = document.createElement("iframe");
    ifr.src = "promo/" + pick + ".html?v=2";
    ifr.setAttribute("scrolling", "no");
    ifr.setAttribute("tabindex", "-1");
    ifr.style.cssText =
      "width:1080px;height:1350px;border:0;display:block;" +
      "transform:scale(" + scale + ");transform-origin:top left";
    ifr.addEventListener("load", function () {
      try { ifr.contentWindow.fillSlots(data || {}); } catch (e) {}
    });
    container.appendChild(ifr);

    // 가로폭이 바뀌면(회전 등) 다시 맞춤
    if (window.ResizeObserver && !container._promoRO) {
      container._promoRO = new ResizeObserver(function () {
        var s = container.clientWidth / 1080;
        container.style.height = Math.round(1350 * s) + "px";
        container.firstChild.style.transform = "scale(" + s + ")"; // 다시 그리면 iframe이 바뀜
      });
      container._promoRO.observe(container);
    }
    return pick;
  };

  // 할인 하나를 카드로 그린다. container는 먼저 보이게 해 둘 것(가로폭을 잼). day는 Date, times는 ["15:00","18:00"]
  window.renderDealPromo = function (container, s, d, day, times) {
    var pct = Math.round((1 - d.sale_price / d.price) * 100);
    var won = function (n) { return Number(n).toLocaleString("ko-KR") + "원"; };
    // 할인에 올린 사진이 없으면 메뉴 사진, 그것도 없으면 가게 사진
    var photo = d.photo || ((s.menu || []).find(function (m) { return m.name === d.item; }) || {}).photo || s.photo;
    return window.renderPromoCard(container, {
      store_category: s.category, store_name: s.name,
      photo: photo ? new URL(photo, location.href).href : "", // 카드는 promo/ 안에서 열리므로 전체 주소로
      headline: "오늘만 " + d.item + " " + (pct === 50 ? "반값!" : pct + "% 할인!"),
      body: (d.copy || d.note || s.intro || "").replace(/\s*\([^)]*시연용[^)]*\)/g, ""),
      discount: pct + "%", item: d.item, price: won(d.price), sale_price: won(d.sale_price),
      period: (day.getMonth() + 1) + "/" + day.getDate() + "(" + "일월화수목금토"[day.getDay()] + ") " + times[0] + "~" + times[1],
      address_short: (s.address || "").replace("제주시 ", "").replace(" (가상)", ""),
      tags: "#아라동 #" + d.item.replace(/\s/g, "") + " #마감할인"
    }, { seed: s.id + d.item + d.sale_price }); // 할인 번호는 저장해야 생기므로, 미리보기 때도 아는 값으로 디자인을 고름
  };
})();
