/* Offline režim nového portálu statistiky. Nejdřív síť, bez připojení cache. */
const CACHE = 'stat-v3';
const FILES = ["app.css", "app.js", "archivo-latin-ext-wdth-normal.woff2", "archivo-latin-wdth-normal.woff2", "auto-render.min.js", "fonts/KaTeX_AMS-Regular.woff2", "fonts/KaTeX_Caligraphic-Bold.woff2", "fonts/KaTeX_Caligraphic-Regular.woff2", "fonts/KaTeX_Fraktur-Bold.woff2", "fonts/KaTeX_Fraktur-Regular.woff2", "fonts/KaTeX_Main-Bold.woff2", "fonts/KaTeX_Main-BoldItalic.woff2", "fonts/KaTeX_Main-Italic.woff2", "fonts/KaTeX_Main-Regular.woff2", "fonts/KaTeX_Math-BoldItalic.woff2", "fonts/KaTeX_Math-Italic.woff2", "fonts/KaTeX_SansSerif-Bold.woff2", "fonts/KaTeX_SansSerif-Italic.woff2", "fonts/KaTeX_SansSerif-Regular.woff2", "fonts/KaTeX_Script-Regular.woff2", "fonts/KaTeX_Size1-Regular.woff2", "fonts/KaTeX_Size2-Regular.woff2", "fonts/KaTeX_Size3-Regular.woff2", "fonts/KaTeX_Size4-Regular.woff2", "fonts/KaTeX_Typewriter-Regular.woff2", "img/obr-3-1-spokojenost-sloupcovy.png", "img/obr-3-3-krabickovy-graf.png", "img/obr-p2-3-vybery.png", "img/obr-p2-5-terce.png", "img/obr-p3-10-teploty-histogram.png", "img/obr-p3-11-utocnici.png", "img/obr-p3-16-fakulty.png", "img/obr-p3-17-tri-rozdeleni.png", "img/obr-p3-18-teploty-mesice.png", "img/obr-p3-2-kraje-vysec-sloupce.png", "img/obr-p3-3-klamavy-graf.png", "img/obr-p3-4-vydaje-histogram.png", "img/obr-p4-5-anscombe.png", "img/obr-p5-3-dve-rady.png", "img/obr-p5-4-klouzave-prumery.png", "img/obr-p5-5-zdanliva-korelace.png", "img/obr-p5-6-klementinum-roky.png", "img/so7.jpg", "img/vz-1.jpg", "img/vz-2.jpg", "img/vz-3.jpg", "img/vz-4.jpg", "img/vz-5.jpg", "index.html", "inter-tight-latin-400-normal.woff2", "inter-tight-latin-500-normal.woff2", "inter-tight-latin-600-normal.woff2", "inter-tight-latin-700-normal.woff2", "inter-tight-latin-ext-400-normal.woff2", "inter-tight-latin-ext-500-normal.woff2", "inter-tight-latin-ext-600-normal.woff2", "inter-tight-latin-ext-700-normal.woff2", "k1.html", "k2.html", "k3.html", "k4.html", "k5.html", "k6.html", "katex.min.css", "katex.min.js", "manifest.webmanifest", "t1.html", "t2.html", "t3.html", "t4.html", "t5.html", "teorie.html", "testy.html", "u1.html", "u2.html", "u3.html", "u4.html", "u5.html", "u6.html", "ulohy.html", "vzorce.html"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(['./'].concat(FILES).map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(async ks => {
    const old = ks.filter(k => k.startsWith('stat-') && k !== CACHE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    /* kdo má otevřený starý portál, tomu se stránka sama načte znovu */
    if (old.length) (await self.clients.matchAll({ type: 'window' })).forEach(c => c.navigate(self.registration.scope).catch(() => {}));
  }));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(r => {
    if (r && r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html'))));
});
