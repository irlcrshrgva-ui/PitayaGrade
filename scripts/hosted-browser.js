// Hosted browser profile. Keep authentication in this tab and data separated by account.
const pgSessionKey='pg-web-session';
const pgReadSession=()=>JSON.parse(sessionStorage.getItem(pgSessionKey)||'null');
const pgContext=pgReadSession();
const pgPrefix='pitaya-web:'+(pgContext?.id||'guest')+':';
const pitayaStorage={
 getItem(k){return k==='sync:session'?sessionStorage.getItem(pgSessionKey):localStorage.getItem(pgPrefix+k)},
 setItem(k,v){
  if(k==='sync:session'){
   if(v==='null'){sessionStorage.removeItem(pgSessionKey);location.replace('../site/cloud.html');return}
   if(JSON.parse(v).id!==pgContext?.id)throw Error('Please sign in from the account page.');
   sessionStorage.setItem(pgSessionKey,v);
  }else localStorage.setItem(pgPrefix+k,v);
 },
 removeItem(k){localStorage.removeItem(pgPrefix+k)}
};
if(pgContext)pitayaStorage.setItem('sync:owner',JSON.stringify(pgContext.id));
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('load',async()=>{
 await window.pitayaReady;
 const form=document.getElementById('cloud-form');
 if(form&&!pgContext){
  form.hidden=true;
  const a=document.createElement('a');a.href='../site/cloud.html';a.className='btn btn-primary';a.textContent='Sign in for cloud sync';
  // Guest sessions must start at the account portal. Prevent CloudSync.init from restoring the native form.
  form.replaceWith(a);
  document.getElementById('cloud-status').textContent='Guest scans stay in this browser. Sign in before scanning to save to your cloud account.';
 }
});
async function pgModel(model){
 const sources=['https://irlcrshrgva-ui.github.io/PitayaGrade/','https://raw.githubusercontent.com/irlcrshrgva-ui/PitayaGrade/0708f0826cde7a42cf70db75157de3901ff68a75/www/'];
 const key=new URL('./weights/'+model.sha256,location.href);
 const cache=await caches.open('pg-verified-v1').catch(()=>null);
 const known=await cache?.match(key);
 const verify=async bytes=>{
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')===model.sha256;
 };
 if(known){const bytes=await known.arrayBuffer();if(await verify(bytes))return new Uint8Array(bytes)}
 for(const base of sources){
  try{
   const path=base+model.modelPath;
   const urls=base===sources[1]&&path.endsWith('efficientnet-b3.onnx')?[path+'.part-01',path+'.part-02']:[path];
   const parts=await Promise.all(urls.map(async url=>{
    const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
    if(!res.ok)throw Error('Model download failed');
    return res.arrayBuffer();
   }));
   const bytes=parts.length===1?parts[0]:await new Blob(parts).arrayBuffer();
   if(!await verify(bytes))continue;
   await cache?.put(key,new Response(bytes)).catch(()=>{});
   return new Uint8Array(bytes);
  }catch(e){console.warn('Trying alternate model source',model.id)}
 }
 throw Error('Could not load the verified grading model. Check your connection and retry.');
}
