// Hosted mode keeps each account's device preferences and records separate.
const scope = 'pitaya:' + pitayaUser + ':';
const pitayaStorage = {
  getItem: key => localStorage.getItem(scope + key),
  setItem: (key,value) => localStorage.setItem(scope + key,value),
  removeItem: key => localStorage.removeItem(scope + key)
};
window.addEventListener('storage', e => {
  if (e.key === scope+'pg_notifications') NotificationManager.load();
});
for (const kind of ['scans','rejections']) {
  window.addEventListener('pg:'+kind+'-changed', async () => {
    try {
      const r = await fetch('/action/activity',{method:'POST',headers:{'Content-Type':'application/json','X-Pitaya':'1'},body:JSON.stringify({kind,user:String(pitayaUser)})});
      if (!r.ok) throw Error();
    } catch { ToastManager.show('Activity could not be logged.', 'warning'); }
  });
}
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
window.addEventListener('load', async function poll() {
  try {
    const cursor = Number(pitayaStorage.getItem('eventCursor') || 0);
    const r = await fetch('/updates?after='+cursor+'&user='+pitayaUser);
    if (r.status === 401) return location.replace('/account');
    if (r.ok) for (const row of await r.json()) {
      if (row.id > cursor && cursor && !NotificationManager.add({title:'Activity',body:row.description})) break;
      pitayaStorage.setItem('eventCursor',row.id);
    }
  } catch { /* Retry on the next interval after a lost connection. */ } finally { setTimeout(poll,5000); }
});
