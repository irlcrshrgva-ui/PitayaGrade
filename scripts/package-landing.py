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
shutil.copyfile('site/brand-small.png',out/'assets/logo.png')
shutil.copyfile(delivery/'Captions.vtt',out/'Captions.vtt')
gallery=''
for n,label in [('06','Dashboard'),('09','Grading result'),('10','Scan history')]:
 f=next(images.glob(n+'-*.png'))
 shutil.copy(f,out/'assets')
 gallery+=f'<figure style="margin:0"><a href="../assets/{f.name}"><img loading="lazy" style="width:100%;border-radius:16px" src="../assets/{f.name}" alt="{label}"></a><figcaption>{label}</figcaption></figure>'
media=f'''<section id="guide" class="section wrap"><div class="eyebrow">Narrated walkthrough · 4 min 48 sec</div><h2>From a photo to a grading report</h2>
<p>Follow a grower and a reviewer in the local account demo with simulated email. At 2:03, inspect redacted emails received by a private local SMTP server. At 2:35, see the public scanner in Edge. At 3:26, compare Android photo and virtual camera results, then see an export and restart. The online portal displays synced records from the pilot.</p>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:20px;margin:2rem 0">{gallery}</div>
<video style="width:100%;max-width:900px;display:block;margin:24px auto;border-radius:18px" controls playsinline preload="metadata" src="../PitayaGrade_DemoVideo.mp4"><track kind="captions" label="English" srclang="en" src="../Captions.vtt" default></video>
<a class="button primary" href="../PitayaGrade_UserManual.pdf" download>Download user manual (PDF)</a>
<a class="button secondary" href="../PitayaGrade_DemoVideo.mp4" download>Save video</a></section>'''
for f in Path('site').iterdir():
 if f.suffix not in ['.css','.html','.js']:continue
 s=f.read_text(encoding='utf-8-sig')
 if f.suffix=='.html':
  if 'rel="icon"' not in s:
   s=s.replace('<head>','<head><link rel="icon" href="../assets/logo.png">',1)
  s=re.sub('href="(../reset.html|../)"','href="cloud.html"',s).replace('Open latest web app','Sign in').replace('Open web app','Sign in').replace('Try the web app','View cloud scans')
 if f.name=='index.html':
  s=re.sub('<a class="button primary" data-apk-link .*?</a>','<a class="button primary" href="cloud.html#register">Create account</a> <a class="button secondary" href="#guide">Watch demo</a>',s,count=1)
  s=s.replace('<section id="help"',media+'<section id="help"').replace('<div class="build-meta">','<p>Version 1.0.4 predates cloud sync. Use the separate 1.0.6 pilot for account testing.</p><div class="build-meta">')
  s=s.replace('This APK predates the website account and cloud sync updates.', 'To sync scans, connect your verified account under Settings after installation.')
  preview=next(images.glob('09-*.png')).name
  s=re.sub(r'<div class="phone-stage reveal".*?</section>',f"""<figure class="reveal" style="margin:0 auto;width:min(100%,280px)">
    <img src="../assets/{preview}" alt="Actual PitayaGrade assessment showing the sample fruit and its grading result" style="display:block;width:100%;border-radius:24px;box-shadow:0 14px 40px #33142c26">
    </figure></div></section>""",s,count=1,flags=re.S)
  s=s.replace('Leave extra space for installation, scan history and exported reports.', 'Plan for 1 GB free including installation and records. Larger histories need more space.').replace('The build targets devices starting at API 24.', 'API 24 is the installation minimum. Update Android System WebView before scanning. Photo grading was tested on Android 15 with WebView 124.')
  s=s.replace('<a href="#help">Troubleshooting', '<a href="#guide">Video and manual</a><a href="#help">Troubleshooting')
 s=s.replace('href="https://github.com/irlcrshrgva-ui/PitayaGrade"', 'href="https://github.com/irlcrshrgva-ui/PitayaGrade/tree/codex/capstone-checklist"')
 (out/'site'/f.name).write_text(s,encoding='utf8')
