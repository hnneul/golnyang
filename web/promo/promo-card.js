/* 홍보 카드: 4종 템플릿 중 하나를 골라 iframe으로 띄우고 데이터를 채운다.
   손님 '오늘의 할인'과 사장님 '광고 게시 미리보기'에서 함께 쓴다.

   renderPromoCard(container, data, opts)
     container : 카드를 넣을 요소 (가로폭에 맞춰 자동 축소)
     data      : {store_name, store_category, headline, body, item, price,
                  sale_price, discount, period, address_short, tags, photo}
     opts.template : 'insta_A'|'B'|'C'|'D' 로 고정 (없으면 랜덤)
     opts.seed     : 같은 값이면 늘 같은 템플릿 (할인별 고정용)
*/
(function () {
  var TEMPLATES = ["insta_A", "insta_B", "insta_C", "insta_D"];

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
    ifr.src = "promo/" + pick + ".html";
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
        ifr.style.transform = "scale(" + s + ")";
      });
      container._promoRO.observe(container);
    }
    return pick;
  };
})();
