// Only an authenticated PitayaGrade reviewer may request an invitation.
const primary = 'https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site';
const base = Deno.env.get('SUPABASE_URL')!;
const api = Deno.env.get('SUPABASE_ANON_KEY')!;
// Set PITAYAGRADE_CUSTOM_DOMAIN to disabled to pause the verified custom origin.
const custom = 'https://pitayagrade.site';
Deno.serve(async (req:Request)=>{
 const requested = req.headers.get('origin');
 const active = Deno.env.get('PITAYAGRADE_CUSTOM_DOMAIN') !== 'disabled';
 if(requested !== null && requested !== primary && !(active && requested === custom)){
   return new Response(null,{status:403,headers:{'Vary':'Origin','Cache-Control':'no-store'}});
 }
 const origin = requested === custom ? custom : primary;
 const cors = {
 'Vary':'Origin',
 'Access-Control-Allow-Origin': origin,
 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
 'Access-Control-Allow-Methods': 'POST, OPTIONS',
 'Cache-Control':'no-store'
};
function reply(status:number,message:string){
 return Response.json({message},{status,headers:cors});
}
 if(req.method==='OPTIONS')return new Response(null,{headers:cors,status:204});
 if(req.method!=='POST')return reply(405,'Use POST.');
 const auth=req.headers.get('authorization')||'';
 if(!/^Bearer [A-Za-z0-9_.-]{40,7000}$/.test(auth))return reply(401,'Please sign in.');
 try{
  const headers={apikey:api,Authorization:auth,'Content-Type':'application/json'};
  const user=await fetch(base+'/auth/v1/user',{headers});
  if(!user.ok || !(await user.json()).email_confirmed_at)return reply(401,'Sign in with a verified account.');
  const access=await fetch(base+'/rest/v1/rpc/pitaya_review',{method:'POST',headers,body:JSON.stringify({q:'check-invitation-permission'})});
  if(!access.ok || !Array.isArray(await access.json()))return reply(403,'Administrator access required.');
  const body=await req.json().catch(()=>null);
  const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'';
  if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply(400,'Check the email address.');
  const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!key)return reply(503,'Invitation service unavailable.');
  const target=encodeURIComponent(origin+'/site/cloud.html');
  const r=await fetch(base+'/auth/v1/invite?redirect_to='+target,{
   method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({email})
  });
  if(r.ok)return reply(200,'Invitation accepted by the mail service. Ask the recipient to check their inbox.');
  if(r.status===429)return reply(429,'Mail limit reached. Try again later.');
  if(r.status===422)return reply(422,'Check if this address is already registered or restricted by the mail provider.');
  return reply(502,'Invitation failed. Check the configured email sender and recipient restrictions.');
 }catch{return reply(503,'Invitation service unavailable. Please retry later.')}
});

