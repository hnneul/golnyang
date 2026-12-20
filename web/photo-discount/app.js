if (new URLSearchParams(location.search).has('capture')) document.documentElement.classList.add('capture');
const screens = [
  ['upload','3-1 사진 올리기'], ['loading','3-2 사진 읽는 중'], ['failed','3-3 사진 읽기 실패'],
  ['edit','3-4 확인·수정'], ['preview','3-5 홍보글']
];
const app = document.querySelector('#app');
const picker = document.querySelector('#file');
const dialog = document.querySelector('#dialog');
const root = new URL('.', location.href);
const asset = name => new URL('assets/' + name, root).href;
const icons = {
  back:'<path d="m15 5-7 7 7 7"/>', down:'<path d="m5 8 7 8 7-8Z" fill="currentColor" stroke="none"/>',
  camera:'<path d="M3 8h5l2-3h4l2 3h5v12H3Z"/><circle cx="12" cy="14" r="4"/>',
  paw:'<ellipse cx="5" cy="8" rx="2" ry="3"/><ellipse cx="10" cy="5" rx="2" ry="3"/><ellipse cx="15" cy="5" rx="2" ry="3"/><ellipse cx="20" cy="9" rx="2" ry="3"/><path d="M6 17c0-4 4-7 7-7s6 4 6 7c0 5-4 3-7 2-3 1-6 3-6-2Z"/>',
  check:'<path d="m4 12 5 5L20 6"/>', plus:'<path d="M12 4v16M4 12h16"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 3"/>',
  bread:'<path d="M3 16c0-6 4-10 10-10 5 0 8 4 8 9 0 3-4 4-9 4s-9 0-9-3Z"/><path d="m8 8 2 4m3-6 2 5"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3"/>'
};
function icon(name, size=18, fill='none') {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => Number(n || 0).toLocaleString('ko-KR');
const discount = item => Number(item.original)>0 && Number(item.sale)>0 && Number(item.sale)<Number(item.original)
  ? Math.round((1-Number(item.sale)/Number(item.original))*100) : 0;
function localDate(hour) {
  const d = new Date(); d.setHours(hour,0,0,0);
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
const state = {
  screen:'upload', store:'골냥스 베이크샵', image:'',
  items:[{name:'소금빵',original:3000,sale:1500}], start:localDate(17), end:localDate(20), timer:null
};
function displayTime(value) {
  if (!value) return '시간 선택';
  const [day,time] = value.split('T');
  const today = localDate(0).split('T')[0];
  return (day === today ? '오늘' : day.slice(5).replace('-','/')) + ' ' + time;
}
function showDialog(title, message) {
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('p').textContent = message;
  if (!dialog.open) dialog.showModal();
}
document.querySelector('#dialog-close').onclick = () => dialog.close();
function go(screen, push=true) {
  if (!screens.some(s => s[0] === screen)) screen='upload';
  clearTimeout(state.timer);
  state.screen=screen;
  if (push) history.pushState(null,'','#'+screen);
  render(); window.scrollTo(0,0);
}
function header(step) {
  return `<header><div class="top">
    <button class="back" data-action="back" aria-label="뒤로">${icon('back',21)}</button>
    <span class="badge">사장님</span>
    <label class="store"><select id="store" aria-label="가게 선택">
      ${['골냥스 베이크샵','비스트로 골목 아라','아라 과일가게'].map(s=>`<option ${s===state.store?'selected':''}>${s}</option>`).join('')}
    </select>${icon('down',16)}</label>
  </div><div class="steps" aria-label="진행 단계">
    ${['사진','확인·수정','홍보글'].map((s,i)=>`${i?`<i class="line ${i<step?'done':''}"></i>`:''}<span class="step ${i+1===step?'current':i+1<step?'done':''}"><b>${i+1}</b>${s}</span>`).join('')}
  </div></header>`;
}
function tips(extra='tips') {
  return `<section class="card ${extra}"><h2 class="card-title">${extra==='tips'?icon('paw',18,'currentColor'):''}이렇게 찍으면 잘 읽어요</h2>
    ${['상품과 가격표가 함께 보이게','너무 어둡지 않게'].map(t=>`<p class="tip"><span class="check">${icon('check',15)}</span>${t}</p>`).join('')}</section>`;
}
function upload() {
  return `${header(1)}<h1>사진 한 장만 올려 주세요</h1>
    <p class="sub">AI가 상품과 가격을 읽어서<br>홍보글까지 만들어 드려요.</p>
    <button class="upload" data-action="pick" id="drop-zone">
      <span class="camera">${icon('camera',39)}<span class="paw">${icon('paw',16,'currentColor')}</span></span>
      <strong>상품 사진 올리기</strong><small>마감 할인할 상품을 찍어서 올려 주세요<br>(jpg·png, 5MB까지)</small>
    </button>${tips()}
    <div class="actions"><button class="btn primary" disabled>사진을 올리면 다음 단계로 넘어가요</button></div>`;
}
function loading() {
  return `${header(1)}<h1>사진을 읽고 있어요</h1><p class="sub">상품 이름과 가격을 찾는 중이에요.</p>
    <img class="cat loading" src="${asset('cat-loading.png')}" alt="카메라를 든 골냥이">
    <section class="card raised progress">
      <p class="progress-row complete"><b>${icon('check',16)}</b>사진 올리기</p>
      <p class="progress-row active"><b>●</b>상품과 가격 읽기</p>
      <p class="progress-row"><b></b>확인 화면 준비</p>
    </section><div class="actions"><button class="btn" data-action="cancel">취소하기</button></div>`;
}
function failed() {
  return `${header(1)}<h1>가격표를 읽지 못했어요</h1><p class="sub">다시 찍거나 직접 입력해 주세요.</p>
    <img class="cat failed" src="${asset('cat-failed.png')}" alt="고개를 갸웃하는 골냥이">
    ${tips('failure-tips raised')}
    <div class="actions"><button class="btn primary" data-action="pick">사진 다시 올리기</button>
      <button class="btn" data-action="manual">직접 입력하기</button></div>`;
}
function itemCard(item,i) {
  return `<section class="card raised item-card" data-item="${i}">
    <label class="field">상품명<input data-field="name" value="${escapeText(item.name)}" placeholder="상품명"></label>
    <div class="prices">
      ${[['original','원래 가격'],['sale','할인 가격']].map(([key,label])=>`<label class="field price-wrap">${label}<input type="text" inputmode="numeric" data-field="${key}" value="${item[key] ? money(item[key]) : ''}"><span class="won">원</span></label>`).join('')}
      <div class="field">할인율<div class="percent">${discount(item)}%</div></div>
    </div>${state.items.length>1?`<button class="text-btn" data-action="remove" data-index="${i}">상품 삭제</button>`:''}
  </section>`;
}
function edit() {
  return `${header(2)}<h1>상품과 할인을 확인해주세요.</h1>
    <p class="sub">틀린 곳은 고치고, 할인 가격과 기간을 정해 주세요.</p>
    <div class="photo-row"><div class="thumb">${state.image?`<img src="${state.image}" alt="올린 사진">`:icon('bread',32)}</div>
      <div class="photo-label"><small>올린 사진</small><button class="text-btn" data-action="pick">다른 사진 올리기</button></div>
      <span class="pill">${icon('check',15)} 읽기 완료</span></div>
    <div id="items">${state.items.map(itemCard).join('')}</div>
    <button class="btn add" data-action="add">${icon('plus',18)} 상품 직접 추가</button>
    <section class="card raised period"><h2 class="card-title">할인 기간</h2>
      <div class="period-fields">${[['start','시작'],['end','마감']].map(([key,label])=>`<label class="time"><small>${label}</small><span data-time-label="${key}">${displayTime(state[key])}</span><input type="datetime-local" data-time="${key}" value="${state[key]}" aria-label="${label} 시각"></label>`).join('')}</div>
      <p class="hint">${icon('clock',15)} AI가 추천한 시간이 시작 시간에 들어갔어요</p></section>
    <div class="tone"><span>다정하고 따뜻한</span>${escapeText(state.store)} 말투로 홍보글을 써요</div>
    <div class="actions"><button class="btn primary" data-action="promo">홍보글 만들기</button></div>`;
}
function copyText() {
  return `오늘 구운 ${state.items[0]?.name || '상품'}이 조금 남았어요. ${displayTime(state.end)}까지 ${discount(state.items[0]||{})}% 할인해요. 따뜻하게 기다릴게요!`;
}
function preview() {
  const item=state.items[0] || {name:'상품',original:0,sale:0};
  return `<div class="preview">${header(3)}<h1>이렇게 올라가요</h1>
    <p class="sub">손님들이 골냥이 앱에서 이렇게 보게 돼요.</p>
    <p class="preview-label">${icon('eye',18)} 손님 화면 미리보기</p>
    <section class="card raised deal-mini"><div class="thumb">${state.image?`<img src="${state.image}" alt="상품 사진">`:icon('bread',34)}</div>
      <div class="deal-info"><span class="tag">베이커리</span><p>${escapeText(state.store)}</p><p>${escapeText(item.name)}</p><small>🐾 도보 4분　${icon('clock',13)} ${escapeText(displayTime(state.end))}까지</small></div>
      <div class="deal-price"><span class="tag">${discount(item)}%</span><p>${money(item.sale)}원</p><del>${money(item.original)}원</del></div></section>
    <section class="card raised"><div class="copy-head"><h2 class="card-title">AI가 쓴 홍보 문구</h2><span class="tag">다정하고 따뜻한</span></div>
      <p class="copy-text">${escapeText(copyText())}</p><button class="btn copy-btn" data-action="copy">${icon('copy',17)} 문구 복사</button></section>
    <section class="card raised"><h2 class="card-title">광고 게시 미리보기</h2><p class="sub">게시하면 손님에게 이런 형식으로 보여요.</p>
      <div class="ad"><span class="tag">예시 홍보물</span><div class="poster"><p>${icon('paw',15)} ${escapeText(state.store)}</p>
      <h2>오늘만 ${escapeText(item.name)}<br>${discount(item)===50?'반값!':discount(item)+'% 할인!'}</h2><p>${escapeText(copyText())}</p>
      <div class="poster-list"><p>● ${escapeText(displayTime(state.start))}~${escapeText(displayTime(state.end))}</p>
      <p>● ${escapeText(item.name)}　${money(item.sale)}원</p></div></div></div></section>
    <div class="actions"><small>${escapeText(displayTime(state.start))}이 되면 근처 손님 화면에 보여요</small>
      <button class="btn primary" data-action="reserve">${escapeText(displayTime(state.start))}에 예약하기</button></div></div>`;
}
function render() {
  app.className='phone screen-'+state.screen;
  app.innerHTML=({upload,loading,failed,edit,preview}[state.screen])();
  const drop=document.querySelector('#drop-zone');
  if(drop) {
    drop.ondragover=e=>{e.preventDefault();};
    drop.ondrop=e=>{e.preventDefault(); if(e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);};
  }
}
function readFile(file) {
  if(!['image/jpeg','image/png'].includes(file.type) || file.size>5*1024*1024) { go('failed'); return; }
  const reader=new FileReader();
  reader.onload=()=>{
    state.image=reader.result;
    state.items=[{name:'소금빵',original:3000,sale:1500}];
    go('loading');
    state.timer=setTimeout(()=>go('edit'),1800);
  };
  reader.onerror=()=>go('failed');
  reader.readAsDataURL(file);
}
picker.onchange=()=>{if(picker.files[0]) readFile(picker.files[0]); picker.value='';};
document.addEventListener('click', async e=>{
  const button=e.target.closest('[data-action]'); if(!button) return;
  switch(button.dataset.action) {
    case 'pick': picker.click(); break;
    case 'cancel': go('upload'); break;
    case 'back': go(({upload:'upload',loading:'upload',failed:'upload',edit:'upload',preview:'edit'})[state.screen]); break;
    case 'manual': state.items=[{name:'',original:'',sale:''}]; go('edit'); break;
    case 'add': state.items.push({name:'',original:'',sale:''}); render(); break;
    case 'remove': state.items.splice(Number(button.dataset.index),1); render(); break;
    case 'promo':
      if(state.items.some(i=>!i.name.trim() || !discount(i))) {showDialog('상품을 확인해 주세요','상품명과 원래 가격보다 낮은 할인 가격을 입력해 주세요.');break;}
      if(!state.start || !state.end || state.start>=state.end) {showDialog('할인 기간을 확인해 주세요','마감 시각은 시작 시각보다 늦어야 해요.');break;}
      go('preview'); break;
    case 'copy':
      try { await navigator.clipboard.writeText(copyText()); showDialog('복사했어요','홍보 문구를 복사했어요.'); }
      catch { showDialog('홍보 문구',copyText()); } break;
    case 'reserve': showDialog('예약 미리보기',`${displayTime(state.start)}에 공개할 예정이에요. 현재 화면은 시연용이며 실제 예약은 저장하지 않아요.`); break;
  }
});
app.addEventListener('input',e=>{
  const el=e.target;
  if(el.id==='store') state.store=el.value;
  if(el.dataset.time) {
    state[el.dataset.time]=el.value;
    app.querySelector(`[data-time-label="${el.dataset.time}"]`).textContent=displayTime(el.value);
  }
  if(el.dataset.field) {
    const card=el.closest('[data-item]'); const item=state.items[Number(card.dataset.item)];
    if(el.dataset.field==='name') item.name=el.value;
    else {
      const digits=el.value.replace(/\D/g,'');
      item[el.dataset.field]=digits ? Number(digits) : '';
      el.value=digits ? money(digits) : '';
    }
    card.querySelector('.percent').textContent=discount(item)+'%';
  }
});
window.addEventListener('popstate',()=>go(location.hash.slice(1),false));
go(location.hash.slice(1)||'upload',false);