(out/'index.html').write_text('<!doctype html><title>PitayaGrade</title><meta http-equiv="refresh" content="0;url=./site/index.html"><a href="./site/index.html">Open PitayaGrade</a>')
pack=out/'testing-pack'
(pack/'device-test.csv').write_text('Test,Device,Android,Build,Outcome,Notes\n'+''.join(t+',,,,,\n' for t in 'Install|Launch|Camera permission|Camera capture|Photo import|Prediction|History|Edit record|Filter|Analytics|Export CSV|Offline scan|Reconnect|Cloud login on pilot|Compare synced record|Restart'.split('|')))
(pack/'uat.csv').write_text('Task,Tester,Result,Feedback\n'+''.join(t+',,,\n' for t in 'Install|Grade a fruit|Interpret result|Find scan|Export report|Find help'.split('|')))
(pack/'README.txt').write_text('Record the exact build and Android version. Leave untested results blank. Use disposable data. Public 1.0.4 SHA-256 '+json.loads((out/'downloads/release.json').read_text())['sha256'])
app=out/'app'
web=Path('www')
for folder in ['js','css','assets','model/health','model/disease']:
 (app/folder).mkdir(parents=True,exist_ok=True)
for f in ['ort.min.js','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm','onnxruntime-LICENSE','manifest.webmanifest','assets/logo.png','disease-lab.html','model/health/evaluation.json','model/disease/evaluation.json','model/health/classifier.onnx','model/disease/classifier.onnx']:
 shutil.copyfile(web/f,app/f)
for f in (web/'css').glob('*.css'):shutil.copy(f,app/'css')
(app/'js/hosted-browser.js').write_bytes(Path('scripts/hosted-browser.js').read_text(encoding='utf-8-sig').encode('utf8'))
for f in (web/'js').glob('*.js'):
 s=f.read_text(encoding='utf-8-sig')
 if f.name!='cloud-sync.js':s=s.replace('localStorage.', 'pitayaStorage.')
 s=s.replace('this.ASSET_BASE + model.modelPath, {','await pgModel(model), {').replace('WebAppInstall.init();','').replace('&& !isLocalPreview','&& false')
 (app/'js'/f.name).write_text(s,encoding='utf8')
s=(web/'index.html').read_text(encoding='utf-8-sig').replace('<body>','<body><script src="js/hosted-browser.js"></script>')
s=s.replace('<button class="header-btn" id="notificationsBtn"','<a href="../site/cloud.html" style="font-size:13px;color:var(--color-primary);font-weight:700">Account</a><button class="header-btn" id="notificationsBtn"')
s=s.replace('https://irlcrshrgva-ui.github.io/PitayaGrade/site/','../site/').replace('href="../site/"','href="../site/index.html"')
s=s.replace('<head>','<head><link rel="icon" href="../assets/logo.png">',1)
(app/'index.html').write_text(s,encoding='utf8')
home=out/'site/index.html'
home.write_text(home.read_text(encoding='utf8').replace('<a class="button secondary" href="#guide">','<a class="button secondary" href="../app/index.html">Open scanner</a> <a class="button secondary" href="#guide">').replace('Narrated walkthrough · 4 min 48 sec','Recorded walkthrough').replace('The online portal displays synced records from the pilot.','The account portal shows your synced scans. Sign in before opening the scanner to sync your records. Guest scans stay in this browser.'),encoding='utf8')
if (delivery/'capstone-release.json').exists():
 import hashlib
 metadata=delivery/'capstone-release.json'
 release=json.loads(metadata.read_text(encoding='utf-8-sig'))
 apk=delivery/release['file']
 if apk.stat().st_size!=release['bytes'] or hashlib.file_digest(apk.open('rb'),'sha256').hexdigest()!=release['sha256']:
  raise ValueError('APK and release metadata differ')
 shutil.copyfile(metadata,out/'downloads/release.json')
 for f in (out/'site').glob('*.html'):
  s=f.read_text(encoding='utf8')
  s=s.replace('Version 1.0.4 predates cloud sync. Use the separate 1.0.6 pilot for account testing.','This capstone edition installs alongside the original app. Use an up-to-date Android System WebView. Existing local records stay in the original app.')
  s=s.replace('https://github.com/irlcrshrgva-ui/PitayaGrade/releases/latest/download/PitayaGrade-1.0.4.apk',release['downloadUrl'])
  s=s.replace('1.0.4',release['version']).replace('189 MB · 180.7 MiB',f"{release['bytes']/1e6:.1f} MB · {release['bytes']/1048576:.1f} MiB")
  f.write_text(s,encoding='utf8')
 (pack/'README.txt').write_text('Use disposable data. Capstone edition '+release['version']+' SHA-256 '+release['sha256'])
class Check(HTMLParser):
 def handle_starttag(self,t,a):
  for k,v in a:
   if k in ('href','src') and ':' not in v and not v.startswith('#'):
    assert (f.parent/v.split('#')[0].split('?')[0]).is_file(),v
for f in out.rglob('*.html'):Check().feed(f.read_text(encoding='utf8'))
print('Local links OK')

