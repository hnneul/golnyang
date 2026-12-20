"use strict";
const $=id=>document.getElementById(id);
const q=new URLSearchParams(location.search), demo=q.get("demo")==="1";
let stores=[], selected=q.get("store")||"s01", file=null, image="", stage=1, sequence=0, items=[], publishedCount=0;
const panels=["uploadPage","readingPage","failedPage","confirmPage","copyPage","reservedPage","reserveFailedPage"];
const store=()=>stores.find(s=>s.id===selected)||stores[0];
const money=n=>Number(n).toLocaleString("ko-KR")+"원";
function show(id,n) {
  panels.forEach(p=>$(p).hidden=p!==id);stage=n;
  document.querySelectorAll(".step").forEach((s,i)=>{s.classList.toggle("active",i+1===n);s.classList.toggle("done",i+1<n);});
  document.querySelectorAll(".steps i").forEach((s,i)=>s.classList.toggle("done",i+1<n));
  window.scrollTo(0,0);
}
function chosenDay() {
  const d=new Date(q.get("at") || (demo?"2026-12-23T15:00:00":Date.now()));
  const today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  return q.get("day") || today;
}
function chosenDayLabel() {
  const d=new Date(q.get("at") || (demo?"2026-12-23T15:00:00":Date.now()));
  const today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  return chosenDay()===today?"오늘":chosenDay();
}
function home(afterPublish=false, deals=false) {
  const p=new URLSearchParams(q);p.set("store",selected);
  ["start","end","from","section"].forEach(k=>p.delete(k));
  if(deals)p.set("section","deals");
  location.href="owner-map.html?"+p+"#"+(!afterPublish && q.get("from")==="detail"?"detail":"home");
}
$("back").onclick=()=>{
  if(!$("reservedPage").hidden){home(true);return;}
  if(!$("reserveFailedPage").hidden){show("copyPage",3);return;}
  if(!$("readingPage").hidden){sequence++;show("uploadPage",1);return;}
  if(publishedCount && !$("copyPage").hidden){show("copyPage",3);return;}
  if(stage===3){show("confirmPage",2);return;}
  if(stage===2 || !$("failedPage").hidden){show("uploadPage",1);return;}
  home();
};
function choose(f) {
  if(!f)return;
  if(!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>5*1024*1024) {
    file=null;$("fileLabel").textContent="jpg, png, webp 사진을 5MB 이하로 골라 주세요";$("readPhoto").disabled=true;return;
  }
  publishedCount=0;file=f;$("fileLabel").textContent=f.name;$("readPhoto").disabled=false;$("readPhoto").textContent="사진을 읽고 다음으로";
}
$("file").onchange=()=>choose($("file").files[0]);
["dragenter","dragover"].forEach(k=>$("drop").addEventListener(k,e=>{e.preventDefault();$("drop").classList.add("over");}));
["dragleave","drop"].forEach(k=>$("drop").addEventListener(k,e=>{e.preventDefault();$("drop").classList.remove("over");}));
$("drop").addEventListener("drop",e=>choose(e.dataTransfer.files[0]));
// Vercel은 요청이 4.5MB까지라 긴 변을 1600px로 줄여 보낸다
async function readFile(f) {
  const img=await createImageBitmap(f),k=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement("canvas");
  c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
  return c.toDataURL("image/jpeg",.85);
}
async function api(url,body) {
  const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(typeof data.detail==="string"?data.detail:"연결하지 못했어요");return data;
}
$("readPhoto").onclick=async()=>{
  if(!file)return;
  const token=++sequence;show("readingPage",1);
  try{
    image=await readFile(file);
    const data=demo ? await new Promise(resolve=>setTimeout(()=>resolve({items:[{name:"소금빵",original_price:3000,sale_price:1500}]}),650)) : await api("/api/photo",{image});
    if(token!==sequence)return;
    if(!data.items || !data.items.length)throw new Error("상품 없음");
    items=data.items.map(x=>({name:x.name||"",original_price:x.original_price||"",sale_price:x.sale_price||""}));
    confirm();
  }catch{if(token===sequence)show("failedPage",1);}
};
$("cancelRead").onclick=()=>{sequence++;show("uploadPage",1);};
$("retryPhoto").onclick=()=>{show("uploadPage",1);$("file").click();};
$("manual").onclick=()=>{publishedCount=0;items=[{name:"",original_price:"",sale_price:""}];confirm();};
$("reshoot").onclick=()=>{show("uploadPage",1);$("file").click();};
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function field(parent,label,key,type,item) {
  const l=node("label","",label),input=node("input");input.type=type;input.value=item[key]||"";input.required=true;
  if(type==="number"){input.min="1";input.step="1";}
  input.oninput=()=>{item[key]=input.value;updatePct();};l.append(input);parent.append(l);
}
function updatePct() {
  document.querySelectorAll(".percent").forEach((p,i)=>{
    const a=Number(items[i].original_price),b=Number(items[i].sale_price);
    p.textContent=a>b&&b>0?Math.round((1-b/a)*100)+"%":"—";
  });
}
function drawItems() {
  $("items").replaceChildren();
  items.forEach((item,i)=>{
    const card=node("div","panel item-card");field(card,"상품명","name","text",item);
    const prices=node("div","price-fields");field(prices,"원래 가격","original_price","number",item);field(prices,"할인 가격","sale_price","number",item);
    const pct=node("span","percent");prices.append(pct);card.append(prices);
    if(items.length>1){const b=node("button","text-button","이 상품 빼기");b.onclick=()=>{items.splice(i,1);drawItems();};card.append(b);}
    $("items").append(card);
  });updatePct();
}
function confirm() {
  show("confirmPage",2);drawItems();$("confirmError").hidden=true;
  $("preview").src=image||"img/ui/icon_bread.png";
  const now=new Date(q.get("at") || Date.now()), next=String(Math.min(23,now.getHours()+1)).padStart(2,"0")+":00";
  const s=store(), start=q.get("start")||next;
  const toMinutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
  const toClock=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
  let limit=Math.min(toMinutes(start)+120,toMinutes(s.hours.close));
  const pause=s.hours.break;
  if(pause && start<pause.start)limit=Math.min(limit,toMinutes(pause.start));
  $("start").value=start;$("end").value=q.get("end")||(limit>toMinutes(start)?toClock(limit):s.hours.close);
  $("timeHint").textContent=q.get("start") && q.get("end")
    ? "◷　AI 추천 "+start+"~"+q.get("end")+" · 시작·마감 시간을 직접 바꿀 수 있어요."
    : "◷　시작·마감 시간을 직접 바꿀 수 있어요.";
  if($("end").value<=start)$("end").value="23:59";
  $("toneText").textContent=s.name+" 말투로 홍보글을 써요";
}
$("addItem").onclick=()=>{if(items.length<10){items.push({name:"",original_price:"",sale_price:""});drawItems();}};
function valid() {
  return items.length && items.every(x=>x.name.trim()&&Number(x.original_price)>Number(x.sale_price)&&Number(x.sale_price)>0)
    && $("start").value && $("end").value && $("start").value<$("end").value;
}
$("makeCopy").onclick=async()=>{
  if(!valid()){$("confirmError").textContent="상품명, 가격, 할인 기간을 확인해 주세요.";$("confirmError").hidden=false;return;}
  $("confirmError").hidden=true;$("copyError").hidden=true;$("makeCopy").disabled=true;
  const s=store(),start=$("start").value,end=$("end").value;
  let copy="";
  try{
    if(demo)copy="오늘 구운 "+items[0].name+"이 조금 남았어요. "+end+"까지 "+money(items[0].sale_price)+"에 데려가 주세요!";
    else {const r=await api("/api/promo",{store_id:s.id,items:items.map(x=>({name:x.name,original_price:Number(x.original_price),sale_price:Number(x.sale_price)})),period:{start,end}});copy=r.copy;}
  }catch{copy="";$("copyError").textContent="홍보 문구를 받지 못했어요. 직접 작성해 주세요.";$("copyError").hidden=false;}
  $("copyText").value=copy;
  $("publishHint").textContent=start+"이 되면 근처 손님 화면에 보여요";$("publish").textContent=chosenDayLabel()+" "+start+"에 예약하기";
  show("copyPage",3);drawPreview();$("makeCopy").disabled=false;
};
function drawPreview() {
  const x=items[0];
  renderDealPromo($("copyPreview"),store(),{item:x.name,price:Number(x.original_price),sale_price:Number(x.sale_price),copy:$("copyText").value,photo:image},
    new Date(chosenDay()+"T00:00"),[$("start").value,$("end").value]);
}
$("copyText").onchange=drawPreview;
$("copyButton").onclick=async()=>{try{await navigator.clipboard.writeText($("copyText").value);$("copyButton").textContent="복사했어요";}catch{$("copyText").focus();$("copyText").select();}};
let publishing=false;
function showReservation(start,end) {
  $("resultStore").textContent=store().name;
  $("resultItems").textContent=items.map(i=>i.name).join(", ");
  $("resultStart").textContent=chosenDayLabel()+" "+start;
  $("resultEnd").textContent=chosenDayLabel()+" "+end;
  show("reservedPage",3);
}
$("viewReservations").onclick=()=>home(true,true);
$("newReservation").onclick=()=>{
  sequence++;publishedCount=0;file=null;image="";items=[];
  $("file").value="";$("fileLabel").textContent="상품 사진 올리기";
  $("readPhoto").disabled=true;$("readPhoto").textContent="사진을 올리면 다음 단계로 넘어가요";
  $("copyError").hidden=true;show("uploadPage",1);
};
$("retryReservation").onclick=()=>$("publish").click();
$("reviewReservation").onclick=()=>show("copyPage",3);
$("publish").onclick=async()=>{
  if(publishing)return;
  const start=$("start").value,end=$("end").value,copy=$("copyText").value;
  if(!copy.trim()){$("copyError").textContent="홍보 문구를 입력해 주세요.";$("copyError").hidden=false;return;}
  publishing=true;$("publish").disabled=true;
  try{
    const all=demo?(await loadBoard()).deals:[];
    const day=chosenDay();
    for(const item of items.slice(publishedCount)){
      const payload={store_id:selected,item:item.name,price:Number(item.original_price),sale_price:Number(item.sale_price),hours:{start,end},publish_at:start,day,copy,photo:image};
      if(!demo) await api("/api/deals",payload);
      else {
        const d={...payload,id:"local-"+Date.now()+"-"+all.length,start:day+"T"+start,end:day+"T"+end,publish_at:day+"T"+start};
        all.push(d);
        sessionStorage.setItem("owner-local-deals",JSON.stringify(all));
      }
      publishedCount++;
    }
    showReservation(start,end);
  }catch(err){
    const partial=publishedCount ? "일부 상품은 예약됐어요. 남은 상품을 다시 예약해 주세요. " : "";
    $("reserveFailureMessage").textContent=partial+(err instanceof TypeError ? "예약을 저장하지 못했어요. 잠시 후 다시 시도해 주세요." : err.message||"잠시 후 다시 시도해 주세요.");
    show("reserveFailedPage",3);
  }finally{publishing=false;$("publish").disabled=false;}
};
(async()=>{
  try{
    stores=(await loadBoard()).stores;
    if(!stores.some(s=>s.id===selected))selected=stores[0].id;
    stores.forEach(s=>{const o=node("option","",s.name);o.value=s.id;$("storeSelect").append(o);});
    $("storeSelect").value=selected;
    $("storeSelect").onchange=()=>{publishedCount=0;selected=$("storeSelect").value;items=[];file=null;image="";$("file").value="";$("fileLabel").textContent="상품 사진 올리기";$("readPhoto").disabled=true;show("uploadPage",1);};
  }catch{$("fileLabel").textContent="가게 정보를 불러오지 못했어요";$("readPhoto").disabled=true;}
})();
