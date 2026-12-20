const asset = name => new URL(name, import.meta.url).href;
const money = n => Number(n).toLocaleString("ko-KR") + "원";
const timeOf = d => [String(d.getHours()).padStart(2,"0"),String(d.getMinutes()).padStart(2,"0")].join(":");
const make = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const glyph = name => {
  const s = document.createElementNS("http://www.w3.org/2000/svg","svg");
  s.setAttribute("viewBox","0 0 24 24");
  s.setAttribute("fill","none");
  s.setAttribute("stroke","currentColor");
  s.setAttribute("stroke-width","2");
  s.setAttribute("stroke-linecap","round");
  s.setAttribute("stroke-linejoin","round");
  const paths = {
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    trash:'<path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 10v8m4-8v8"/>',
    chevron:'<path d="m6 9 6 6 6-6"/>'
  };
  s.innerHTML = paths[name] || "";
  return s;
};
function image(src, cls, alt = "") {
  const i = make("img",cls); i.src=asset(src); i.alt=alt; return i;
}
function button(text, cls, fn) {
  const b=make("button",cls,text); b.type="button"; b.onclick=fn; return b;
}
function ensureStyles() {
  if (document.querySelector("link[data-deal-management]")) return;
  const l=document.createElement("link"); l.rel="stylesheet";
  l.href=asset("./deal-management.css"); l.dataset.dealManagement=""; document.head.append(l);
}
function categoryFile(category) {
  return ({"빵집":"bread","카페":"cup","정육점":"meat","과일가게":"apple","마트":"cart",
    "레스토랑":"bowl","중국집":"bowl","분식집":"pan","옷가게":"shirt","소품샵":"gift","타로":"tarot"})[category] || "bread";
}
function hours(d) {
  if(d.hours && typeof d.hours==="object" && d.hours.start && d.hours.end)return [d.hours.start,d.hours.end];
  const m=(typeof d.hours==="string"?d.hours:"").match(/^(\d\d:\d\d)-(\d\d:\d\d)$/);
  return m ? [m[1],m[2]] : [(d.start||"").slice(11,16)||"17:00",(d.end||"").slice(11,16)||"20:00"];
}
function modal() {
  const dialog=make("dialog","gm-confirm");
  const icon=make("div","gm-trash"); icon.append(glyph("trash"));
  const title=make("h2","","이 할인을 내릴까요?"); title.id="gm-remove-title";
  const desc=make("p","","손님 화면에서 바로 사라져요.");
  const actions=make("div","gm-confirm-actions");
  const cancel=button("취소","gm-outline",()=>dialog.close());
  const confirm=button("내리기","gm-dark",()=>{dialog.close();dialog.dispatchEvent(new Event("confirm"));});
  actions.append(cancel,confirm);dialog.append(icon,title,desc,actions);
  dialog.setAttribute("aria-labelledby",title.id);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  document.body.append(dialog); return dialog;
}
export function confirmRemoval(onRemove) {
  ensureStyles();
  const dialog=modal();
  dialog.addEventListener("confirm",onRemove,{once:true});
  dialog.showModal();
}
export function openDealEditor(deal, {store={}, now=new Date(), recommendedTime="17:00", onSave=()=>{}}={}) {
  ensureStyles();
  const [start,end]=hours(deal);
  const todayDate=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
  const startDay=(deal.start||"").slice(0,10) || todayDate;
  const endDay=(deal.end||"").slice(0,10) || startDay;
  const day=(deal.publish_at||"").slice(0,10) || (startDay<=todayDate && todayDate<=endDay ? todayDate : startDay);
  const originalPublish=(deal.publish_at||"").slice(11,16) || start;
  let publish=originalPublish, finish=end;
  const dialog=make("dialog","gm-editor");
  dialog.setAttribute("aria-labelledby","gm-title");
  const page=make("div","gm-page");
  const header=make("header","gm-header");
  const back=button("","gm-back",()=>dialog.close());
  back.setAttribute("aria-label","내 가게로 돌아가기");
  back.append(image("./img/recommend/back.svg",""));
  const heading=make("h1","","할인 수정"); heading.id="gm-title";
  header.append(back,heading);page.append(header);
  const previewHeading=make("div","gm-heading");
  previewHeading.append(make("h2","","손님 화면에 이렇게 올라가요"),make("span","","미리보기"));
  page.append(previewHeading);
  const preview=make("div","gm-mini");
  const avatar=make("div","gm-avatar");
  avatar.append(image("./img/ui/icon_"+categoryFile(store.category)+".png",""));
  const info=make("div","gm-info");
  const shop=make("div","gm-shop");
  shop.append(make("span","gm-category",store.category==="빵집" || !store.category ? "빵·디저트" : store.category),make("span","gm-shop-name",store.name||"골냥스 베이크샵"));
  const meta=make("div","gm-meta");
  meta.append(image("./img/recommend/paw-dark.svg","gm-paw"),make("span","","도보 4분"),glyph("clock"));
  const miniEnd=make("span","","오늘 "+finish+"까지");meta.append(miniEnd);
  info.append(shop,make("h3","",deal.item),meta);
  const price=make("div","gm-price");
  price.append(make("span","gm-discount",Math.round((1-deal.sale_price/deal.price)*100)+"%"),
    make("strong","",money(deal.sale_price)),make("del","",money(deal.price)));
  preview.append(avatar,info,price);page.append(preview);
  const ad=make("section","gm-ad");
  const adHead=make("div","gm-ad-head");
  const adLabel=make("div","");adLabel.append(make("h2","","광고 게시 미리보기"),make("p","","게시하면 손님에게 이런 형식으로 보여요."));
  adHead.append(adLabel,make("span","gm-example","예시 홍보물"));ad.append(adHead);
  const flyer=make("div","gm-flyer");
  if(deal.item==="소금빵" && deal.price===3000 && deal.sale_price===1500 && store.id==="s01") {
    flyer.append(image("./img/manage/salt-bread-preview.svg","","소금빵 반값 홍보물 예시"));
  } else {
    const poster=make("div","gm-poster");
    poster.append(make("small","",store.name||"골냥이"),make("h3","","오늘만 "+deal.item+" 할인!"),
      make("span","gm-poster-badge",Math.round((1-deal.sale_price/deal.price)*100)+"%"),
      make("strong","",money(deal.sale_price)),make("p","","오늘 "+start+"~"+finish));
    flyer.append(poster);
  }
  ad.append(flyer);page.append(ad);
  const statusTitle=make("h2","gm-section","지금 상태");page.append(statusTitle);
  const status=make("section","gm-status");
  const statusRow=make("div","gm-status-row");
  const today=day===todayDate;
  const statusLabel=make("span","gm-status-label",day+"T"+originalPublish > [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-")+"T"+timeOf(now) ? "예약됨":"올라감");
  const statusText=make("span","", "");
  statusRow.append(statusLabel,statusText);
  const timeline=make("div","gm-timeline");
  const labels=make("div","gm-timeline-labels");
  status.append(statusRow,timeline,labels);page.append(status);
  page.append(make("h2","gm-section","올라갈 시간 바꾸기"));
  const chips=make("div","gm-chips");
  const suggestions=[["지금 바로",timeOf(now)],[recommendedTime+" · AI 추천",recommendedTime],["18:00","18:00"],["19:00","19:00"]];
  const chipButtons=suggestions.map(([label,value])=>button(label,"gm-chip",()=>{publish=value;update();}));
  chips.append(...chipButtons);page.append(chips);
  const fields=make("div","gm-fields");
  function selectField(labelText) {
    const label=make("label","gm-field");
    label.append(make("span","",labelText));
    const wrap=make("div","gm-select-wrap"), select=make("select","");
    const values=new Set([publish,finish,timeOf(now)]);
    for(let m=0;m<1440;m+=15) values.add(String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"));
    [...values].filter(Boolean).sort().forEach(t=>{const o=make("option","", (today?"오늘 ":"")+t);o.value=t;select.append(o);});
    wrap.append(glyph("clock"),select,glyph("chevron"));label.append(wrap);fields.append(label);return select;
  }
  const pubSelect=selectField("공개 시각"), endSelect=selectField("마감 시각");
  pubSelect.onchange=()=>{publish=pubSelect.value;update();};
  endSelect.onchange=()=>{finish=endSelect.value;update();};
  page.append(fields);
  const hint=make("div","gm-hint");
  hint.append(image("./img/recommend/paw-dark.svg","gm-paw"),make("span","","바꾼 시간은 손님 화면과 예약 시간에 함께 반영돼요"));
  page.append(hint);
  const error=make("p","gm-error");error.setAttribute("role","alert");error.hidden=true;page.append(error);
  const save=button("수정 완료","gm-save",async()=>{
    if(publish>=finish) {error.textContent="마감 시각은 공개 시각보다 늦어야 해요.";error.hidden=false;return;}
    const changed={...deal,start:startDay+"T"+publish,end:endDay+"T"+finish,publish_at:day+"T"+publish,hours:publish+"-"+finish};
    save.disabled=true;
    try {await onSave(changed);dialog.close();}
    catch(err) {error.textContent=err.message || "수정 내용을 저장하지 못했어요.";error.hidden=false;}
    finally {save.disabled=false;}
  });
  page.append(save);dialog.append(page);
  function update() {
    error.hidden=true;
    chipButtons.forEach((b,i)=>{const active=publish===suggestions[i][1];b.classList.toggle("gm-active",active);b.setAttribute("aria-pressed",String(active));});
    function setSelect(select,value) {
      if (![...select.options].some(o=>o.value===value)) {const o=make("option","",(today?"오늘 ":"")+value);o.value=value;select.append(o);}
      select.value=value;
    }
    setSelect(pubSelect,publish);setSelect(endSelect,finish);
    miniEnd.textContent="오늘 "+finish+"까지";
    statusText.textContent=(today?"오늘 ":day+" ")+publish+"에 손님 화면에 올라가요";
    timeline.replaceChildren(make("i","gm-dot gm-first"),make("i","gm-dot gm-middle"),make("i","gm-dot gm-last"));
    labels.replaceChildren(make("span","","예약됨 · 지금"),make("span","","공개 · "+publish),make("span","","마감 · "+finish));
  }
  update();
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();
}
