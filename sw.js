'use strict';

// Guarda la web en el celular para que abra sin internet. Los coritos los guarda contenido.js.
// VERSION sale de los archivos: la escribe `node pruebas/version.cjs`. Con otra, los celulares bajan la web de nuevo, solos y sin avisos.
const VERSION = 'a9e2438168';
const DEPOSITO = `coritos-web-${VERSION}`;
const ARCHIVOS = [
  './', 'estilo-app.css', 'tema.js', 'dibujos.js', 'cancionero.js', 'contenido.js', 'app.js', 'manifiesto.json', 'icono-192.png',
  'letra/tinos_regular.woff2', 'letra/tinos_cursiva.woff2', 'letra/tinos_negrita.woff2', 'letra/tinos_negrita_cursiva.woff2',
];

self.addEventListener('install', (evento) => {
  self.skipWaiting();
  evento.waitUntil(caches.open(DEPOSITO).then((d) => d.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith('coritos-web-') && nombre !== DEPOSITO) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  const direccion = new URL(request.url);
  const base = new URL('./', self.location).href;
  if (request.method !== 'GET' || !direccion.href.startsWith(base)) return;
  // El inicio es el mismo con cualquier agregado, como el ?fbclid= que pone Facebook.
  const ruta = direccion.href.slice(base.length).replace(/[?#].*$/, '').replace(/^index\.html$/, '') || './';
  // La página de descarga y sus imágenes van siempre por internet.
  if (!ARCHIVOS.includes(ruta)) return;
  evento.respondWith(caches.open(DEPOSITO).then((d) => d.match(ruta)).then((guardado) => guardado || fetch(request)));
});
