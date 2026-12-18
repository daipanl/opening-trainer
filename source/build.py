import json
lines=json.load(open('lines.json'))
for l in lines:
  if l['name']=='Scotch Four Knights - 1st line':
    i=l['moves'].index('Re1'); l['moves'][i]='Rae1'
data='[\n'+',\n'.join('  '+json.dumps(l) for l in lines)+'\n]'
h=open('app.src.html').read()
h=h.replace('/*PIECES*/',open('pieces.css').read()).replace('/*CHESSJS*/',open('chess.iife.js').read()).replace('/*LINES*/',data)
open('opening-trainer.html','w').write(h)
import os,hashlib
os.makedirs('dist',exist_ok=True)
pwa='<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png">\n<link rel="icon" href="icon-192.png">\n<meta name="theme-color" content="#15171b">\n<script src="supabase.js"></script>\n<script src="config.js"></script>'
d=h.replace('<!--PWA-->',pwa)
open('dist/index.html','w').write(d)
h2=h.replace('<!--PWA-->\n','')
open('opening-trainer.html','w').write(h2)
ver=hashlib.sha1(d.encode()).hexdigest()[:10]
open('dist/manifest.webmanifest','w').write(json.dumps({"name":"Opening trainer","short_name":"Openings","start_url":"./","scope":"./","display":"standalone","orientation":"any","background_color":"#f4f1ea","theme_color":"#15171b","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]},indent=1))
open('dist/sw.js','w').write(f"""// Caches the whole app so it runs with no connection. Bump VERSION to ship an update.
const VERSION = 'ot-{ver}';
const FILES = ['./', 'index.html', 'supabase.js', 'config.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {{ e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {{ cache: 'reload' }})))).then(() => self.skipWaiting())); }});
self.addEventListener('activate', e => {{ e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); }});
self.addEventListener('fetch', e => {{
  if (e.request.method !== 'GET') return;
  // network first (skipping the browser's HTTP cache) so updates arrive when online; cached copy when offline
  e.respondWith(fetch(new URL(e.request.url).origin === location.origin ? e.request.url : e.request, {{ cache: 'no-cache' }}).then(r => {{ const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }}).catch(() => caches.match(e.request, {{ ignoreSearch: true }}).then(r => r || caches.match('index.html'))));
}});
""")

import shutil
shutil.copy('supabase.js','dist/supabase.js')
if not os.path.exists('dist/config.js'):
  open('dist/config.js','w').write("""// Sign-in settings. Leave both empty to run without accounts (one local profile).
// Both values are safe to publish: the key is Supabase's public "publishable" (anon) key.
window.OT_CONFIG = {
  url: '',  // Project URL, e.g. https://abcd1234.supabase.co
  key: ''   // Publishable key (or legacy anon key)
};
""")
