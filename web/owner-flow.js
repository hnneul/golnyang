"use strict";
const $ = id => document.getElementById(id);
const icon = (name, cls = "icon") => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", cls);
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "#i-" + name); svg.append(use); return svg;
};
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
const params = new URLSearchParams(location.search);
const demo = params.get("demo") === "1";
const dayNames = "일월화수목금토";
const dateNow = () => {
  const value = params.get("at");
  const d = value ? new Date(value) : demo ? new Date("2026-12-23T15:00:00") : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const isoDay = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
const minutes = s => Number(s.slice(0,2))*60 + Number(s.slice(3,5));
const hhmm = n => String(Math.floor(n/60)).padStart(2,"0") + ":" + String(n%60).padStart(2,"0");
const won = n => Number(n).toLocaleString("ko-KR") + "원";
const categoryIcon = s => ({빵집:"bread",과일가게:"apple",정육점:"meat",마트:"cart",카페:"cup",옷가게:"shirt",타로가게:"tarot",소품가게:"gift",레스토랑:"pan",중국집:"bowl",분식집:"pot"}[s.category] || "cat");
let stores = [], deals = [], views = null, selected = params.get("store") || "s01", result = null, requestId = 0;
let sort = "near", mapView = {scale:2.6,x:0,y:0}, mapCenter = {lat:33.47445,lng:126.5456578};
let dialogAction = null, currentView = "map";
const toast = message => {
  $("toast").textContent = message; $("toast").hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => $("toast").hidden = true, 2600);
};
const store = () => stores.find(s => s.id === selected) || stores[0];
const distance = (a,b) => Math.hypot((a.lat-b.lat)*110574,(a.lng-b.lng)*111320*Math.cos(a.lat*Math.PI/180));
const mapPoint = s => ({x:1100+(s.lng-126.5456578)*Math.cos(33.47445*Math.PI/180)*111320,y:1100-(s.lat-33.47445)*110574});
const dealDay = d => (d.start || "").slice(0,10);
function dealHours(d) {
  if(d.hours && typeof d.hours==="object" && d.hours.start && d.hours.end)return [d.hours.start,d.hours.end];
  const match = (typeof d.hours==="string"?d.hours:"").match(/^(\d\d:\d\d)-(\d\d:\d\d)$/);
  return match ? [match[1],match[2]] : [(d.start || "").slice(11,16),(d.end || "").slice(11,16)];
}
function dealStatus(d) {
  const now = dateNow(), today = isoDay(now), time = hhmm(now.getHours()*60+now.getMinutes());
  const [a,b] = dealHours(d), publish = (d.publish_at || "").slice(0,16);
  if ((d.end || "").slice(0,10) < today || ((d.end || "").slice(0,10) === today && time >= b)) return "ended";
  if ((d.start || "").slice(0,10) > today || (publish && publish > today+"T"+time) || time < a) return "reserved";
  return "live";
}
const shown = d => d.live ?? dealStatus(d)==="live"; // 지금 손님에게 보이는지 (서버 값이 있으면 그대로)
function nearby(today=isoDay(dateNow())) {
  const s = store();
  return deals.filter(d => d.store_id !== s.id && dealDay(d) <= today && (d.end || "").slice(0,10) >= today)
    .map(d => ({...d,shop:stores.find(x=>x.id===d.store_id)}))
    .filter(d => d.shop && distance(s,d.shop) <= 1000 && dealHours(d)[0] && dealHours(d)[1]);
}
function openCustomerStore(d) {
  const q=new URLSearchParams(location.search);
  q.set("owner",selected);q.set("store",d.store_id);q.set("deal",d.id);
  const shop=stores.find(s=>s.id===d.store_id);
  q.set("walk",Math.max(1,Math.round(distance(mapCenter,shop)/67)));
  q.delete("focus");
  location.href="customer-store.html?"+q;
}
function ownDeals() { return deals.filter(d => d.store_id === store().id); }
function shopImage(s) { const name=categoryIcon(s); if(name==="cat")return icon("cat"); const img=el("img","shop-icon");img.src="img/ui/icon_"+name+".png";img.alt="";return img; }
function shopIcon(s, cls) { const n = el("span",cls); n.append(shopImage(s)); return n; }
function showView(name, push = true) {
  currentView = name;
  ["map","home","detail"].forEach(n => $(n+"View").hidden = n !== name);
  if (push) {
    const q = new URLSearchParams(location.search); q.set("store", selected);
    history.pushState({view:name},"",location.pathname+"?"+q+"#"+name);
  }
  window.scrollTo(0,0);
  if (name === "map") requestAnimationFrame(renderMap);
  if (name === "home") { renderHome(); return requestRecommendation(); }
  if (name === "detail" && result) renderDetail();
}
function drawMap() {
  const area = $("mapArea"), layer = $("mapLayer"), width = area.clientWidth;
  if (!width) return;
  const scale = width*mapView.scale/2200, p = mapPoint(mapCenter);
  layer.style.width = width*mapView.scale+"px";
  layer.style.transform = "translate("+(width/2-p.x*scale+mapView.x)+"px,"+(area.clientHeight/2-p.y*scale+mapView.y)+"px)";
  layer.style.setProperty("--pin-scale",1/mapView.scale);
  layer.querySelector(".radius").style.width = (800/2200*100)+"%";
  layer.querySelector(".radius").style.left = p.x/2200*100+"%";
  layer.querySelector(".radius").style.top = p.y/2200*100+"%";
  const me = layer.querySelector(".me");
  me.style.left = p.x/2200*100+"%"; me.style.top = p.y/2200*100+"%";
}
function renderMap() {
  if (!stores.length) return;
  drawMap();
  const pins = $("mapPins"); pins.replaceChildren();
  stores.forEach(s => {
    const ds = deals.filter(d=>d.store_id===s.id && shown(d));
    if (!ds.length && s.id !== selected) return;
    const p = mapPoint(s), b = el("button","map-pin"+(s.id===selected?" is-owner":""));
    b.style.left = p.x/2200*100+"%"; b.style.top = p.y/2200*100+"%";
    b.style.transform = "translate(-50%,-100%)";
    b.setAttribute("aria-label",s.name+(s.id===selected?" 내 가게":""));
    b.append(el("span","pin-percent",s.id===selected?"내 가게":Math.round((1-ds[0].sale_price/ds[0].price)*100)+"%"));
    const face=el("span","pin-face");
    face.style.cssText="position:relative;display:grid;place-items:center;width:44px;height:43px;background:none";
    const frame=document.createElementNS("http://www.w3.org/2000/svg","svg");
    frame.setAttribute("viewBox","0 0 44 44");
    frame.setAttribute("aria-hidden","true");
    frame.style.cssText="position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none";
    const outline=document.createElementNS("http://www.w3.org/2000/svg","path");
    outline.setAttribute("d","M2 15 8 4 14 10 Q22 8 30 10 L36 4 42 15 Q43 19 43 24 V33 Q43 42 34 42 H10 Q1 42 1 33 V24 Q1 19 2 15Z");
    outline.setAttribute("fill","#fafafa");
    outline.setAttribute("stroke","#34303a");
    outline.setAttribute("stroke-width","2");
    outline.setAttribute("stroke-linejoin","round");
    frame.append(outline); face.append(frame,shopImage(s)); b.append(face);
    b.onclick=()=>{ if(s.id===selected) showView("home"); else if(ds[0]) openCustomerStore(ds[0]); };
    pins.append(b);
  });
  const live = deals.filter(d=>shown(d) && stores.some(s=>s.id===d.store_id))
    .map(d=>({...d,shop:stores.find(s=>s.id===d.store_id)}))
    .filter(d=>distance(mapCenter,d.shop)<=1000);
  live.sort((a,b)=>sort==="near"?distance(mapCenter,a.shop)-distance(mapCenter,b.shop):dealHours(a)[1].localeCompare(dealHours(b)[1]));
  $("dealCount").textContent=live.length;
  $("mapDeals").replaceChildren();
  if (!live.length) $("mapDeals").append(el("p","empty","지금 근처에 진행 중인 할인이 없어요"));
  live.forEach(d=>{
    const row=el("button","map-deal"); row.type="button";
    row.append(shopIcon(d.shop,"list-avatar"));
    const info=el("div","info");
    info.append(el("span","outline-pill",d.shop.category),el("p","",d.shop.name),el("h3","",d.item),
      el("p","","♧ 도보 "+Math.max(1,Math.round(distance(mapCenter,d.shop)/67))+"분 · 오늘 "+dealHours(d)[1]+"까지"));
    const price=el("div","price"); price.append(el("span","discount",Math.round((1-d.sale_price/d.price)*100)+"%"),el("p","",won(d.sale_price)),el("del","",won(d.price)));
    row.append(info,price); row.onclick=()=>openCustomerStore(d);
    $("mapDeals").append(row);
  });
}
function installMap() {
  let drag = null;
  $("mapArea").addEventListener("pointerdown",e=>{
    if(e.target.closest("button")) return;
    drag={x:e.clientX-mapView.x,y:e.clientY-mapView.y}; $("mapArea").setPointerCapture(e.pointerId);
    $("mapArea").classList.add("dragging");
  });
  $("mapArea").addEventListener("pointermove",e=>{
    if (!drag) return;
    const max=$("mapArea").clientWidth*mapView.scale/3;
    mapView.x=Math.max(-max,Math.min(max,e.clientX-drag.x));
    mapView.y=Math.max(-max,Math.min(max,e.clientY-drag.y)); drawMap();
  });
  const stop=()=>{drag=null;$("mapArea").classList.remove("dragging");};
  $("mapArea").addEventListener("pointerup",stop); $("mapArea").addEventListener("pointercancel",stop);
  $("mapArea").addEventListener("wheel",e=>{e.preventDefault();mapView.scale=Math.max(1.3,Math.min(5,mapView.scale*(e.deltaY<0?1.15:1/1.15)));drawMap();},{passive:false});
  $("centerMap").onclick=()=>{mapView={scale:2.6,x:0,y:0};mapCenter={lat:33.47445,lng:126.5456578};renderMap();};
  $("myStore").onclick=()=>showView("home");
  $("sortNear").onclick=()=>{sort="near";$("sortNear").classList.add("selected");$("sortEnd").classList.remove("selected");renderMap();};
  $("sortEnd").onclick=()=>{sort="end";$("sortEnd").classList.add("selected");$("sortNear").classList.remove("selected");renderMap();};
  $("placeButton").onclick=()=>openAction("위치 선택","지도를 볼 위치를 골라 주세요",[
    {name:"place",label:"위치",type:"select",options:[["cross","아라동 사거리"],["center","아라동주민센터"]]}],values=>{
      mapCenter=values.place==="center"?{lat:33.4762712,lng:126.5449451}:{lat:33.47445,lng:126.5456578};
      $("placeButton").childNodes[1].textContent=values.place==="center"?"아라동주민센터 ":"아라동 사거리 ";
      mapView={scale:2.6,x:0,y:0};drawMap();
    });
  window.addEventListener("resize",()=>{if(currentView==="map")drawMap();});
}
function renderHome() {
  const s=store(), h=s.hours;
  $("storeName").textContent=s.name; $("miniName").textContent=s.name; $("storeCategory").textContent=s.category;
  $("storeHours").textContent=h.open+" ~ "+h.close+(h.closed_days.length?" · "+h.closed_days.join(", ")+" 휴무":"");
  document.querySelector(".cat-avatar").replaceChildren(shopImage(s));
  renderViews(); renderOwnDeals();
}
function exampleViews() {
  if (views) return views;
  const base=[22,27,43,38,25,24,41,64,60,45,30,19];
  const factor=store().id==="s01"?1:0.65+(Number(store().id.slice(1))%5)*.09;
  return base.map((v,i)=>({hour:i+10,views:Math.round(v*factor)}));
}
function renderViews() {
  const data=exampleViews(), peak=Math.max(...data.map(v=>v.views));
  $("viewBars").replaceChildren();
  data.forEach(v=>{
    const col=el("div","view-col"+(v.views===peak?" on":""));
    col.append(el("b","",v.views===peak?v.views:""));
    const bar=el("div","bar");bar.style.height=v.views/peak*78+"%";col.append(bar,el("small","",v.hour));$("viewBars").append(col);
  });
  $("viewCaption").textContent="어제 손님이 우리 가게를 눌러 본 횟수 · "+data.find(v=>v.views===peak).hour+"시가 가장 많았어요";
}
function renderOwnDeals() {
  const box=$("ownerDeals"); box.replaceChildren();
  if(!ownDeals().length) {box.append(el("p","empty","아직 올린 할인이 없어요"));return;}
  ownDeals().forEach(d=>{
    const row=el("div","owner-deal"), status=dealStatus(d), hours=dealHours(d);
    row.append(shopIcon(store(),"list-avatar"));
    const desc=el("div","desc");desc.append(el("h3","",d.item));
    const p=el("p","");p.append(el("span","status-pill",({live:"올라감",reserved:"예약됨",ended:"마감"})[status]),status==="reserved"?hours[0]+" 공개":hours[1]+"까지");
    desc.append(p);row.append(desc);
    if(status!=="ended") {
      const actions=el("div","actions"), edit=el("button","","수정"), down=el("button","","내리기");
      edit.type=down.type="button";edit.setAttribute("aria-label",d.item+" 수정");down.setAttribute("aria-label",d.item+" 내리기");
      edit.onclick=()=>editDeal(d);down.onclick=()=>downDeal(d);actions.append(edit,down);row.append(actions);
    }
    box.append(row);
  });
}
async function api(url,options) {
  const res=await fetch(url,options); const body=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(typeof body.detail==="string"?body.detail:"잠시 뒤 다시 시도해 주세요");
  return body;
}
function selectedDay() {return params.get("day") || isoDay(dateNow());}
function dayLabel() {return selectedDay()===isoDay(dateNow()) ? "오늘" : selectedDay();}
function chooseRecommendationDay() {
  const next=new Date(dateNow());next.setDate(next.getDate()+1);
  openAction("추천 날짜 다시 고르기","추천받을 날짜를 골라 주세요.",
    [{name:"day",label:"추천 날짜",type:"date",value:selectedDay()>isoDay(dateNow())?selectedDay():isoDay(next)}],
    values=>{
      if(!values.day || values.day<isoDay(dateNow()))throw new Error("오늘 이후 날짜를 골라 주세요.");
      params.set("day",values.day);
      history.replaceState(history.state,"",location.pathname+"?"+params+location.hash);
      requestRecommendation();
    },"다시 추천받기");
  const input=$("dialogFields").querySelector("input");if(input)input.min=isoDay(dateNow());
}
function recQuery() {
  const q=new URLSearchParams({store:selected});
  ["day","weather","at"].forEach(k=>{if(params.get(k))q.set(k,params.get(k));});
  return q.toString();
}
function setAiState(state) {
  ["aiReady","aiWaiting","aiFailed","aiGo"].forEach(id=>$(id).hidden=true);
  if(state==="ready") {$("aiReady").hidden=false;$("aiGo").hidden=false;$("aiGo").textContent="추천 이유 보고 올리기";$("aiGo").onclick=()=>showView("detail");}
  if(state==="waiting") $("aiWaiting").hidden=false;
  if(state==="failed") {$("aiFailed").hidden=false;$("aiGo").hidden=false;$("aiGo").textContent="직접 시간 정해서 올리기";$("aiGo").onclick=()=>openPromo();}
}
function demoRecommendation() {
  const s=store(), h=s.hours, now=dateNow(), target=selectedDay();
  const selectedDate=new Date(target+"T12:00:00"), slots=[];
  if(target<isoDay(now))return {best_time:null,message:"지난 날짜는 추천할 수 없어요"};
  for(let m=0;m<1440;m+=30) {
    const t=hhmm(m), br=h.break;
    if(t>=h.open && t<h.close && (!br || t<br.start || t>=br.end) && (target>isoDay(now) || m>=now.getHours()*60+now.getMinutes())) slots.push(t);
  }
  if(h.closed_days.includes(dayNames[selectedDate.getDay()]) || !slots.length) return {best_time:null,message:"오늘은 올릴 시간이 없어요"};
  const best=slots.includes("17:00")?"17:00":slots[0];
  const close=nearby(target).find(d=>d.shop.id==="s09" && dealHours(d)[0]==="18:00") || nearby(target).find(d=>["레스토랑","중국집","분식집"].includes(d.shop.category));
  const limit=t=>{
    const m=minutes(t), br=h.break;
    return Math.min(m+120,minutes(h.close),br && m<minutes(br.start)?minutes(br.start):1440);
  };
  const extra=close && dealHours(close)[0];
  const end=extra && slots.includes(extra) && minutes(extra)>=minutes(best) && minutes(extra)<limit(best)
    ? Math.max(limit(best),limit(extra)) : limit(best);
  return {best_time:best,end_time:hhmm(end),reason:{spending:"저녁에는 18시에 음식점 결제가 가장 많아요",weather:"오늘은 맑아서 평소처럼 저녁에 손님이 많아요",
    nearby:close?"옆 "+close.shop.name+"가 "+Number(dealHours(close)[0].slice(0,2))+"시에 저녁 할인을 시작해요":"근처에 함께 진행할 할인이 없어요"},
    hourly:Array.from({length:24},(_,hour)=>({hour,score:[0,0,0,0,0,0,1,2,3,4,5,6,9,7,5,5,6,8,12,10,8,5,2,1][hour]}))};
}
async function requestRecommendation() {
  const id=++requestId, key=recQuery();result=null;setAiState("waiting");
  try {
    let cached=null;
    try {const c=JSON.parse(sessionStorage.getItem("owner-recommend"));if(c && c.key===key && Date.now()-c.time<600000 && !demo)cached=c.result;}catch{}
    if(demo && params.get("state")==="loading")return;
    if(demo && params.get("state")==="error")throw new Error("시연 오류");
    const r=demo?(await new Promise(resolve=>setTimeout(()=>resolve(demoRecommendation()),700))):(cached || await api("/api/recommend?"+key));
    if(id!==requestId) return;
    if(!r.best_time) {
      setAiState("failed");$("failureTitle").textContent="추천할 시간이 없어요";
      $("failureMessage").textContent=r.message || "다른 날짜를 골라 주세요.";
      $("aiGo").textContent="날짜 다시 고르기";$("aiGo").onclick=chooseRecommendationDay;return;
    }
    result=r;
    if(!demo)try{sessionStorage.setItem("owner-recommend",JSON.stringify({key,time:Date.now(),result:r}));}catch{}
    $("bestTime").textContent=r.best_time;$("recommendDayLabel").textContent=dayLabel();
    $("homeSpending").textContent=r.reason.spending;$("homeWeather").textContent=r.reason.weather;$("homeNearby").textContent=r.reason.nearby;
    setAiState("ready");
    if(currentView==="detail")renderDetail();
  } catch {
    if(id!==requestId)return;
    $("failureTitle").textContent="추천을 받지 못했어요";
    $("failureMessage").textContent="인터넷 연결을 확인하고 다시 열어 주세요. 시간을 직접 정해서 올릴 수도 있어요.";
    setAiState("failed");
  }
}
function rangeEnd(start) {
  if(result && result.best_time===start && result.end_time)return result.end_time;
  const h=store().hours, m=minutes(start), br=h.break;
  let end=Math.min(m+120,minutes(h.close),1439);
  if(br && m<minutes(br.start))end=Math.min(end,minutes(br.start));
  return hhmm(end);
}
function renderDetail() {
  if(!result || !result.best_time)return;
  const r=result, a=minutes(r.best_time), end=rangeEnd(r.best_time), z=minutes(end);
  $("detailStore").textContent=store().name;$("detailTime").textContent=dayLabel()+" "+r.best_time;
  $("detailRange").textContent=end+"까지 보여요";$("detailSay").textContent=r.reason.nearby;
  $("detailSpending").textContent=r.reason.spending;$("detailWeather").textContent=r.reason.weather;$("detailNearby").textContent=r.reason.nearby;
  const v=[...exampleViews()].sort((x,y)=>y.views-x.views)[0];
  $("detailViews").textContent="어제 "+v.hour+"시에 가장 많이 봤어요 · 추천에는 안 써요";
  const near=nearby(selectedDay()).sort((x,y)=>Math.abs(minutes(dealHours(x)[0])-a)-Math.abs(minutes(dealHours(y)[0])-a));
  const related=near.find(d=>minutes(dealHours(d)[0])<z && minutes(dealHours(d)[1])>a);
  $("lane").replaceChildren();
  const from=Math.min(20,Math.max(0,Math.floor(a/60))), span=Math.max(240,z-from*60);
  const pct=m=>Math.max(0,Math.min(100,(m-from*60)/span*100));
  const zone=el("div","lane-zone");zone.style.left=pct(a)+"%";zone.style.width=(pct(z)-pct(a))+"%";$("lane").append(zone);
  const candidate=related || near.find(d=>minutes(dealHours(d)[0])>=from*60 && minutes(dealHours(d)[0])<(from*60+span));
  if(candidate) {
    const other=el("div","lane-other","할인 시작　"+candidate.shop.name);
    const offset=Math.min(30,pct(minutes(dealHours(candidate)[0])));
    other.style.marginLeft=offset+"%";other.style.maxWidth=(100-offset)+"%";$("lane").append(other);
  }
  const mine=el("div","lane-mine");mine.style.marginLeft=pct(a)+"%";mine.style.width=Math.min(100-pct(a),Math.max(18,pct(z)-pct(a)))+"%";
  mine.append(icon("star","fill-icon"),document.createTextNode(store().name));$("lane").append(mine);
  for(let i=0;i<=4;i++){const tick=el("span","lane-tick",(from+span/60*i/4)+"시");tick.style.left=i*25+"%";$("lane").append(tick);}
  $("laneCaption").textContent=related?"옆 가게보다 추천 시간에 함께 방문할 수 있어요":"추천 시간에 겹치는 옆 가게 할인이 없어요";
  const cat=store().category, food=["레스토랑","중국집","분식집"].includes(cat);
  $("relationText").textContent=cat==="빵집" || food?"음식점 ↔ 빵집　· 식사 후 방문을 고려해요":cat==="카페"?"빵집 ↔ 카페　· 할인 시간을 엇갈리게 고려해요":"이 업종에 정해진 조율 관계가 없어요";
  $("paymentBars").replaceChildren();
  const all=r.hourly || [], first=Math.max(0,Math.min(12,Math.floor(a/60)-1)), values=all.filter(x=>x.hour>=first && x.hour<first+10);
  const peak=Math.max(1,...values.map(x=>x.score));
  values.forEach((x,i)=>{
    const bar=el("div","pay-bar"+(x.hour*60>=Math.floor(a/60)*60 && x.hour*60<z?" on":""));
    bar.style.height=Math.max(3,x.score/peak*75)+"px";bar.title=x.hour+"시 "+x.score;
    if(i%3===0 || i===values.length-1)bar.append(el("span","",x.hour+"시"));$("paymentBars").append(bar);
  });
}
function openAction(title,description,fields,callback,submit="확인") {
  $("dialogTitle").textContent=title;$("dialogText").textContent=description;$("dialogFields").replaceChildren();
  $("dialogError").hidden=true;$("dialogSubmit").textContent=submit;
  fields.forEach(f=>{
    const label=el("label","",f.label), input=el(f.type==="select"?"select":"input");
    input.name=f.name;
    if(f.type==="select")f.options.forEach(([v,t])=>{const o=el("option","",t);o.value=v;input.append(o);});
    else {input.type=f.type || "text";input.required=true;if(f.value)input.value=f.value;}
    label.append(input);$("dialogFields").append(label);
  });
  dialogAction=callback;$("actionDialog").showModal();
}
function saveLocal() {
  try {sessionStorage.setItem("owner-local-deals",JSON.stringify(deals));}catch{}
}
const dealUrl = d => "/api/owner/"+d.store_id+"/deals/"+d.id;
async function editDeal(d) {
  try {
    const {openDealEditor}=await import("./deal-management.js?v=2");
    openDealEditor(d,{store:store(),now:dateNow(),recommendedTime:result?.best_time || "17:00",onSave:async changed=>{
      if(demo) {Object.assign(d,changed);saveLocal();}
      else {
        await api("/api/deals/"+encodeURIComponent(d.id),{method:"PATCH",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({store_id:d.store_id,start:changed.start,end:changed.end,publish_at:changed.publish_at})});
        ({stores,deals}=await loadBoard());
      }
      renderOwnDeals();toast(demo?"할인 시간을 수정했어요":"할인 시간을 서버에 저장했어요");
    }});
  } catch {toast("할인 수정 화면을 열지 못했어요");}
}
async function downDeal(d) {
  try {
    const {confirmRemoval}=await import("./deal-management.js");
    confirmRemoval(async()=>{
      try {
        if(!demo)await api(dealUrl(d),{method:"DELETE"});
        deals=deals.filter(x=>x.id!==d.id);if(demo)saveLocal();
        renderOwnDeals();toast("할인을 내렸어요");
      } catch(e) {toast(e.message);}
    });
  } catch {toast("내리기 화면을 열지 못했어요");}
}
function openPromo() {
  const p=new URLSearchParams(location.search);
  p.set("store",selected);p.set("from",currentView);
  if(currentView==="detail" && result && result.best_time) {
    p.set("start",result.best_time);p.set("end",rangeEnd(result.best_time));
  } else {p.delete("start");p.delete("end");}
  location.href="owner-photo.html?"+p;
}
$("dialogCancel").onclick=()=>$("actionDialog").close();
$("actionForm").onsubmit=e=>{
  e.preventDefault();try {const values=Object.fromEntries(new FormData(e.currentTarget));dialogAction(values);$("actionDialog").close();}
  catch(err){$("dialogError").textContent=err.message;$("dialogError").hidden=false;}
};
$("homeBack").onclick=()=>showView("map");
$("detailBack").onclick=()=>showView("home");
$("newDeal").onclick=openPromo;$("makePromo").onclick=openPromo;
window.addEventListener("popstate",()=>{const name=location.hash.slice(1);showView(name==="home"||name==="detail"&&result?name:"map",false);});
(async()=>{
  try{
    ({stores,deals}=await loadBoard());
    if(!stores.some(s=>s.id===selected))selected=stores[0].id;
    if(!demo)views=(await api("/api/owner/"+selected+"?at="+encodeURIComponent(params.get("at")||""))).views.filter(v=>v.hour>=10 && v.hour<=21);
    const focused=stores.find(s=>s.id===params.get("focus"));if(focused)mapCenter={lat:focused.lat,lng:focused.lng};
    installMap();
    const initial=location.hash.slice(1);
    await showView(initial==="home" || initial==="detail"?"home":"map",false);
    if(initial==="detail" && result)showView("detail",false);
  }catch{toast("가게 정보를 불러오지 못했어요");}
})();
