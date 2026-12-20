"use strict";
const $=id=>document.getElementById(id);
const q=new URLSearchParams(location.search);
const now=()=>{
  const d=new Date(q.get("at") || (q.get("demo")==="1"?"2026-12-23T15:00:00":Date.now()));
  return Number.isNaN(d.getTime())?new Date():d;
};
const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const money=n=>Number(n).toLocaleString("ko-KR")+"원";
const icons={빵집:"bread",과일가게:"apple",정육점:"meat",마트:"cart",카페:"cup",옷가게:"shirt",타로가게:"tarot",소품가게:"gift",레스토랑:"pan",중국집:"bowl",분식집:"pot"};
function hours(d) {
  if(d.hours && typeof d.hours==="object" && d.hours.start && d.hours.end)return [d.hours.start,d.hours.end];
  const m=(typeof d.hours==="string"?d.hours:"").match(/^(\d\d:\d\d)-(\d\d:\d\d)$/);
  return m?[m[1],m[2]]:[(d.start||"").slice(11,16),(d.end||"").slice(11,16)];
}
function live(d) {
  if(d.live!=null)return d.live; // 서버가 영업시간·휴무일까지 보고 정한 값
  const n=now(), today=day(n), time=String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0");
  const [a,b]=hours(d);
  return (d.start||"").slice(0,10)<=today && (d.end||"").slice(0,10)>=today &&
    (!d.publish_at || d.publish_at.slice(0,16)<=today+"T"+time) && a<=time && time<b;
}
function ended(d) {
  const n=now(), today=day(n), time=String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0");
  const startDay=(d.start||"").slice(0,10), endDay=(d.end||"").slice(0,10);
  return !!endDay && (today>endDay || (today>=startDay && today<=endDay && time>=hours(d)[1]));
}
function showExpired() {
  const dialog=$("expiredDialog");
  if(!dialog.open)dialog.showModal();
}
function otherDeals() {
  const p=new URLSearchParams(q);
  ["from","same","store","deal","walk","owner","focus","state"].forEach(k=>p.delete(k));
  location.href="customer-map.html?"+p;
}
$("otherDealsBtn").onclick=otherDeals;
$("expiredDialog").addEventListener("cancel",e=>{e.preventDefault();otherDeals();});
function back(focus=false) {
  if(q.get("from")==="customer"){
    const p=new URLSearchParams(q);
    ["from","same","store","deal","walk","owner","focus","state"].forEach(k=>p.delete(k));
    location.href="customer-map.html?"+p;
    return;
  }
  const p=new URLSearchParams(q), id=p.get("store");
  p.set("store",p.get("owner")||"s01");
  ["owner","deal","focus"].forEach(k=>p.delete(k));
  if(focus)p.set("focus",id);
  location.href="owner-map.html?"+p+"#map";
}
// 마이페이지는 사장님 지도에서 들어온 사장님에게만 보임 (손님은 로그인이 없음)
if(q.get("from")!=="customer" && q.has("owner")){
  $("myPage").href="owner-mypage.html?"+new URLSearchParams({store:q.get("owner")});
  $("myPage").hidden=false;
}
$("back").onclick=()=>back();$("locBtn").onclick=()=>back(true);
function add(parent,tag,cls,text) {
  const n=document.createElement(tag);n.className=cls||"";if(text!=null)n.textContent=text;parent.append(n);return n;
}
function imageIcon(s) {
  const img=document.createElement("img");img.src="img/ui/icon_"+(icons[s.category]||"gift")+".png";img.alt="";return img;
}
// 손님이 고른 위치. 지도의 places와 같은 순서 (주소의 place 번호)
const places=[{lat:33.47445,lng:126.5456578},{lat:33.4762712,lng:126.5449451}];
const distance=(a,b)=>Math.hypot((a.lat-b.lat)*110574,(a.lng-b.lng)*111320*Math.cos(a.lat*Math.PI/180));
const walkMinutes=(a,b)=>Math.max(1,Math.round(distance(a,b)/67));
function showStoreMap(store) {
  const {lat,lng}=store, zoom=17, tileSize=256;
  if(!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>85.05112878 || Math.abs(lng)>180){
    $("mapMessage").textContent="가게 위치 정보가 없어요.";return;
  }
  $("storeMap").setAttribute("aria-label",store.name+" 위치 지도");
  $("mapTiles").setAttribute("aria-label",store.name+" 주변 도로 지도");
  $("mapLink").href="https://www.openstreetmap.org/?"+new URLSearchParams({mlat:lat,mlon:lng})+"#map="+zoom+"/"+lat+"/"+lng;
  // Web Mercator 좌표. 화면에 보이는 타일만 요청하고, 핀 끝을 가게 좌표에 맞춘다.
  const size=tileSize*2**zoom, radians=lat*Math.PI/180;
  const x=(lng+180)/360*size;
  const y=(1-Math.asinh(Math.tan(radians))/Math.PI)/2*size;
  const map=$("storeMap"), width=map.clientWidth, height=map.clientHeight;
  const left=Math.floor((x-width/2)/tileSize), right=Math.floor((x+width/2)/tileSize);
  const top=Math.floor((y-height/2)/tileSize), bottom=Math.floor((y+height/2)/tileSize);
  let remaining=(right-left+1)*(bottom-top+1), failed=false;
  for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
    const img=document.createElement("img");img.alt="";img.draggable=false;
    img.style.left="calc(50% + "+(col*tileSize-x)+"px)";
    img.style.top="calc(50% + "+(row*tileSize-y)+"px)";
    img.onload=()=>{
      if(--remaining || failed)return;
      $("mapTiles").hidden=$("mapPin").hidden=$("mapName").hidden=false;
      $("mapStatus").hidden=true;
    };
    img.onerror=()=>{
      failed=true;$("mapMessage").textContent="지도를 불러오지 못했어요.";
      $("mapLink").hidden=false;
    };
    img.referrerPolicy="strict-origin-when-cross-origin";
    img.src="https://tile.openstreetmap.org/"+zoom+"/"+col+"/"+row+".png";
    $("mapTiles").append(img);
  }
}
function show(d,s) {
  const [start,end]=hours(d), n=now(), pct=Math.round((1-d.sale_price/d.price)*100);
  $("pCat").textContent=s.category;$("pStore").textContent=s.name;
  $("pHead").replaceChildren("오늘만 "+d.item,document.createElement("br"),pct===50?"반값!":pct+"% 할인!");
  $("pBody").textContent=(d.copy||d.note||s.intro||"").replace(/\s*\([^)]*시연용[^)]*\)/g,"");
  $("pPct").textContent=pct+"%";$("pItem").textContent=d.item;
  $("pWas").textContent=money(d.price);$("pNow").textContent=money(d.sale_price);
  $("pTime").textContent=(n.getMonth()+1)+"/"+n.getDate()+"("+"일월화수목금토"[n.getDay()]+") "+start+"~"+end;
  $("pAddr").textContent=s.address.replace("제주시 ","").replace(" (가상)","");
  $("pTags").textContent="#아라동 #"+d.item.replace(/\s/g,"")+" #마감할인";
  const shot=$("pPhoto").closest(".shot");
  if(d.photo){$("pPhoto").src=d.photo;$("pPhoto").alt=d.item;}
  else {shot.classList.add("placeholder");$("pPhoto").hidden=true;}
  $("promo").hidden=false;$("noDeal").hidden=true;
}
(async()=>{
  try{
    const {stores,deals}=await loadBoard(), s=stores.find(x=>x.id===q.get("store"));
    if(!s)throw new Error();
    // 손님이 지도에서 가게를 누른 횟수 (#25). 같은 가게의 다른 할인을 고른 것은 세지 않음
    if(q.get("demo")!=="1" && q.get("from")==="customer" && !q.has("same"))fetch("/api/store/"+s.id+"/view",{method:"POST"}).catch(()=>{});
    const requested=deals.find(d=>d.id===q.get("deal") && d.store_id===s.id);
    const requestedEnded=!!requested && ended(requested);
    const current=deals.filter(d=>d.store_id===s.id && live(d));
    if(q.get("demo")==="1"){
      // 시연용 할인은 각 가게의 메뉴에서 만들고 같은 상품은 중복하지 않습니다.
      const date=day(now());
      const candidates=s.id==="s01"
        ? [{name:"버터 크루아상",price:4000},{name:"우유 식빵",price:5000},...(s.menu||[])]
        : (s.menu||[]);
      candidates.forEach((m,i)=>{
        if(current.length>=3 || !m.name || !Number.isFinite(Number(m.price)) ||
          Number(m.price)<=0 || current.some(d=>d.item===m.name))return;
        const price=Number(m.price);
        const sale_price=Math.max(1,Math.round(price*(i%2===0?0.75:0.8)/100)*100);
        current.push({id:"preview-"+s.id+"-"+i,store_id:s.id,item:m.name,price,sale_price,
          start:date+"T00:00",end:date+"T23:59"});
      });
    }
    const main=current.find(d=>d.id===q.get("deal"))||current[0];
    $("storeName").textContent=$("mapName").textContent=s.name;$("storeCat").textContent=s.category;
    $("walk").textContent="도보 "+Math.max(1,Number(q.get("walk"))||1)+"분";
    $("addr").textContent=s.address;
    $("hours").textContent=s.hours.open+" ~ "+s.hours.close+(s.hours.closed_days.length?" · "+s.hours.closed_days.join(", ")+"요일 휴무":"");
    $("mapIcon").src="img/ui/icon_"+(icons[s.category]||"gift")+".png";
    showStoreMap(s);
    document.querySelector(".avatar").replaceChildren(imageIcon(s));
    $("ownerWord").textContent=s.owner_message || (q.get("demo")==="1" && s.id==="s01"
      ? "오늘 구운 소금빵이 조금 남았어요. 저녁 8시까지 반값으로 데려가 주세요. 따뜻하게 기다릴게요!"
      : s.intro ? s.intro.replace(/[.!?。]+$/,"")+". 편하게 들러 주세요!"
      : (main && main.copy) || "아직 등록된 한마디가 없어요.");
    $("noDeal").hidden=!!main;$("promo").hidden=!main;
    if(main)show(main,s);
    if(requestedEnded)showExpired();
    else if(main && !q.has("at") && q.get("demo")!=="1"){
      const checkExpiration=()=>{if(ended(main))showExpired();};
      setInterval(checkExpiration,15000);
      document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkExpiration();});
    }
    // 이 가게의 할인(거리 0)부터 가까운 가게 순으로 2개까지
    const others=current.filter(d=>d!==main).map(deal=>({deal,shop:s}))
      .concat(deals.filter(d=>d.store_id!==s.id && live(d)).map(deal=>({deal,shop:stores.find(x=>x.id===deal.store_id)})))
      .filter(o=>o.shop).sort((a,b)=>distance(s,a.shop)-distance(s,b.shop)).slice(0,2);
    $("othersHead").hidden=false;
    if(!others.length)add($("deals2"),"p","none other-empty","다른 할인은 아직 없어요.");
    others.forEach(({deal:d,shop})=>{
      const box=add($("deals2"),"div","deal2");add(box,"div","thumb").append(imageIcon(d.item==="우유 식빵" ? {category:"카페"} : shop));
      add(box,"div","d-store",shop===s?"이 가게":shop.name+" · 여기서 도보 "+walkMinutes(s,shop)+"분");
      add(box,"div","d-name",d.item);
      const price=add(box,"div","d-price");add(price,"span","pct",Math.round((1-d.sale_price/d.price)*100)+"%");
      add(price,"span","now",money(d.sale_price));
      const till=add(box,"div","till");add(till,"span","was",money(d.price));till.append(" · "+hours(d)[1]+"까지");
      box.tabIndex=0;box.setAttribute("role","button");box.onclick=()=>{
        const p=new URLSearchParams(q);p.set("deal",d.id);
        if(shop===s)p.set("same","1");
        else {p.delete("same");p.set("store",shop.id);p.set("walk",walkMinutes(places[q.get("place")==="1"?1:0],shop));}
        location.href="customer-store.html?"+p;
      };
      box.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();box.click();}};
    });
  }catch{$("ownerWord").textContent="가게 정보를 불러오지 못했어요."; $("storeName").textContent="가게 정보를 불러오지 못했어요";$("promo").hidden=true;$("othersHead").hidden=true;$("mapMessage").textContent="가게 위치 정보를 불러오지 못했어요.";}
})();
