"use strict";
const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const place = {name:"아라동 사거리", lat:33.47445, lng:126.5456578};
query.delete("place"); // 이전 위치 선택 주소도 아라동 사거리로 고정
let radius = Math.min(5, Math.max(1, Number(query.get("radius")) || 1));
let sort = "near", stores = [], deals = [], forcedState = query.get("state"), loading = false;
const startView = ()=>({scale:3.3,x:0,y:0}); // 처음엔 내 주변 약 300m가 보이게 확대. 1km 전체는 축소하면 보임
let view = startView();
let selectedDeal = null; // 핀에서 고른 할인. 없으면 할인율이 가장 높은 가게를 강조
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
function placeMap() {
  const area=$("map"), width=area.clientWidth;
  if(!width)return;
  Object.assign(view,DealMap.clamp(area,view.scale,view));
  const scale=width*view.scale/2200, p=point(place);
  const world=$("mapWorld");
  world.style.width=width*view.scale+"px";
  world.style.transform="translate("+(width/2-p.x*scale+view.x)+"px,"+(DealMap.centerY(area)-p.y*scale+view.y)+"px)";
  const circle=$("mapRadius"), me=$("currentMarker");
  circle.style.left=me.style.left=p.x*scale+"px";
  circle.style.top=me.style.top=p.y*scale+"px";
  circle.style.width=2000*radius*scale+"px";
}
function drawMap(rows=[]) {
  placeMap();
  const markers=$("mapMarkers");markers.replaceChildren();
  if(!rows.length)return;
  const shops=new Map();
  rows.forEach(({shop,deal})=>shops.set(shop,[...(shops.get(shop)||[]),deal]));
  const chosen=selectedRow(rows);
  shops.forEach((list,shop)=>{
    const selected=shop===chosen.shop, deal=selected?chosen.deal:DealMap.best(list);
    const pos=point(shop), b=DealMap.pin({shop,deal,selected});
    b.style.left=pos.x/22+"%";b.style.top=pos.y/22+"%"; // 지도 한 변이 2200m
    b.onclick=()=>{
      if(selected){openStore(shop,deal);return;}
      selectedDeal=deal.id;render();DealMap.reveal(deal.id);
    };
    markers.append(b);
  });
}
const walkMinutes=shop=>Math.max(1,Math.round(distance(place,shop)/67));
// 스포트라이트(발자국 '여기다냥!')는 할인율이 가장 높은 가게에 (기존: 가장 가까운 가게)
const discountRate=d=>1-d.sale_price/d.price;
const topDiscountShop=rows=>rows.reduce((a,b)=>discountRate(b.deal)>discountRate(a.deal)?b:a).shop;
function selectedRow(rows) {
  const row=rows.find(r=>r.deal.id===selectedDeal);
  if(row)return row;
  const shop=topDiscountShop(rows);
  return {shop,deal:DealMap.best(rows.filter(r=>r.shop===shop).map(r=>r.deal))};
}
function openStore(shop,deal) {
  const p=new URLSearchParams(query);
  p.set("from","customer");p.set("store",shop.id);p.set("deal",deal.id);
  p.set("walk",walkMinutes(shop));
  p.delete("place");p.set("radius",radius);p.delete("state");
  location.href="customer-store.html?"+p;
}
function currentRows() {
  return deals.filter(live).map(deal=>({deal,shop:stores.find(s=>s.id===deal.store_id)}))
    .filter(r=>r.shop && distance(place,r.shop)<=radius*1000)
    .sort((a,b)=>sort==="near" ? distance(place,a.shop)-distance(place,b.shop) :
      dealHours(a.deal)[1].localeCompare(dealHours(b.deal)[1]));
}
function showState(state) {
  $("loadingPanel").hidden=true;
  $("statePanel").hidden=false;$("listPanel").hidden=true;
  const error=state==="error";
  $("stateTitle").textContent=error?"할인을 못 불러왔다냥":"근처에 오늘 할인이 없다냥";
  $("stateMessage").textContent=error?"인터넷이 끊겼거나 서버에 연결할 수 없어요.\n잠시 뒤 다시 찾아볼까요?":
    "반경 "+radius+"km 안에는 아직 올라온 할인이 없어요.\n"+(radius<5?"조금만 더 멀리 찾아볼까요?":"잠시 뒤 다시 찾아볼까요?");
  $("stateAction").querySelector("span").textContent=error?"다시 불러오기":radius<5?"반경 넓혀 보기":"다시 불러오기";
  $("stateAction").onclick=()=>{
    if(error || radius>=5){forcedState=null;load();}
    else if(radius<5){radius++;view=startView();render();}
  };
  drawMap();
}
function render() {
  $("locationName").textContent=place.name;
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
  const spotlight=topDiscountShop(rows), chosen=selectedRow(rows).deal;
  rows.forEach(({shop,deal})=>{
    const b=DealMap.card({shop,deal,walk:walkMinutes(shop),nearest:shop===spotlight,selected:deal===chosen});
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
$("centerMap").onclick=()=>{view=startView();placeMap();};
$("nearSort").onclick=()=>{sort="near";render();};
$("endSort").onclick=()=>{sort="end";render();};
DealMap.gestures($("map"),()=>view,placeMap);
window.addEventListener("resize",placeMap);
load();
