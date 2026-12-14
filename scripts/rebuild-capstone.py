"""Rebuild the public site from a built checkout and verified public release files."""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/'
MANIFEST = ROOT / 'scripts' / 'capstone-inputs.json'


def download(url, target, digest):
    with urllib.request.urlopen(url, timeout=120) as source, target.open('xb') as sink:
        shutil.copyfileobj(source, sink)
    with target.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != digest:
            raise ValueError(f'Checksum mismatch for {target.name}. Check the release before rebuilding.')
    print('Verified', target.name, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New or empty output folder')
    dest = parser.parse_args().output.resolve()
    if dest.exists() and (not dest.is_dir() or any(dest.iterdir())):
        parser.error('Use a new or empty directory.')
    inputs = json.loads(MANIFEST.read_text(encoding='utf8'))
    release = json.loads(inputs['metadata'].lstrip(chr(65279)))
    with tempfile.TemporaryDirectory() as tmp:
        media = Path(tmp)
        for path, digest in inputs['media'].items():
            download(BASE + path, media / Path(path).name, digest)
        download(release['downloadUrl'], media / release['file'], release['sha256'])
        (media / 'capstone-release.json').write_bytes(inputs['metadata'].encode('utf8'))
        subprocess.run([sys.executable, 'scripts/package-landing.py', media, media, dest],
                       cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
