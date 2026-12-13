"""Run from the repository root with the delivery, evidence and output paths."""
import sys,shutil,re,json
from pathlib import Path
from html.parser import HTMLParser
delivery,images,out=map(Path,sys.argv[1:])
for sub in ['site','downloads','assets','testing-pack']:
 (out/sub).mkdir(parents=True,exist_ok=True)
for f in ['downloads/release.json','assets/logo.png']:
 shutil.copyfile('www/'+f,out/f)
for name in ['PitayaGrade_DemoVideo.mp4','PitayaGrade_UserManual.pdf']:
 f=delivery/name
 shutil.copy(f,out)
gallery=''
for n,label in [('06','Dashboard'),('09','Grading result'),('10','Scan history')]:
 f=next(images.glob(n+'-*.png'))
 shutil.copy(f,out/'assets')
 gallery+=f'<figure style="margin:0"><a href="../assets/{f.name}"><img loading="lazy" style="width:100%;border-radius:16px" src="../assets/{f.name}" alt="{label}"></a><figcaption>{label}</figcaption></figure>'
media=f'''<section id="guide" class="section wrap"><div class="eyebrow">Pilot walkthrough</div><h2>From a photo to a grading report</h2>
<p>See a grower grade a fruit and an administrator review activity. This recording uses local test accounts and simulated email. The online portal displays synced records from the pilot.</p>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:20px;margin:2rem 0">{gallery}</div>
<video style="width:100%;max-width:900px;display:block;margin:24px auto;border-radius:18px" controls playsinline preload="metadata" src="../PitayaGrade_DemoVideo.mp4"></video>
<a class="button primary" href="../PitayaGrade_UserManual.pdf" download>Download user manual (PDF)</a>
<a class="button secondary" href="../PitayaGrade_DemoVideo.mp4" download>Save video</a></section>'''
for f in Path('site').iterdir():
 if f.suffix not in ['.css','.html','.js']:continue
 s=f.read_text(encoding='utf-8-sig')
 if f.suffix=='.html':
  s=re.sub('href="(../reset.html|../)"','href="cloud.html"',s).replace('Open latest web app','Sign in').replace('Open web app','Sign in').replace('Try the web app','View cloud scans')
 if f.name=='index.html':
  s=re.sub('<a class="button primary" data-apk-link .*?</a>','<a class="button primary" href="cloud.html#register">Create account</a> <a class="button secondary" href="#guide">Watch demo</a>',s,count=1)
  s=s.replace('<section id="help"',media+'<section id="help"').replace('<div class="build-meta">','<p>Version 1.0.4 predates cloud sync. Use the separate 1.0.6 pilot for account testing.</p><div class="build-meta">')
 (out/'site'/f.name).write_text(s,encoding='utf8')
(out/'index.html').write_text('<!doctype html><title>PitayaGrade</title><meta http-equiv="refresh" content="0;url=./site/index.html"><a href="./site/index.html">Open PitayaGrade</a>')
pack=out/'testing-pack'
(pack/'device-test.csv').write_text('Test,Device,Android,Build,Outcome,Notes\n'+''.join(t+',,,,,\n' for t in 'Install|Launch|Camera permission|Camera capture|Photo import|Prediction|History|Edit record|Filter|Analytics|Export CSV|Offline scan|Reconnect|Cloud login on pilot|Compare synced record|Restart'.split('|')))
(pack/'uat.csv').write_text('Task,Tester,Result,Feedback\n'+''.join(t+',,,\n' for t in 'Install|Grade a fruit|Interpret result|Find scan|Export report|Find help'.split('|')))
(pack/'README.txt').write_text('Record the exact build and Android version. Leave untested results blank. Use disposable data. Public 1.0.4 SHA-256 '+json.loads((out/'downloads/release.json').read_text())['sha256'])
class Check(HTMLParser):
 def handle_starttag(self,t,a):
  for k,v in a:
   if k in ('href','src') and ':' not in v and not v.startswith('#'):
    assert (f.parent/v.split('#')[0].split('?')[0]).is_file(),v
for f in out.rglob('*.html'):Check().feed(f.read_text(encoding='utf8'))
print('Local links OK')
