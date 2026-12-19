"""Builds the game as one page in a zip, for playing on a PC: dist/minifolk-market-run-html5.zip.

This is the shape Itch.io wants for an HTML5 game (index.html at the top of the zip). Unzipped, the page also opens
straight from the disk, with no web server. There is no service worker and no manifest in it: those are for the
installable web app that pwa/build.py makes.
Usage: python pwa/desktop.py
"""
import re
import sys
import zipfile
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parent
web = root / 'web'
out = root / 'dist'
out.mkdir(exist_ok=True)

html = (web / 'index.html').read_text(encoding='utf8')


def inline(m):
    src = (web / m.group(1)).read_text(encoding='utf8')
    if '</script' in src:
        sys.exit('pwa/desktop.py: %s contains a closing script tag' % m.group(1))
    return '<script>\n' + src + '\n</script>'


html, n = re.subn(r'<script src="(js/[\w.-]+)"></script>', inline, html)
if n < 5:
    sys.exit('pwa/desktop.py: expected the game scripts in web/index.html, found %d' % n)
html = html.replace('<!--pwa-->', '')
version = re.search(r'<div class="ver">v([^<]+)</div>', html).group(1)

target = out / 'minifolk-market-run-html5.zip'
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.writestr('index.html', html)
print('desktop build %s: %s (%d scripts, %d KB zipped)' % (version, target, n, target.stat().st_size // 1024))
