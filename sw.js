/* CarinaFitCards telefono: l'app si apre subito dalla copia sul telefono, anche senza rete o con rete debole.
   Cambiando VERSIONE il telefono scarica in sottofondo i file nuovi e l'app propone «Aggiorna». */
const VERSIONE = "cfc-tel-2.1.0";
const FILE = ["./", "index.html", "app.js", "nuvola.js", "schermate.js", "style.css", "stampa.html", "stampa.js", "stampa-modelli.js", "stampa-pagina.js",
  "font/montserrat.woff2", "font/montserrat-corsivo.woff2", "font/selawik.woff2", "font/selawik-grassetto.woff2", "manifest.webmanifest", "icona.svg", "icona-192.png", "icona-512.png"];

self.addEventListener("install", e => {
  // cache: "reload" = i file freschi dal sito, non quelli tenuti da parte da Chrome
  e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("cfc-tel-") && x !== VERSIONE).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSIONE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request).catch(() => e.request.mode === "navigate" ? caches.match("index.html") : Response.error())));
});
