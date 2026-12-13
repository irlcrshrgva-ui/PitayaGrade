/* Runs on the existing Settings screen. Devices retain records when disconnected. */
const CloudSync = (() => {
  const url = 'https://eoyavrafpumtefbzcnlm.supabase.co';
  const apikey = 'sb_publishable_kane19b8UoMmsIzUjxSkOA_9T1wfwoV';
  const store = () => typeof pitayaStorage === 'undefined' ? window.localStorage : pitayaStorage;
  const get = k => JSON.parse(k==='session' && typeof pitayaUser!=='undefined' ? sessionStorage.getItem('cloud:'+pitayaUser) : store().getItem('sync:'+k) || 'null');
  const put = (k,v) => k==='session' && typeof pitayaUser!=='undefined' ? sessionStorage.setItem('cloud:'+pitayaUser,JSON.stringify(v)) : store().setItem('sync:'+k,JSON.stringify(v));
  const el = id => document.getElementById('cloud-'+id);
  const status = text => { el('status').textContent=text; };
  let session, running=false, again=false, importing=false;
  const account = () => typeof pitayaEmail === 'undefined' ? '' : pitayaEmail;
  function decide(previous, localHash, remote){
    if (!previous) return !remote ? 'push' : localHash===null ? 'pull' : 'compare';
    if (!remote) return 'conflict';
    if (previous.hash===localHash) return previous.revision===remote.revision ? 'skip' : 'pull';
    return previous.revision===remote.revision ? 'push' : 'compare';
  }
  function canonical(x){
    if (Array.isArray(x)) return x.map(canonical);
    if (x && typeof x==='object') return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
    return x;
  }
  async function hash(x){
    if (x===null) return null;
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(x))));
    return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  }
  async function api(path,method='GET',data,auth=true){
    const headers={apikey,'Content-Type':'application/json'};
    if(auth) headers.Authorization='Bearer '+session.access_token;
    if(method==='PATCH'||path.startsWith('/rest/')&&method==='POST') headers.Prefer='return=representation';
    const res=await fetch(url+path,{headers,method,body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(25000)});
    const body=await res.json();
    if(!res.ok) throw Error(res.status===409?'Record changed on another device. Retry sync.':body.msg||body.message||body.error_description||'Cloud request failed');
    return body;
  }
  function accept(result){
    if(!result.access_token || !result.user.email_confirmed_at) throw Error('Confirm the email link, then connect.');
    if(account() && account().toLowerCase()!==result.user.email.toLowerCase()) throw Error('Use your signed-in email.');
    if(get('owner') && get('owner')!==result.user.id) throw Error('These device records belong to another account. Use a separate device profile.');
    put('owner',result.user.id);
    session={access_token:result.access_token,refresh_token:result.refresh_token,expires_at:result.expires_at,email:result.user.email,id:result.user.id};
    put('session',session);
  }
  function list(kind){
    return kind==='scan'?ScanStore.getScans(true):ScanStore.getRejections(true);
  }
  async function merge(kind,id,record,original){
    const rows=list(kind),i=rows.findIndex(r=>String(r.id)===id);
    if(JSON.stringify(rows[i]||null)!==JSON.stringify(original)) throw Error('Local change detected. Retrying shortly.');
    if(record && (String(record.id)!==id || !(kind==='scan'?ScanStore.validScan(record):ScanStore.validRejection(record)))) throw Error('Invalid cloud record. Local copy preserved.');
    if(i>=0)rows.splice(i,1);
    if(record)rows.unshift(record);
    importing=true;
    try {
      if(kind==='scan') await ScanStore.saveScans(rows);
      else {
        if(ScanStore.rejectionCache){
          const old=ScanStore.rejectionCache;
          ScanStore.rejectionCache=rows;
          try {await ScanStore._persistNative();} catch(e){ScanStore.rejectionCache=old;throw e;}
        } else store().setItem('pg_rejections',JSON.stringify(rows));
        window.dispatchEvent(new Event('pg:rejections-changed'));
      }
    } finally {importing=false;}
  }
  function deleted(id){
    if(!get('owner'))return;
    const key='scan:'+id;
    put('remove:'+key,true);
    if(!importing) sync();
  }
  async function sync(){
    if(!session)return;
    if(typeof pitayaUser!=='undefined' && sessionStorage.getItem('cloud:'+pitayaUser)===null){session=null;render();return;}
    if(ScanStore.warnings.size){status('Sync paused · resolve local storage warnings first.');return;}
    if(running){again=true;return;}
    if(!navigator.onLine || PitayaApp.settings.offlineMode){status('Offline · saved on this device. Sync resumes when online.');return;}
    running=true;
    let received=0,conflicts=0;
    try {
      if(session.expires_at<Date.now()/1000+90)accept(await api('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token},false));
      const base='/rest/v1/pitaya_records', remote=new Map(), index=get('index')||{};
      for(let offset=0;;offset+=200){
        const page=await api(base+'?select=record_id,kind,revision&order=kind,record_id&limit=200&offset='+offset);
        for(const row of page)remote.set(row.kind+':'+row.record_id,row);
        if(page.length<200)break;
      }
      for(const kind of ['scan','rejection']){
        const rows=new Map(list(kind).map(r=>[kind+':'+r.id,r]));
        for(const key of new Set([...rows.keys(),...remote.keys(),...Object.keys(index)])){
          if(!key.startsWith(kind+':'))continue;
          const id=key.slice(kind.length+1),row=rows.get(key)||null,cloud=remote.get(key);
          const digest=await hash(row);
          const decision=(!row && index[key]?.hash && !get('remove:'+key) && cloud) ?
            (rows.size>=(kind==='scan'?500:200)?'skip':'pull') : decide(index[key],digest,cloud);
          if(decision==='skip')continue;
          const filter='?kind=eq.'+kind+'&record_id=eq.'+encodeURIComponent(id);
          if(decision==='push'){
            // A cache eviction or a device reset is never an instruction to erase remote data.
            if(!row && !get('remove:'+key))continue;
            const revision=crypto.randomUUID(),change={revision,payload:row};
            const result=cloud?await api(base+filter+'&revision=eq.'+cloud.revision,'PATCH',change):
              await api(base,'POST',{kind,record_id:id,...change});
            if(!result.length)throw Error('Cloud version changed. Retrying shortly.');
            index[key]={revision,hash:digest};
            if(!row)put('remove:'+key,false);
          }else if(decision==='conflict'){conflicts++;continue;}
          else{
            const [fresh]=await api(base+filter+'&select=payload,revision');
            const freshHash=await hash(fresh.payload);
            if(decision==='compare' && digest!==freshHash){conflicts++;continue;}
            if(decision==='pull' && digest!==freshHash){if(!row && list(kind).length>=(kind==='scan'?500:200)){conflicts++;continue;}await merge(kind,id,fresh.payload,row);received++;}
            index[key]={revision:fresh.revision,hash:freshHash};
          }
          put('index',index);
        }
      }
      if(received)NotificationManager.add({title:'Cloud sync',body:received+' record changes received.'});
      status(conflicts?conflicts+' conflicting records. Both versions retained. Review before editing.':
        'Synced · '+session.email+' · '+new Date().toLocaleTimeString());
    }catch(e){status('Sync pending · '+e.message+' · Local records retained.');}
    finally{running=false;if(again){again=false;setTimeout(sync,1000);}}
  }
  function render(){
    el('form').hidden=!!session;
    el('controls').hidden=!session;
    if(session)status('Connected · '+session.email);
  }
  async function init(){
    if(window.pitayaReady)await window.pitayaReady;
    if(!el('form'))return;
    if(typeof pitayaUser!=='undefined' && !account()){
      const info=await fetch('/account');
      const email=new DOMParser().parseFromString(await info.text(),'text/html').querySelector('section.panel h2')?.textContent;
      if(!email?.includes('@')){status('Please sign in again.');el('form').hidden=true;return;}
      window.pitayaEmail=email;
    }
    if(account()){el('email').value=account();el('email').readOnly=true;}
    session=get('session');
    if(session && (get('owner')!==session.id || account()&&account()!==session.email))session=null;
    render();
    el('form').onsubmit=async e=>{
      e.preventDefault();
      const email=el('email').value.trim(),password=el('password').value;
      if(!navigator.onLine||PitayaApp.settings.offlineMode){status('Connect to the internet and turn off offline mode.');return;}
      const signup=e.submitter?.value==='signup';
      status('Connecting…');
      try{
        const result=await api(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',{email,password},false);
        el('password').value='';
        if(!result.access_token){status('Check the verification email, confirm, then return here and connect.');return;}
        if(typeof pitayaUser!=='undefined'){
          const link=await fetch('/cloud-login',{method:'POST',headers:{Authorization:'Bearer '+result.access_token,'X-Pitaya':'1','Content-Type':'application/json'},body:'{}'});
          if(!link.ok||String((await link.json()).uid)!==String(pitayaUser))throw Error('Cloud account could not be linked. Check your signed-in identity.');
        }
        accept(result);render();sync();
      }catch(err){status(err.message);}
    };
    el('now').onclick=sync;
    el('stop').onclick=async()=>{
      if(running){status('Wait for sync to finish, then disconnect.');return;}
      const old=session;
      session=null;put('session',null);render();status('Disconnected · records stay on this device.');
      try{await fetch(url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey,Authorization:'Bearer '+old.access_token}});}catch{}
    };
    for(const ev of ['online','offline','pg:scans-changed','pg:rejections-changed'])window.addEventListener(ev,()=>{if(!importing)sync();});
    setInterval(()=>{if(!document.hidden)sync();},60000);
    sync();
  }
  return {init,decide,canonical,sync,deleted};
})();
window.addEventListener('load',()=>CloudSync.init());
