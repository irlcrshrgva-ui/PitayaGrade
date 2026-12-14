// Exercise the deployed function source with no network, real identities or credentials.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {stripTypeScriptTypes} = require('node:module');
const vm = require('node:vm');
const source = stripTypeScriptTypes(readFileSync(join(__dirname, '../supabase/functions/pitaya-invite/index.ts'), 'utf8'));
const origin = 'https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site';
const bearer = 'Bearer ' + 'x'.repeat(60);
function isolated(opts) {
  let handler;
  const calls = [];
  const env = {PITAYAGRADE_CUSTOM_DOMAIN:opts.active===false?"disabled":undefined,SUPABASE_URL:'https://example.invalid', SUPABASE_ANON_KEY:'public-fixture',
    SUPABASE_SERVICE_ROLE_KEY:opts.noKey ? undefined : 'private-fixture'};
  const fetch = async (url, init) => {
    const u = new URL(url);
    calls.push({u, init});
    if (opts.offline) throw new Error('offline');
    if (u.pathname === '/auth/v1/user')
      return Response.json({email_confirmed_at:opts.unverified ? null : '2026-12-01'});
    if (u.pathname === '/rest/v1/rpc/pitaya_review')
      return Response.json(opts.grower ? null : []);
    if (u.pathname === '/auth/v1/invite') return Response.json({}, {status:opts.mail || 200});
    throw new Error('Unrecognized route');
  };
  vm.runInNewContext(source, {Deno:{env:{get:k=>env[k]},serve:fn=>{handler=fn;}},fetch,Response});
  return {handler,calls};
}
for (const [name,opts,status,count] of [
  ['preflight',{method:'OPTIONS'},204,0],['wrong method',{method:'GET'},405,0],
  ['signed out',{anonymous:true},401,0],['unverified',{unverified:true},401,1],
  ['grower',{grower:true},403,2],['invalid address',{email:'bad'},400,2],
  ['no server key',{noKey:true},503,2],['reviewer',{},200,3],
  ['rate limit',{mail:429},429,3],['restricted address',{mail:422},422,3],
  ['mail service failure',{mail:500},502,3],['offline',{offline:true},503,1]
]) test('Invitation function / '+name,async()=>{
  const {handler,calls}=isolated(opts);
  const method=opts.method || 'POST';
  const res=await handler(new Request('https://example.invalid/',{method,
    headers:opts.anonymous?{}:{authorization:bearer},
    body:method==='POST'?JSON.stringify({email:opts.email || ' Grower@Example.test '}):undefined}));
  assert.equal(res.status,status);
  assert.equal(res.headers.get('access-control-allow-origin'),origin);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.doesNotMatch(await res.text(),/private-fixture|public-fixture|x{60}/);
  assert.equal(calls.length,count);
  for (const [index,{u,init}] of calls.entries()) {
    assert.equal(u.origin,'https://example.invalid');
    assert.equal(u.pathname,['/auth/v1/user','/rest/v1/rpc/pitaya_review','/auth/v1/invite'][index]);
    assert.equal(init.headers.Authorization,index<2?bearer:'Bearer private-fixture');
    assert.equal(init.headers.apikey,index<2?'public-fixture':'private-fixture');
    if(index===2) {
      assert.equal(u.searchParams.get('redirect_to'),origin+'/site/cloud.html');
      assert.deepEqual(JSON.parse(init.body),{email:'grower@example.test'});
    }
  }
});

for(const [label,active,from,ok] of [
  ['legacy host',true,origin,true],
  ['disabled domain',false,'https://pitayagrade.site',false],
  ['verified domain',true,'https://pitayagrade.site',true],
  ['unlisted subdomain',true,'https://www.pitayagrade.site',false],
  ['insecure HTTP',true,'http://pitayagrade.site',false],
  ['lookalike',true,'https://pitayagrade.site.example.test',false],
  ['opaque origin',true,'null',false],
]) test('Domain rollout / '+label,async()=>{
 const {handler,calls}=isolated({active});
 for(const method of ['OPTIONS','POST']){
  const response=await handler(new Request('https://example.invalid/',{
   method, headers:{Origin:from,Authorization:bearer},
   body: method==='POST'?JSON.stringify({email:'user@example.test'}):undefined
  }));
  assert.equal(response.status,ok?(method==='POST'?200:204):403);
  assert.equal(response.headers.get('vary'),'Origin');
  assert.equal(response.headers.get('access-control-allow-origin'),ok?from:null);
 }
 assert.equal(calls.length,ok?3:0);
 if(ok) assert.equal(calls[2].u.searchParams.get('redirect_to'),from+'/site/cloud.html');
});

