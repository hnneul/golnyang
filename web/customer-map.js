"use strict";
const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const places = [
  {name:"아라동 사거리", lat:33.47445, lng:126.5456578},
  {name:"아라동주민센터", lat:33.4759, lng:126.5427}
];
let placeIndex = query.get("place")==="1" ? 1 : 0;
let radius = Math.min(5, Math.max(1, Number(query.get("radius")) || 1));
let sort = "near", stores = [], deals = [], forcedState = query.get("state"), loading = false;
let pan = {x:0,y:0};
const icons = {빵집:"bread",과일가게:"apple",정육점:"meat",마트:"cart",카페:"cup",옷가게:"shirt",타로가게:"tarot",소품가게:"gift",레스토랑:"pan",중국집:"bowl",분식집:"pot"};
function now() {
  const date = new Date(query.get("at") || (query.get("demo")==="1" ? "2026-12-23T15:00:00" : Date.now()));
  return Number.isNaN(date.getTime()) ? new Date() : date;
}
function localStamp(d) {
  const pad = n=>String(n).padStart(2,"0");
  return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes());
}
function live(d) {
  const stamp=localStamp(now()), day=stamp.slice(0,10), time=stamp.slice(11);
  const hours=(typeof d.hours==="string"?d.hours:"").match(/^(\d\d:\d\d)-(\d\d:\d\d)$/);
  const start=hours ? hours[1] : (d.hours?.start || (d.start||"").slice(11,16));
  const end=hours ? hours[2] : (d.hours?.end || (d.end||"").slice(11,16));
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
function element(tag,cls,text) {
  const e=document.createElement(tag);
  e.className=cls||"";
  if(text!=null)e.textContent=text;
  return e;
}
function drawMap(rows=[]) {
  const area=$("map"), width=area.clientWidth;
  if(!width)return;
  const scale=width*2.6/2200, p=point(places[placeIndex]);
  const world=$("mapWorld");
  world.style.width=width*2.6+"px";
  world.style.transform="translate("+(width/2-p.x*scale+pan.x)+"px,"+(area.clientHeight*.58-p.y*scale+pan.y)+"px)";
  const circle=$("mapRadius"), me=$("currentMarker");
  circle.style.left=me.style.left=p.x*scale+"px";
  circle.style.top=me.style.top=p.y*scale+"px";
  circle.style.width=800*radius*scale+"px";
  circle.style.height=800*radius*scale+"px";
  const markers=$("mapMarkers");markers.replaceChildren();
  rows.forEach(({shop,deal})=>{
    const pos=point(shop), b=element("button","map-marker");
    b.style.left=pos.x*scale+"px";b.style.top=pos.y*scale+"px";
    b.setAttribute("aria-label",shop.name+" 할인 보기");
    const img=element("img");img.src="img/ui/icon_"+(icons[shop.category]||"gift")+".png";img.alt="";
    b.append(img);b.onclick=()=>openStore(shop,deal);markers.append(b);
  });
}
function openStore(shop,deal) {
  const p=new URLSearchParams(query);
  p.set("from","customer");p.set("store",shop.id);p.set("deal",deal.id);
  p.set("walk",Math.max(1,Math.round(distance(places[placeIndex],shop)/67)));
  p.set("place",placeIndex);p.set("radius",radius);p.delete("state");
  location.href="customer-store.html?"+p;
}
function currentRows() {
  return deals.filter(live).map(deal=>({deal,shop:stores.find(s=>s.id===deal.store_id)}))
    .filter(r=>r.shop && distance(places[placeIndex],r.shop)<=radius*1000)
    .sort((a,b)=>sort==="near" ? distance(places[placeIndex],a.shop)-distance(places[placeIndex],b.shop) :
      (a.deal.hours||a.deal.end||"").localeCompare(b.deal.hours||b.deal.end||""));
}
function showState(state) {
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
  if(forcedState==="error" || forcedState==="empty"){showState(forcedState);return;}
  const rows=currentRows();
  if(!rows.length){showState("empty");return;}
  $("statePanel").hidden=true;$("listPanel").hidden=false;
  $("resultCount").textContent=rows.length;
  $("nearSort").classList.toggle("selected",sort==="near");
  $("endSort").classList.toggle("selected",sort==="end");
  const list=$("dealList");list.replaceChildren();
  rows.forEach(({shop,deal})=>{
    const b=element("button","deal-row");
    const img=element("img");img.src="img/ui/icon_"+(icons[shop.category]||"gift")+".png";img.alt="";
    const info=element("span","deal-info");
    info.append(element("strong","",deal.item),element("small","",shop.name+" · 도보 "+Math.max(1,Math.round(distance(places[placeIndex],shop)/67))+"분"));
    b.append(img,info,element("span","deal-price",Number(deal.sale_price).toLocaleString("ko-KR")+"원"));
    b.onclick=()=>openStore(shop,deal);list.append(b);
  });
  drawMap(rows);
}
async function load() {
  if(loading)return;
  loading=true;
  try {
    const response=await fetch("owner-demo.json",{cache:"no-store",signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error("load");
    const data=await response.json();
    stores=data.stores;deals=data.deals;
    try {const local=JSON.parse(sessionStorage.getItem("owner-local-deals"));if(Array.isArray(local))deals=local;}catch{}
    render();
  } catch {showState("error");}
  finally {loading=false;}
}
$("locationButton").onclick=()=>{
  document.querySelectorAll("[data-place]").forEach(b=>b.classList.toggle("active",Number(b.dataset.place)===placeIndex));
  $("locationDialog").showModal();
};
document.querySelectorAll("[data-place]").forEach(b=>b.onclick=()=>{
  placeIndex=Number(b.dataset.place);radius=1;forcedState=null;pan={x:0,y:0};
  $("locationDialog").close();render();
});
$("closeLocation").onclick=()=>$("locationDialog").close();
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
