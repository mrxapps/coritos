// Uso: node pruebas/tamanos.cjs ruta/a/coritos.json [carpeta para las imágenes]
// Abre cada pantalla en todos los tamaños y mira que nada se salga, se tape ni quede demasiado chico para tocar.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const contenido = fs.readFileSync(process.argv[2], 'utf8');
const carpeta = process.argv[3];
const raiz = path.join(__dirname, '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const WEB = 'https://web.prueba/coritos/';

const TAMANOS = {
  'celular-chico': [320, 568], celular: [360, 800], 'celular-grande': [430, 932], 'celular-echado': [740, 360], 'celular-chico-echado': [568, 320],
  plegable: [717, 512], tablet: [800, 1280], 'tablet-echada': [1280, 800], ipad: [820, 1180], 'ipad-echado': [1180, 820],
  notebook: [1366, 768], monitor: [1920, 1080], 'ventana-angosta': [500, 700],
};
const PANTALLAS = {
  lista: '', album: '#/lista/sucre-2026', libros: '#/pestana/recopilacion', quechua: '#/pestana/himnario-quechua', ajustes: '#/ajustes', acerca: '#/acerca',
  letra: '#/cancion/coritos/sc-023', himno: '#/cancion/himnos-quechua/himno-quechua-051',
};

/** Lo que está mal en la pantalla que se ve. */
function revisar() {
  const malo = [];
  const ancho = innerWidth;
  const alto = innerHeight;
  if (document.documentElement.scrollWidth > ancho) malo.push('la página se corre hacia el costado');
  for (const caja of document.querySelectorAll('.rollo, .hoja:not([inert]), dialog[open]')) {
    if (caja.scrollWidth > caja.clientWidth + 1) malo.push(`${caja.className || caja.id} se sale hacia el costado`);
  }
  const lugar = document.querySelector('.rollo, .hoja:not([inert])').getBoundingClientRect();
  if (lugar.height < alto * 0.45) malo.push(`queda poco lugar para leer: ${Math.round(lugar.height)} de ${alto}`);
  const ventana = document.querySelector('dialog[open]');
  // El título, el contenido y el menú no se pisan.
  const partes = [...document.querySelectorAll('#app > *')].map((p) => p.getBoundingClientRect());
  partes.forEach((a, i) => partes.slice(i + 1).forEach((b) => {
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) malo.push('hay partes encimadas');
  }));
  for (const b of (ventana || document).querySelectorAll('button, a, input[type=search]')) {
    if (b.closest('[inert]') || b.hidden) continue;
    const c = b.getBoundingClientRect();
    const nombre = b.getAttribute('aria-label') || b.textContent.slice(0, 20);
    if (c.left < -1 || c.right > ancho + 1) malo.push(`${nombre} se sale`);
    if (!b.closest('.rollo, .hoja') && (c.top < -1 || c.bottom > alto + 1)) malo.push(`${nombre} no se ve`);
    if (c.height < 34 || c.width < 34) malo.push(`${nombre} es chico para tocar`);
  }
  return malo;
}

(async () => {
  const navegador = await chromium.launch();
  const fallas = [];
  const uno = async ([nombre, [width, height]]) => {
    const contexto = await navegador.newContext({ viewport: { width, height }, serviceWorkers: 'block', deviceScaleFactor: width < 1000 ? 2 : 1 });
    await contexto.route('**/*', (r) => {
      const url = r.request().url();
      if (/githubusercontent|jsdelivr/.test(url)) return r.fulfill({ body: contenido, headers: { 'access-control-allow-origin': '*' } });
      const archivo = path.join(raiz, new URL(url).pathname.replace(/^\/coritos\//, '') || 'index.html');
      return fs.existsSync(archivo) ? r.fulfill({ body: fs.readFileSync(archivo), contentType: TIPOS[path.extname(archivo)] }) : r.abort();
    });
    await contexto.addInitScript(() => localStorage.setItem('coritos.bienvenida', '1'));
    const pagina = await contexto.newPage();
    pagina.on('pageerror', (e) => fallas.push(`${nombre}: ${e}`));
    const mirar = async (pantalla) => {
      fallas.push(...(await pagina.evaluate(revisar)).map((m) => `${nombre}, ${pantalla}: ${m}`));
      if (carpeta) await pagina.screenshot({ path: path.join(carpeta, `${nombre}-${pantalla}.png`) });
    };
    for (const [pantalla, ruta] of Object.entries(PANTALLAS)) {
      await pagina.goto(`${WEB}?${pantalla}${ruta}`);
      await pagina.locator('.rollo, .hoja').first().waitFor();
      await pagina.evaluate(() => document.fonts.ready);
      await mirar(pantalla);
    }
    // En la última, la letra: las flechas del teclado y la ventana de números.
    const antes = await pagina.locator('h1').innerText();
    await pagina.keyboard.press('ArrowRight');
    assert.notEqual(await pagina.locator('h1').innerText(), antes);
    await pagina.keyboard.press('ArrowLeft');
    assert.equal(await pagina.locator('h1').innerText(), antes);
    await pagina.locator('button[aria-label="Ir a un número"]').click();
    await pagina.keyboard.type('35');
    await mirar('numeros');
    await contexto.close();
  };
  await Promise.all(Object.entries(TAMANOS).map(uno));
  await navegador.close();
  assert.deepEqual(fallas, []);
  console.log(`Bien en ${Object.keys(TAMANOS).length} tamaños.`);
})().catch((error) => { console.error(error); process.exit(1); });
