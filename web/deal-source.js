// 서버가 연결되어 있으면 저장된 할인을 사용하고, 정적 시연에서는 브라우저 기록을 사용합니다.
async function loadDeals(fallback) {
  let local=null, remote=null;
  try {local=JSON.parse(sessionStorage.getItem("owner-local-deals"));} catch {}
  try {
    const response=await fetch("/api/deals",{cache:"no-store"});
    if(response.ok) {
      const body=await response.json();
      if(Array.isArray(body.deals))remote=body.deals;
    }
  } catch {}
  if(!Array.isArray(local) || !local.length)return remote || fallback;
  if(!remote)return local;
  const byId=new Map(remote.map(d=>[d.id,d]));
  const baseIds=new Set(fallback.map(d=>d.id)), localIds=new Set(local.map(d=>d.id));
  return [...local.map(d=>byId.get(d.id)||d),
    ...remote.filter(d=>!baseIds.has(d.id)&&!localIds.has(d.id))];
}
