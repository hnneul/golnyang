"use strict";
// 하루 중 할인 시작·마감 시각. hours는 서버가 주는 "15:00-18:00" 또는 {start,end}
function dealHours(d) {
  if(d.hours && typeof d.hours==="object" && d.hours.start && d.hours.end)return [d.hours.start,d.hours.end];
  const match=(typeof d.hours==="string"?d.hours:"").match(/^(\d\d:\d\d)-(\d\d:\d\d)$/);
  return match ? [match[1],match[2]] : [(d.start||"").slice(11,16),(d.end||"").slice(11,16)];
}
// 손님·사장님 메인 지도가 함께 쓰는 핀과 할인 카드 (모양은 deal-map.css)
const DealMap = (() => {
  const zoom=1.05; // 가장 작은 배율. 지도 그림(2200m)이 화면 폭의 1.05배라 반경 1km 원이 화면에 다 들어옴
  const start=2.7; // 처음 배율. 내 위치에서 좌우 약 350m의 핀이 잘리지 않고 보임
  const centerY=area=>(area.clientHeight-24)/2; // 아래 24px은 목록 시트가 덮음
  const clamp=(area,scale,pan)=>{ // 지도 그림 밖의 빈 곳이 보이지 않게 끌 수 있는 거리를 제한
    const size=area.clientWidth*scale, limit=(v,room)=>{const max=Math.max(0,room/2);return Math.max(-max,Math.min(max,v));};
    return {x:limit(pan.x,size-area.clientWidth),y:limit(pan.y,size-2*centerY(area))};
  };
  function gestures(area,getView,draw) { // 끌기, 두 손가락 확대, 휠 확대. getView는 {scale,x,y}를 돌려줌
    const fingers=new Map();
    const zoomBy=(view,k)=>{const next=Math.max(zoom,Math.min(5,view.scale*k)), real=next/view.scale;view.scale=next;return real;};
    const middle=()=>{ // 지도 가운데를 기준으로 한 손가락 중심과 두 손가락 사이 거리
      const [a,b=a]=[...fingers.values()], box=area.getBoundingClientRect();
      return {x:(a.x+b.x)/2-box.left-box.width/2,y:(a.y+b.y)/2-box.top-centerY(area),gap:Math.hypot(a.x-b.x,a.y-b.y)};
    };
    area.addEventListener("pointerdown",e=>{
      if(e.isPrimary)fingers.clear();
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,button:!!e.target.closest("button")});
      if(fingers.size>1)fingers.forEach(f=>f.button=false); // 핀 위에서 시작해도 두 손가락이면 확대
      fingers.forEach((f,id)=>{if(!f.button)area.setPointerCapture(id);});
      area.classList.toggle("dragging",!fingers.get(e.pointerId).button);
    });
    area.addEventListener("pointermove",e=>{
      const f=fingers.get(e.pointerId);
      if(!f || f.button)return;
      const before=middle();f.x=e.clientX;f.y=e.clientY;
      const after=middle(), view=getView(), k=zoomBy(view,before.gap&&after.gap?after.gap/before.gap:1);
      view.x=after.x-(before.x-view.x)*k;view.y=after.y-(before.y-view.y)*k;
      draw();
    });
    const end=e=>{fingers.delete(e.pointerId);if(!fingers.size)area.classList.remove("dragging");};
    area.addEventListener("pointerup",end);area.addEventListener("pointercancel",end);
    area.addEventListener("wheel",e=>{
      e.preventDefault();
      const view=getView(), k=zoomBy(view,e.deltaY<0?1.15:1/1.15);
      view.x*=k;view.y*=k;draw(); // 보고 있던 곳을 가운데에 둔 채 확대
    },{passive:false});
  }
  const icons={빵집:"bread",과일가게:"apple",정육점:"meat",마트:"cart",카페:"cup",옷가게:"shirt",타로가게:"tarot",소품가게:"gift",레스토랑:"pan",중국집:"bowl",분식집:"pot"};
  const paw='<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><ellipse cx="5" cy="8" rx="2.5" ry="3.5"/><ellipse cx="10" cy="5" rx="2.5" ry="3.5"/><ellipse cx="15" cy="5" rx="2.5" ry="3.5"/><ellipse cx="20" cy="9" rx="2.5" ry="3.5"/><path d="M6 17c0-4 4-7 7-7s6 4 6 7c0 5-4 3-7 2-3 1-6 3-6-2Z"/></svg>';
  const clock='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 3"/></svg>';
  const won=n=>Number(n).toLocaleString("ko-KR")+"원";
  const percent=d=>Math.round((1-d.sale_price/d.price)*100);
  function node(tag,cls,...children) { // 글자는 텍스트로만 넣어서 상품 이름 속 HTML이 실행되지 않음
    const e=document.createElement(tag);e.className=cls;e.append(...children);return e;
  }
  function image(name,cls) {
    const img=node("img",cls);img.src="img/ui/"+name+".png";img.alt="";img.draggable=false;return img;
  }
  function withIcon(tag,cls,svg,text) {
    const e=node(tag,cls);e.innerHTML=svg;e.append(text);return e;
  }
  const symbol=shop=>image("icon_"+(icons[shop.category]||"gift"),"symbol");
  // 한 가게에 할인이 여럿이면 핀에는 할인율이 가장 높은 것을 보여 줌
  const best=deals=>deals.reduce((a,b)=>percent(b)>percent(a)?b:a);
  function pin({shop,deal,selected,own}) {
    const label=[own&&"내 가게",deal&&percent(deal)+"%"].filter(Boolean).join(" ");
    const b=node("button","pin"+(selected?" selected":"")+(own?" own":""));
    b.type="button";b.setAttribute("aria-label",shop.name+" "+label+(deal?" 할인":""));
    if(selected)b.append(image("sparkle","spark"));
    b.append(node("span","pct",label),node("span","pin-body",image(selected?"pin_big":"pin","shape"),symbol(shop)));
    return b;
  }
  function card({shop,deal,walk,nearest,selected}) {
    const b=node("button","deal");b.type="button";b.dataset.deal=deal.id;
    if(selected)b.setAttribute("aria-current","true");
    const tags=node("span","tags",node("span","tag",shop.category));
    if(nearest)tags.append(withIcon("span","tag dark",paw,"여기다냥!"));
    b.append(
      node("span","thumb",image(selected?"thumb":"thumb_light","shape"),symbol(shop)),
      node("span","",tags,node("span","store-name",shop.name),node("span","item-name",deal.item),
        node("span","meta",withIcon("span","",paw,"도보 "+walk+"분"),withIcon("span","",clock,"오늘 "+dealHours(deal)[1]+"까지"))),
      node("span","price",node("span","pct",percent(deal)+"%"),node("strong","",won(deal.sale_price)),node("del","",won(deal.price))));
    return b;
  }
  function reveal(dealId) { // 고른 핀의 카드로 이동
    const b=document.querySelector('.deal[data-deal="'+CSS.escape(dealId)+'"]');
    if(!b)return;
    b.focus({preventScroll:true});b.scrollIntoView({block:"nearest",behavior:"smooth"});
  }
  return {zoom,start,centerY,clamp,gestures,best,pin,card,reveal};
})();

