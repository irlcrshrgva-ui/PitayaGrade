"""Check the hosted UI against simulated API replies. Pass a packaged site URL.
Use a clean browser. All Supabase requests are intercepted. No messages are sent.
"""
from playwright.sync_api import sync_playwright
import sys
from urllib.parse import parse_qs,urlsplit
base=sys.argv[1].rstrip('/')
with sync_playwright() as pl:
 b=pl.chromium.launch(channel='chrome',headless=True)
 p=b.new_page(viewport={'width':390,'height':844})
 p.set_default_timeout(30000)
 p.on('pageerror',lambda e:print('ERROR',str(e)[:150]))
 items=[dict(id=1,record_id='demo',kind='scan',action='created',created_at='2026-12-14')]
 callbacks=[]
 def api(route):
  path=route.request.url.split('?')[0]
  data=[]
  if path.endswith(('signup','recover')) and route.request.method=='POST':
   callbacks.append(parse_qs(urlsplit(route.request.url).query)['redirect_to'][0])
   data={}
  if path.endswith('pitaya_activity'):data=items
  if path.endswith('pitaya-invite'):data={'message':'Test invitation accepted'}
  if path.endswith('token'):data={'access_token':'sample','refresh_token':'test','expires_at':2000000000,'user':{'id':'abc','email':'admin@example.test','email_confirmed_at':'2026-12-14'}}
  if path.endswith('pitaya_review'):data=[dict(event_id='1',actor='abc',module='Scanner',action='created',description='scan #demo',status='Success',role='Administrator',occurred='2026-12-14')]
  route.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS'})
 p.route('https://*.supabase.co/**',api)
 p.goto(base+'/site/cloud.html')
 p.fill('#email','admin@example.test');p.fill('#password','test-only-fixture');p.click('#submit')
 p.wait_for_selector('#auditRows li');assert '1 unread' in p.inner_text('#auditNotice')
 p.wait_for_selector('#events button')
 assert '1 unread' in p.inner_text('#mark')
 p.click('#events button')
 assert '0 unread' in p.inner_text('#mark')
 p.reload();p.wait_for_selector('#events button')
 assert p.inner_text('#events button')=='Mark unread'
 items.insert(0,dict(id=2,record_id='demo',kind='scan',action='updated',created_at='2026-12-14'))
 p.wait_for_function("document.querySelectorAll('#events button').length===2",timeout=16000)
 assert '1 unread' in p.inner_text('#mark')
 p.click('#mark');assert '0 unread' in p.inner_text('#mark')
 p.locator('#events button').last.click()
 assert '1 unread' in p.inner_text('#mark')
 p.reload();p.wait_for_selector('#events button')
 assert '1 unread' in p.inner_text('#mark')
 print('PASS simulated grower feed, timed update without reload, individual and bulk read, unread after reload')
 p.click('#audit summary');p.fill('#inviteEmail','invite@example.test')
 p.once('dialog',lambda d:d.accept());p.click('#sendInvite')
 p.get_by_text('Test invitation accepted').wait_for()
 p.click('#auditRows button');assert '0 unread' in p.inner_text('#auditNotice')
 p.click('#auditRows button');assert '1 unread' in p.inner_text('#auditNotice')
 p.click('#ack');assert '0 unread' in p.inner_text('#auditNotice')
 p.click('#openApp');p.wait_for_selector('#tutorialOverlay.active');p.click('#tutorialNext');p.click('#tutorialSkip')
 p.click('#nav-settings')
 p.wait_for_timeout(1700)
 print(p.locator('#cloud-status').inner_text(),p.evaluate("!!pgContext"),p.locator('#cloud-controls').get_attribute('hidden'),flush=True)
 p.wait_for_selector('#cloud-controls',timeout=6000)
 p.click('a[href="../site/cloud.html"]')
 p.wait_for_selector('#auditRows li');p.click('#leave')
 assert not p.locator('#audit').is_visible()
 print('PASS simulated sign in, administrator notification, read state, dashboard connection, portal return and logout')
 p.goto(base+'/site/cloud.html#type=invite&access_token=sample')
 p.get_by_text('Set up your password',exact=True).first.wait_for()
 assert not p.is_visible('#openApp')
 p.fill('#password','fictional-password');p.fill('#confirm','fictional-password');p.click('#submit')
 p.get_by_text('Password changed. Sign in.').wait_for()
 print('PASS simulated invitation, password setup and sign-in return')
 p.fill('#email','user@example.test');p.click('#forgot')
 p.get_by_text('Check your inbox for a recovery link.').wait_for()
 p.click('#alt')
 p.fill('#password','fixture-password');p.fill('#confirm','other-password')
 p.click('#submit');p.get_by_text('Passwords do not match.').wait_for()
 assert len(callbacks)==1
 p.fill('#confirm','fixture-password');p.click('#submit')
 p.get_by_text('Confirm the email link, then come back here and sign in.').wait_for()
 assert callbacks==[base+'/site/cloud.html']*2,callbacks
 p.goto(base+'/site/cloud.html#type=recovery&access_token=sample')
 p.wait_for_selector('#confirm')
 assert 'access_token' not in p.url
 p.fill('#password','fixture-password');p.fill('#confirm','fixture-password');p.click('#submit')
 p.get_by_text('Password changed. Sign in.').wait_for()
 print('PASS simulated recovery, password matching, canonical registration and recovery redirects')
 b.close()
