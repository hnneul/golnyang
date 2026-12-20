if(new URLSearchParams(location.search).has('capture')) document.documentElement.classList.add('capture');
const asset = name => new URL('assets/' + name, location.href).href;
const phone = document.querySelector('#phone');
const modal = document.querySelector('#modal');
const places = ['아라동 중앙로 사거리','아라동주민센터'];
// 피그마 시연 화면에 표시된 가상 할인과 지도상의 위치입니다.
const deals = [
  {id:'s01',store:'골냥스 베이크샵',category:'빵·디저트',icon:'bread',item:'소금빵',price:3000,sale:1500,end:'20:00',start:'17:00',x:40,y:-48,meters:270,address:'제주시 아라동 인다12길 15',hours:'07:30 ~ 21:00 · 월요일 휴무',word:'오늘 구운 소금빵이 조금 남았어요. 저녁 8시까지 반값으로 데려가 주세요. 따뜻하게 기다릴게요!',others:[{item:'버터 크루아상',price:4000,sale:3000,end:'19:00'},{item:'우유 식빵',price:5000,sale:4000,end:'20:00'}]},
  {id:'s05',store:'카페 모몽이',category:'카페',icon:'cup',item:'오후 아메리카노',price:4000,sale:2000,end:'17:00',start:'15:00',x:-15,y:-73,meters:285,address:'제주시 아라동 중앙로 24',hours:'09:00 ~ 20:00',word:'오후의 커피 한 잔을 가볍게 즐겨 보세요.'},
  {id:'s09',store:'비스트로 골목 아라',category:'레스토랑',icon:'pan',item:'저녁 2인 세트',price:42000,sale:29400,end:'21:00',start:'18:00',x:55,y:-155,meters:360,address:'제주시 아라동 중앙로 31',hours:'11:30 ~ 22:00',word:'저녁 2인 세트를 준비했어요. 편하게 들러 주세요.'},
  {id:'s11',store:'골목 분식',category:'분식집',icon:'pot',item:'떡볶이',price:4500,sale:3000,end:'17:00',start:'15:00',x:-75,y:-40,meters:410,address:'제주시 아라동 중앙로 18',hours:'11:00 ~ 20:00',word:'따끈한 떡볶이 먹으러 오세요!'},
  {id:'s03',store:'골냥 정육점',category:'정육점',icon:'meat',item:'흑돼지 오겹살',price:21000,sale:15750,end:'20:00',start:'16:00',x:125,y:-45,meters:495,address:'제주시 아라동 중앙로 42',hours:'09:00 ~ 21:00',word:'오늘 손질한 고기를 저렴하게 만나 보세요.'},
  {id:'s08',store:'냥냥 소품점',category:'소품가게',icon:'gift',item:'고양이 키링',price:6000,sale:4620,end:'19:00',start:'14:00',x:-90,y:22,meters:580,address:'제주시 아라동 인다길 8',hours:'11:00 ~ 20:00',word:'작고 귀여운 소품을 골라 보세요.'}
];
const pct = d => Math.round((1-d.sale/d.price)*100);
const won = n => Number(n).toLocaleString('ko-KR')+'원';
const icons = {
  down:'<path d="m5 9 7 7 7-7"/>',back:'<path d="m15 5-7 7 7 7"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 3"/>',
  paw:'<ellipse cx="5" cy="8" rx="2" ry="3"/><ellipse cx="10" cy="5" rx="2" ry="3"/><ellipse cx="15" cy="5" rx="2" ry="3"/><ellipse cx="20" cy="9" rx="2" ry="3"/><path d="M6 17c0-4 4-7 7-7s6 4 6 7c0 5-4 3-7 2-3 1-6 3-6-2Z"/>',
  location:'<path d="M12 21s-7-6.5-7-11a7 7 0 0 1 14 0c0 4.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  megaphone:'<path d="m3 10 15-6v16L3 14zM7 16l2 5h4l-2-4M21 9v6"/>',
  home:'<path d="m3 11 9-8 9 8M6 10v10h12V10M10 20v-6h4v6"/>'
};
function icon(name,size=16,fill='none') { return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`; }
const state={place:0,sort:'distance',selected:'s01',screen:'home',deal:'s01',other:-1,view:{x:0,y:0,scale:1}};
const distance = d => state.place===0 ? d.meters : Math.round(Math.hypot(d.x+70,d.y-95)*4.3);
const walk = d => Math.max(1,Math.round(distance(d)/67));
const sorted = () => [...deals].sort((a,b)=>state.sort==='distance'?distance(a)-distance(b):a.end.localeCompare(b.end));
const thumb = (d,selected=false) => `<span class="thumb"><img class="shape" src="${asset(selected?'thumb.png':'thumb_light.png')}" alt=""><img class="symbol" src="${asset('icon_'+d.icon+'.png')}" alt=""></span>`;
function mapPin(d) {
  const on=d.id===state.selected;
  return `<button class="pin ${on?'selected':''}" data-pin="${d.id}" style="left:${d.x}px;top:${d.y}px" aria-label="${d.store} ${pct(d)}% 할인">
    ${on?`<img class="spark" src="${asset('sparkle.png')}" alt="">`:''}<span class="pct">${pct(d)}%</span>
    <span class="pin-body"><img src="${asset(on?'pin_big.png':'pin.png')}" alt=""><img class="symbol" src="${asset('icon_'+d.icon+'.png')}" alt=""></span></button>`;
}
function dealCard(d,nearest) {
  return `<button class="deal" data-store="${d.id}" ${d.id===state.selected?'aria-current="true"':''}>${thumb(d,d.id===state.selected)}
    <span><span class="tags"><span class="tag">${d.category}</span>${d.id===nearest?`<span class="tag dark">${icon('paw',10,'currentColor')} 여기다냥!</span>`:''}</span>
    <span class="store-name">${d.store}</span><span class="item-name" style="display:block">${d.item}</span>
    <span class="meta"><span>${icon('paw',12,'currentColor')}도보 ${walk(d)}분</span><span>${icon('clock',12)}오늘 ${d.end}까지</span></span></span>
    <span class="price"><span class="pct">${pct(d)}%</span><strong>${won(d.sale)}</strong><del>${won(d.price)}</del></span></button>`;
}
function home() {
  const list=sorted(), nearest=[...deals].sort((a,b)=>distance(a)-distance(b))[0].id;
  phone.innerHTML=`<header class="top"><img class="logo" src="${asset('logo.png')}" alt="골냥이">
    <button class="place" data-action="location">${`<img src="${asset('loc_pin.png')}" alt="">`}${state.place?places[state.place]:'아라동 사거리'} ${icon('down',14)}</button></header>
    <section class="map" id="map" aria-label="아라동 할인 지도"><div class="world" id="world">
      <img class="base" src="${asset('guest_map.svg')}" alt="" draggable="false">
      <div class="radius" style="left:${state.place?-70:0}px;top:${state.place?95:0}px"></div>
      <div class="me" style="left:${state.place?-70:0}px;top:${state.place?95:0}px"><img src="${asset('me.png')}" alt="내 위치"></div>
      ${deals.map(mapPin).join('')}</div>
      <div class="map-actions"><button class="my-store" data-action="my-store">${icon('home',16)} 내 가게</button><button class="locate" data-action="locate">내 위치로 보기</button></div></section>
    <section class="sheet" id="sheet"><img class="handle" src="${asset('handle.png')}" alt="">
      <h1 class="sheet-title"><img class="title" src="${asset('title.png')}" alt="지금 내 근처 할인"><span class="count">${deals.length}</span><img class="end" src="${asset('title_end.png')}" alt="곳"></h1>
      <div class="tabs" role="tablist"><button role="tab" aria-selected="${state.sort==='distance'}" class="${state.sort==='distance'?'on':''}" data-sort="distance">가까운 순</button>
      <button role="tab" aria-selected="${state.sort==='ends'}" class="${state.sort==='ends'?'on':''}" data-sort="ends">마감 임박 순</button></div>
      <div class="list">${list.map(d=>dealCard(d,nearest)).join('')}</div></section>`;
  setupMap();
}
function updateMap() {
  const world=document.querySelector('#world'); if(!world)return;
  const v=state.view;
  world.style.left='50%'; world.style.top='60%';
  world.style.transform=`translate(${v.x}px,${v.y}px) scale(${v.scale})`;
  world.style.setProperty('--inverse',1/v.scale);
}
function setupMap() {
  const map=document.querySelector('#map'); if(!map)return;
  updateMap(); let drag=null;
  map.addEventListener('pointerdown',e=>{
    if(e.target.closest('button'))return;
    drag={x:e.clientX-state.view.x,y:e.clientY-state.view.y};
    map.setPointerCapture(e.pointerId);map.classList.add('dragging');
  });
  map.addEventListener('pointermove',e=>{if(!drag)return;state.view.x=e.clientX-drag.x;state.view.y=e.clientY-drag.y;updateMap();});
  const end=()=>{drag=null;map.classList.remove('dragging');};
  map.addEventListener('pointerup',end);map.addEventListener('pointercancel',end);
  map.addEventListener('wheel',e=>{e.preventDefault();state.view.scale=Math.max(.7,Math.min(3,state.view.scale*(e.deltaY<0?1.12:1/1.12)));updateMap();},{passive:false});
}
function locationSheet() {
  modal.hidden=false;
  modal.innerHTML=`<section class="location-sheet" role="dialog" aria-modal="true" aria-labelledby="location-title">
    <h2 id="location-title">어디 근처를 볼까요?</h2><p>고른 곳에서 1km 안의 할인을 보여 줘요.</p>
    ${places.map((p,i)=>`<button class="${i===state.place?'active':''}" data-place="${i}">${p}${i===state.place?'<small>지금 위치</small>':''}</button>`).join('')}
    <button class="close" data-action="close-location">닫기</button></section>`;
  modal.querySelector('h2').setAttribute('tabindex','-1');
  modal.querySelector('h2').focus();
}
function closeLocation() {modal.hidden=true;modal.innerHTML='';}
function detail() {
  const d=deals.find(x=>x.id===state.deal)||deals[0];
  const current=state.other>=0?{...d,...d.others[state.other]}:d;
  const others=state.other>=0?[d,...(d.others||[]).filter((_,i)=>i!==state.other)]:(d.others||[]);
  phone.innerHTML=`<header class="detail-top"><button class="back" data-action="home" aria-label="뒤로">${icon('back',21)}</button><h1>가게 정보</h1></header>
    <div class="detail-wrap"><div class="store-head">${thumb(d,true)}<div><h2>${d.store}</h2><span class="tag">${d.category}</span>　<span class="meta" style="display:inline-flex">${icon('paw',13,'currentColor')} 도보 ${walk(d)}분</span></div></div>
    <div class="mini-map"><img src="${asset('minimap.png')}" alt="가게 위치 지도"><span class="mini-name">${d.store}</span></div>
    <section class="detail-section offer-section"><h2>오늘의 할인</h2><div class="poster-caption"><span class="poster-brand">${icon('paw',11,'currentColor')} 골냥이</span><p><span class="tag">할인</span>　${d.store}</p></div><div class="poster"><span class="megaphone" aria-hidden="true">${icon('megaphone',17)}</span>
      <h3>오늘만 ${current.item}<br>${pct(current)===50?'반값!':pct(current)+'% 할인!'}</h3>
      <p>${d.id==='s01'&&state.other<0?'오후에 한 번 더 구웠어요. 따끈할 때 오세요!':d.word}</p><div class="poster-bottom"><div class="poster-lines">
      <span>${icon('check',15)} 12/23(수) ${current.start}~${current.end}</span><span>${icon('check',15)} ${d.address}</span>
      <span>${icon('check',15)} ${current.item}　<del>${won(current.price)}</del> <b>${won(current.sale)}</b></span></div>
      <div class="photo-box">PHOTO<b>${pct(current)}%</b></div></div></div><p class="hashtags">#아라동 #${current.item.replaceAll(' ','')} #마감할인</p></section>
    <section class="detail-section"><h2>사장님 한마디</h2><p class="quote">${d.word}</p></section>
    ${others.length?`<section class="detail-section"><h2>다른 할인도 있어요</h2><div class="others">${others.map((o,i)=>`<button class="other" data-other="${state.other<0?i:(i===0?-1:(i<=state.other?i-1:i))}"><span class="other-photo"><img src="${asset('icon_'+d.icon+'.png')}" alt=""></span><span>${o.item}</span><p><span class="tag dark">${pct(o)}%</span> ${won(o.sale)}</p><small><del>${won(o.price)}</del> · ${o.end}까지</small></button>`).join('')}</div></section>`:''}
    <section class="detail-section"><h2>가게 정보</h2><div class="info"><div class="row"><span class="key">주소</span>${d.address}</div><div class="row"><span class="key">영업시간</span>${d.hours}</div></div></section></div>
    <div class="detail-actions"><button class="btn primary" data-action="map-store">${icon('location',19)} 가게 위치 보기</button></div>`;
}
function navigate(screen,id,push=true) {
  closeLocation();state.screen=screen;
  if(screen==='detail'){state.deal=id||'s01';state.other=-1;detail();}
  else if(screen==='owner'||screen==='recommend') ownerView(screen);
  else home();
  if(push) history.pushState(null,'',screen==='detail'?'#store/'+state.deal:screen==='owner'?'#my-store':screen==='recommend'?'#recommend':'#home');
  window.scrollTo(0,0);
}
function ownerView(screen) {
  const d=deals[0];
  if(screen==='recommend') {
    phone.innerHTML=`<header class="detail-top"><button class="back" data-action="my-store" aria-label="내 가게로 돌아가기">${icon('back',21)}</button><h1>올리기 좋은 시간</h1></header>
      <div class="owner-content"><p class="owner-sub">${d.store}</p><section class="owner-ai"><span class="owner-pill">${icon('paw',13,'currentColor')} AI 추천</span><h2>오늘 오후 6시</h2><p>오후 6시~7시 사이에 올리는 것을 추천해요.</p></section>
      <h2>이렇게 판단했어요</h2><div class="owner-reasons"><p><b>카드 소비</b> 저녁 시간대 빵·디저트 결제가 늘어요.</p><p><b>날씨</b> 퇴근 시간에 따뜻한 빵을 찾기 좋은 날이에요.</p><p><b>골목 상황</b> 주변 가게의 할인 시간과 함께 살펴봤어요.</p></div></div>`;
    return;
  }
  phone.innerHTML=`<header class="detail-top"><button class="back" data-action="home" aria-label="지도로 돌아가기">${icon('back',21)}</button><h1>가게 정보</h1></header>
    <div class="detail-wrap"><div class="store-head">${thumb(d,true)}<div><h2>${d.store}</h2><span class="tag">${d.category}</span> <span class="tag dark">내 가게</span></div></div>
    <div class="mini-map"><img src="${asset('minimap.png')}" alt="가게 위치 지도"><span class="mini-name">${d.store}</span></div>
    <section class="owner-ai"><span class="owner-pill">${icon('paw',13,'currentColor')} AI 추천</span><p>오늘 언제 올릴까요?</p><h2>오늘 오후 6시</h2><p>저녁 시간대의 골목 상황을 살펴 추천했어요.</p><button class="owner-next" data-action="recommend">추천 이유 보기</button></section>
    <section class="detail-section"><h2>올린 할인</h2><div class="info"><div class="row"><span class="key">${d.item}</span>${pct(d)}% 할인 · ${won(d.sale)}</div><div class="row"><span class="key">마감</span>오늘 ${d.end}</div></div></section></div>`;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(e.target===modal){closeLocation();return;}
  if(!b)return;
  if(b.dataset.sort){state.sort=b.dataset.sort;home();return;}
  if(b.dataset.place!==undefined){state.place=Number(b.dataset.place);state.view={x:state.place?70:0,y:state.place?-95:0,scale:1};closeLocation();home();return;}
  if(b.dataset.store){navigate('detail',b.dataset.store);return;}
  if(b.dataset.pin){state.selected=b.dataset.pin;home();document.querySelector(`[data-store="${state.selected}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});return;}
  if(b.dataset.other!==undefined){state.other=Number(b.dataset.other);detail();window.scrollTo(0,0);return;}
  switch(b.dataset.action){
    case 'my-store':navigate('owner');break;
    case 'recommend':navigate('recommend');break;
    case 'location':locationSheet();break;
    case 'close-location':closeLocation();break;
    case 'locate':state.view={x:state.place?70:0,y:state.place?-95:0,scale:1};updateMap();break;
    case 'home':navigate('home');break;
    case 'map-store':state.selected=state.deal;state.view={x:0,y:0,scale:1};navigate('home');break;
  }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeLocation();});
function fromHash(){const m=location.hash.match(/^#store\/(s\d+)$/);const screen=location.hash==='#my-store'?'owner':location.hash==='#recommend'?'recommend':m&&deals.some(d=>d.id===m[1])?'detail':'home';navigate(screen,m?.[1],false);}
window.addEventListener('popstate',fromHash);
fromHash();
if(new URLSearchParams(location.search).get('capture')==='location' && state.screen==='home') locationSheet();