// 목록 시트 핸들: 아래로 끌거나 누르면 접혀서 지도가 커지고, 위로 끌거나 다시 누르면 펼쳐짐 (마우스·터치 모두 pointer 이벤트)
document.querySelectorAll(".sheet .handle").forEach(handle=>{
  const sheet=handle.closest(".sheet"), page=sheet.parentElement;
  let startY=null, dy=0;
  const set=down=>{
    page.classList.toggle("sheet-down",down);
    handle.setAttribute("aria-expanded",!down);handle.setAttribute("aria-label",down?"목록 펼치기":"목록 접기");
    if(down)window.scrollTo({top:0,behavior:"smooth"});
    follow();
  };
  const map=page.querySelector(".map");
  const follow=()=>{ // 지도 높이가 바뀌는 동안 매 프레임 핀 위치를 다시 계산해서 지도도 같이 부드럽게 움직임
    const until=performance.now()+450;
    const tick=()=>{window.dispatchEvent(new Event("resize"));if(performance.now()<until)requestAnimationFrame(tick);};
    requestAnimationFrame(tick);
  };
  map.addEventListener("transitionend",e=>{if(e.propertyName==="height")window.dispatchEvent(new Event("resize"));}); // 끝난 뒤 한 번 더 맞춤
  // 지도 빈 곳을 누르면(끌지 않고, 핀·버튼이 아닌 곳) 시트가 내려감
  let tap=null;
  map.addEventListener("pointerdown",e=>{tap=e.isPrimary&&!e.target.closest("button")?{x:e.clientX,y:e.clientY}:null;});
  map.addEventListener("pointerup",e=>{
    if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<6&&!page.classList.contains("sheet-down"))set(true);
    tap=null;
  });
  // 끄는 동안 시트 대신 지도 높이가 손가락을 따라가서, 지도와 시트 사이가 벌어지지 않음
  let startH=0;
  handle.addEventListener("pointerdown",e=>{startY=e.clientY;dy=0;startH=map.clientHeight;page.classList.add("sheet-dragging");handle.setPointerCapture(e.pointerId);});
  handle.addEventListener("pointermove",e=>{
    if(startY===null)return;
    dy=e.clientY-startY;
    map.style.height=Math.max(300,Math.min(innerHeight-132,startH+dy))+"px";
    window.dispatchEvent(new Event("resize")); // 핀도 같이 따라옴
  });
  const end=()=>{
    if(startY===null)return;
    startY=null;page.classList.remove("sheet-dragging");map.style.height=""; // 지금 높이에서 접힘·펼침 높이로 부드럽게 이어짐
    const down=page.classList.contains("sheet-down");
    if(Math.abs(dy)<6)set(!down);       // 누르기만 하면 접기/펼치기
    else if(dy>40)set(true);
    else if(dy<-40)set(false);
    else follow();                       // 조금만 끌었으면 원래대로 돌아감
  };
  handle.addEventListener("pointerup",end);handle.addEventListener("pointercancel",end);
  handle.addEventListener("click",e=>{if(e.detail===0)set(!page.classList.contains("sheet-down"));}); // 키보드 Enter·Space
});
