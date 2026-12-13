// A queue per signed-in web account. Never store credentials, photos or notes here.
const scope = 'pitaya:' + pitayaUser + ':';
const pitayaStorage = {
  getItem: key => localStorage.getItem(scope + key),
  setItem: (key,value) => localStorage.setItem(scope + key,value),
  removeItem: key => localStorage.removeItem(scope + key)
};
window.addEventListener('storage', e => {
  if (e.key === scope+'pg_notifications') NotificationManager.load();
});
const auditQueue = (() => {
  const prefix=scope+'audit:';
  let sending=false;
  const snapshot=kind=>new Map((kind==='scans'?ScanStore.getScans(true):ScanStore.getRejections(true))
    .map(row=>[String(row.id),JSON.stringify(row)]));
  const previous={};
  function capture(kind,initial=false){
    try {
      const next=snapshot(kind),before=previous[kind];
      if(!initial && before){
        for(const id of new Set([...next.keys(),...before.keys()])){
          if(next.get(id)===before.get(id))continue;
          const operation=!before.has(id)?'created':!next.has(id)?'deleted':'updated';
          const eventId=crypto.randomUUID();
          localStorage.setItem(prefix+eventId,JSON.stringify({kind,operation,id,eventId,user:String(pitayaUser)}));
        }
      }
      previous[kind]=next;
    }catch{ToastManager.show('Could not save an activity event. Check device storage.','warning');}
    if(!initial)flush();
  }
  async function flush(){
    if(sending || !navigator.onLine || PitayaApp.settings.offlineMode)return;
    sending=true;
    try{
      for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
        const body=localStorage.getItem(key);
        if(!body)continue;
        const r=await fetch('/action/activity',{method:'POST',headers:{'Content-Type':'application/json','X-Pitaya':'1'},body});
        if(!r.ok)break;
        localStorage.removeItem(key);
      }
    }catch{}finally{sending=false;}
  }
  return {capture,flush};
})();
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
window.addEventListener('load', async () => {
  await window.pitayaReady;
  for(const kind of ['scans','rejections']){
    auditQueue.capture(kind,true);
    window.addEventListener('pg:'+kind+'-changed',()=>auditQueue.capture(kind));
  }
  window.addEventListener('online',auditQueue.flush);
  async function poll(){
    try {
      if(!navigator.onLine || PitayaApp.settings.offlineMode)return;
      await auditQueue.flush();
      const saved=pitayaStorage.getItem('eventCursor');
      const r=await fetch('/updates?after='+(Number(saved)||0)+'&user='+pitayaUser);
      if(r.status===401)return location.replace('/account');
      if(r.ok){
        const events=await r.json();
        for(const row of events){
          if(row.id<=Number(pitayaStorage.getItem('eventCursor')))continue;
          if(!NotificationManager.add({title:row.module+(row.status==='failed'?' · Failed':''),body:row.description}))break;
          pitayaStorage.setItem('eventCursor',row.id);
        }
      }
    }catch{}finally{setTimeout(poll,5000);}
  }
  poll();
});

