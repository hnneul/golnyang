"use strict";
const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const places = [
  {name:"아라동 사거리", lat:33.47445, lng:126.5456578},
  {name:"아라동주민센터", lat:33.4762712, lng:126.5449451}
];
let placeIndex = query.get("place")==="1" ? 1 : 0;
let radius = Math.min(5, Math.max(1, Number(query.get("radius")) || 1));
let sort = "near", stores = [], deals = [], forcedState = query.get("state"), loading = false;
let pan = {x:0,y:0};
let selectedDeal = null; // 핀에서 고른 할인. 없으면 가장 가까운 가게를 강조
function now() {
  const date = new Date(query.get("at") || (query.get("demo")==="1" ? "2026-12-23T15:00:00" : Date.now()));
  return Number.isNaN(date.getTime()) ? new Date() : date;
}
function localStamp(d) {
  const pad = n=>String(n).padStart(2,"0");
  return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes());
}
function live(d) {
  if(d.live!=null)return d.live; // 서버가 영업시간·휴무일까지 보고 정한 값
  const stamp=localStamp(now()), day=stamp.slice(0,10), time=stamp.slice(11);
  const [start,end]=dealHours(d);
  return (d.start||"").slice(0,10)<=day && (d.end||"").slice(0,10)>=day &&
    (!d.publish_at || d.publish_at.slice(0,16)<=stamp) && start<=time && time<end;
}
function distance(a,b) {
  return Math.hypot((a.lat-b.lat)*110574,(a.lng-b.lng)*111320*Math.cos(a.lat*Math.PI/180));
}
function point(p) {
  return {x:1100+(p.lng-126.5456578)*Math.cos(33.47445*Math.PI/180)*111320,
    y:1100-(p.lat-33.47445)*110574};
}
function drawMap(rows=[]) {
  const area=$("map"), width=area.clientWidth;
  if(!width)return;
  const scale=width*2.6/2200, p=point(places[placeIndex]);
  const world=$("mapWorld");
  world.style.width=width*2.6+"px";
  world.style.transform="translate("+(width/2-p.x*scale+pan.x)+"px,"+(area.clientHeight*.6-p.y*scale+pan.y)+"px)";
  const circle=$("mapRadius"), me=$("currentMarker");
  circle.style.left=me.style.left=p.x*scale+"px";
  circle.style.top=me.style.top=p.y*scale+"px";
  circle.style.width=800*radius*scale+"px";
  const markers=$("mapMarkers");markers.replaceChildren();
  if(!rows.length)return;
  const shops=new Map();
  rows.forEach(({shop,deal})=>shops.set(shop,[...(shops.get(shop)||[]),deal]));
  const chosen=selectedRow(rows);
  shops.forEach((list,shop)=>{
    const selected=shop===chosen.shop, deal=selected?chosen.deal:DealMap.best(list);
    const pos=point(shop), b=DealMap.pin({shop,deal,selected});
    b.style.left=pos.x*scale+"px";b.style.top=pos.y*scale+"px";
    b.onclick=()=>{
      if(selected){openStore(shop,deal);return;}
      selectedDeal=deal.id;render();DealMap.reveal(deal.id);
    };
    markers.append(b);
  });
}
const walkMinutes=shop=>Math.max(1,Math.round(distance(places[placeIndex],shop)/67));
const nearestShop=rows=>rows.reduce((a,b)=>distance(places[placeIndex],b.shop)<distance(places[placeIndex],a.shop)?b:a).shop;
function selectedRow(rows) {
  const row=rows.find(r=>r.deal.id===selectedDeal);
  if(row)return row;
  const shop=nearestShop(rows);
  return {shop,deal:DealMap.best(rows.filter(r=>r.shop===shop).map(r=>r.deal))};
}
function openStore(shop,deal) {
  const p=new URLSearchParams(query);
  p.set("from","customer");p.set("store",shop.id);p.set("deal",deal.id);
  p.set("walk",walkMinutes(shop));
  p.set("place",placeIndex);p.set("radius",radius);p.delete("state");
  location.href="customer-store.html?"+p;
}
function currentRows() {
  return deals.filter(live).map(deal=>({deal,shop:stores.find(s=>s.id===deal.store_id)}))
    .filter(r=>r.shop && distance(places[placeIndex],r.shop)<=radius*1000)
    .sort((a,b)=>sort==="near" ? distance(places[placeIndex],a.shop)-distance(places[placeIndex],b.shop) :
      dealHours(a.deal)[1].localeCompare(dealHours(b.deal)[1]));
}
function showState(state) {
  $("loadingPanel").hidden=true;
  $("statePanel").hidden=false;$("listPanel").hidden=true;
  const error=state==="error";
  $("stateTitle").textContent=error?"할인을 못 불러왔다냥":"근처에 오늘 할인이 없다냥";
  $("stateMessage").textContent=error?"인터넷이 끊겼거나 서버에 연결할 수 없어요.\n잠시 뒤 다시 찾아볼까요?":
    "반경 "+radius+"km 안에는 아직 올라온 할인이 없어요.\n조금만 더 멀리 찾아볼까요?";
  $("stateAction").querySelector("span").textContent=error?"다시 불러오기":radius<5?"반경 넓혀 보기":"위치 바꿔 보기";
  $("stateAction").onclick=()=>{
    if(error){forcedState=null;load();}
    else if(radius<5){radius++;pan={x:0,y:0};render();}
    else $("locationDialog").showModal();
  };
  drawMap();
}
function render() {
  $("locationName").textContent=places[placeIndex].name;
  $("loadingPanel").hidden=!loading;
  if(loading){
    $("statePanel").hidden=true;$("listPanel").hidden=true;
    drawMap();return;
  }
  if(forcedState==="error" || forcedState==="empty"){showState(forcedState);return;}
  const rows=currentRows();
  if(!rows.length){showState("empty");return;}
  $("statePanel").hidden=true;$("listPanel").hidden=false;
  $("resultCount").textContent=rows.length;
  $("nearSort").classList.toggle("selected",sort==="near");
  $("endSort").classList.toggle("selected",sort==="end");
  const list=$("dealList");list.replaceChildren();
  const nearest=nearestShop(rows), chosen=selectedRow(rows).deal;
  rows.forEach(({shop,deal})=>{
    const b=DealMap.card({shop,deal,walk:walkMinutes(shop),nearest:shop===nearest,selected:deal===chosen});
    b.onclick=()=>openStore(shop,deal);list.append(b);
  });
  drawMap(rows);
}
async function load() {
  if(loading)return;
  loading=true;
  render();
  try {
    ({stores,deals}=await loadBoard());
  } catch {
    loading=false;showState("error");return;
  }
  loading=false;
  render();
}
$("locationButton").onclick=()=>{
  document.querySelectorAll("[data-place]").forEach(b=>b.classList.toggle("active",Number(b.dataset.place)===placeIndex));
  $("locationDialog").showModal();
};
document.querySelectorAll("[data-place]").forEach(b=>b.onclick=()=>{
  placeIndex=Number(b.dataset.place);radius=1;forcedState=null;selectedDeal=null;pan={x:0,y:0};
  $("locationDialog").close();render();
});
$("closeLocation").onclick=()=>$("locationDialog").close();
$("centerMap").onclick=()=>{pan={x:0,y:0};drawMap(forcedState||$("listPanel").hidden?[]:currentRows());};
$("nearSort").onclick=()=>{sort="near";render();};
$("endSort").onclick=()=>{sort="end";render();};
let drag=null;
$("map").addEventListener("pointerdown",e=>{
  if(e.target.closest("button"))return;
  drag={x:e.clientX-pan.x,y:e.clientY-pan.y};
  $("map").setPointerCapture(e.pointerId);$("map").classList.add("dragging");
});
$("map").addEventListener("pointermove",e=>{
  if(!drag)return;
  pan={x:e.clientX-drag.x,y:e.clientY-drag.y};
  drawMap(forcedState||$("listPanel").hidden?[]:currentRows());
});
function endDrag(){drag=null;$("map").classList.remove("dragging");}
$("map").addEventListener("pointerup",endDrag);
$("map").addEventListener("pointercancel",endDrag);
window.addEventListener("resize",()=>drawMap(forcedState||$("listPanel").hidden?[]:currentRows()));
load();
