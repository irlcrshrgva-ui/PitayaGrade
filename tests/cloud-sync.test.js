const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const source=fs.readFileSync(require('node:path').join(__dirname,'../www/js/cloud-sync.js'),'utf8');
const records=new Map();
let lose=false;
function device(){
 const data=new Map(), fields={},listeners={};
 let rows=[];
 const sandbox={
   window:{addEventListener:(ev,f)=>listeners[ev]=f,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}},
   document:{getElementById:id=>fields[id]??={value:'test@example.test'}},
   NotificationManager:{add(){}},ScanStore:{warnings:new Set(),getScans:()=>rows,getRejections:()=>[],validScan:()=>true,saveScans:r=>rows=r},
   PitayaApp:{settings:{}},navigator:{onLine:true},crypto:require('node:crypto').webcrypto,TextEncoder,AbortSignal,setInterval(){},setTimeout,
   async fetch(url,{method,body}){
     const payload=body&&JSON.parse(body),query=new URL(url).searchParams;
     const reply=r=>({ok:true,json:async()=>structuredClone(r)});
     if(url.includes('/auth/'))return reply({access_token:'test',expires_at:1e12,user:{id:'a',email_confirmed_at:'yes',email:'test@example.test'}});
     const id=query.get('record_id')?.slice(3)||payload?.record_id;
     if(method==='GET')return reply(id?[records.get(id)]:[...records.values()]);
     if(method==='POST')assert.equal(records.has(id),false);
     if(method==='PATCH')assert.equal(query.get('revision'),'eq.'+records.get(id).revision);
     records.set(id,{...records.get(id),...payload});
     if(lose){lose=false;throw Error('offline');}
     return reply([records.get(id)]);
   }
 };
 vm.runInNewContext(source+';this.sync=CloudSync.sync;',sandbox);
 return {sandbox,fields,get rows(){return rows},set rows(v){rows=v},async start(){
   sandbox.navigator.onLine=true;await listeners.load();
   await fields['cloud-form'].onsubmit({preventDefault(){},submitter:{value:'login'}});
   await new Promise(r=>setTimeout(r,30));
 }};
}
test('offline changes, lost response, second device, update, conflict and deletion',async()=>{
 const a=device(),b=device();await a.start();
 a.sandbox.navigator.onLine=false;a.rows=[{id:1,notes:'new'}];await a.sandbox.sync();assert.equal(records.size,0);
 a.sandbox.navigator.onLine=true;lose=true;await a.sandbox.sync();await a.sandbox.sync();assert.equal(records.size,1);
 await b.start();assert.equal(b.rows[0].notes,'new');
 b.rows[0].notes='edit';await b.sandbox.sync();await a.sandbox.sync();assert.equal(a.rows[0].notes,'edit');
 b.rows[0].notes='other';a.rows[0].notes='mine';await b.sandbox.sync();await a.sandbox.sync();
 assert.match(a.fields['cloud-status'].textContent,/conflicting/);assert.equal(a.rows[0].notes,'mine');
 a.rows[0].notes='other';await a.sandbox.sync();b.rows=[];await b.sandbox.sync();assert.equal(b.rows.length,1);b.rows=[];b.sandbox.window.localStorage.setItem('sync:remove:scan:1','true');await b.sandbox.sync();await a.sandbox.sync();
 assert.equal(a.rows.length,0);assert.equal(records.get('1').payload,null);
});