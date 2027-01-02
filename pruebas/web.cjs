// Uso: node pruebas/web.cjs ruta/a/coritos.json [carpeta para las imágenes]
// Recorre la web como una persona, en tamaño de Android y de iPhone. Necesita Playwright. No sale a internet.
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const { Cancionero } = require('../cancionero.js');

const contenido = fs.readFileSync(process.argv[2], 'utf8');
const cancionero = new Cancionero(contenido);
const TODAS = cancionero.general.total;
const [, RECOPILACION, QUECHUA] = cancionero.secciones;
const carpeta = process.argv[3];
const raiz = path.join(__dirname, '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

const servidor = http.createServer((pedido, respuesta) => {
  const ruta = new URL(pedido.url, 'http://x').pathname.replace(/^\/coritos\//, '') || 'index.html';
  const archivo = path.join(raiz, ruta);
  if (!archivo.startsWith(raiz) || !fs.existsSync(archivo)) { respuesta.writeHead(404).end(); return; }
  respuesta.writeHead(200, { 'content-type': TIPOS[path.extname(archivo)] || 'text/plain' }).end(fs.readFileSync(archivo));
});

async function probar(navegador, nombre, equipo) {
  const contexto = await navegador.newContext({ ...equipo, locale: 'es-BO' });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', (e) => { errores.push(String(e)); console.error(e); });
  pagina.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) { errores.push(m.text()); console.error(m.text()); } });
  let publicado = () => contenido;
  await contexto.route(/githubusercontent|jsdelivr/, (r) => {
    const texto = publicado();
    return texto === null ? r.abort() : r.fulfill({ body: texto, headers: { 'access-control-allow-origin': '*' } });
  });
  const inicio = `http://localhost:${servidor.address().port}/coritos/`;
  const foto = async (cual) => {
    if (!carpeta) return;
    await pagina.waitForTimeout(250);
    await pagina.screenshot({ path: path.join(carpeta, `${nombre}-${cual}.png`) });
  };
  const ver = (selector, texto) => pagina.locator(selector, texto ? { hasText: texto } : undefined).first().waitFor({ timeout: 4000 });
  const tocar = (selector, texto) => pagina.locator(selector, texto ? { hasText: texto } : undefined).first().tap();
  const titulo = () => pagina.locator('h1').innerText();
  const esperar = (fn, dato) => pagina.waitForFunction(fn, dato, { timeout: 4000 });
  const conTitulo = (t) => esperar((x) => document.querySelector('h1')?.textContent === x, t);
  const arriba = () => pagina.locator('.rollo').evaluate((r) => r.scrollTop);
  const menu = (t) => tocar('.menu button', t);

  // La primera vez sin internet lo dice, y se puede intentar otra vez. Un archivo alterado no se acepta.
  publicado = () => null;
  await pagina.goto(inicio);
  await ver('button', 'Intentar otra vez');
  publicado = () => contenido.replace('Génesis 1:1', 'Otra cosa');
  await tocar('button', 'Intentar otra vez');
  await ver('button', 'Intentar otra vez');
  publicado = () => contenido;
  await tocar('button', 'Intentar otra vez');

  // La bienvenida sale una sola vez.
  await ver('.bienvenida h2', 'Dios te bendiga');
  await foto('bienvenida');
  await tocar('.bienvenida button');
  await pagina.locator('.bienvenida').waitFor({ state: 'hidden' });
  assert.equal(await pagina.locator('.fila').count(), TODAS);
  await foto('lista');

  // Abrir, pasar, agrandar, favorito y volver.
  await pagina.locator('.rollo').evaluate((r) => { r.scrollTop = 3000; });
  await pagina.waitForTimeout(100);
  await tocar('.fila >> nth=70');
  await ver('.recuadro .verso');
  const primero = await titulo();
  await foto('letra');
  await tocar('[aria-label=Siguiente]');
  await esperar((t) => document.querySelector('h1').textContent !== t, primero);
  const segundo = await titulo();
  await tocar('[aria-label=Anterior]');
  await conTitulo(primero);
  const caja = await pagina.locator('.visor').boundingBox();
  const dedo = await contexto.newCDPSession(pagina);
  const deslizar = async (x1, y1, x2, y2, pasos = 8) => {
    const punto = (x, y) => [{ x, y }];
    await dedo.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punto(x1, y1) });
    for (let i = 1; i <= pasos; i++) {
      await dedo.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punto(x1 + ((x2 - x1) * i) / pasos, y1 + ((y2 - y1) * i) / pasos) });
      await pagina.waitForTimeout(16);
    }
    await dedo.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const medio = caja.y + caja.height / 2;
  await deslizar(caja.width * 0.8, medio, caja.width * 0.2, medio);
  await conTitulo(segundo);
  await deslizar(caja.width * 0.2, medio, caja.width * 0.8, medio);
  await conTitulo(primero);
  // Un toque corto hacia el costado no cambia de canción.
  await deslizar(caja.width * 0.5, medio, caja.width * 0.42, medio, 20);
  await pagina.waitForTimeout(300);
  assert.equal(await titulo(), primero);

  await tocar('[aria-label="Letra más grande"]');
  await ver('.porcentaje', '110 %');
  await tocar('[aria-label="Agregar a favoritos"]');
  await ver('[aria-label="Quitar de favoritos"]');
  await tocar('[aria-label=Volver]');
  await ver('.marcada');
  assert(await arriba() > 1000, 'la lista se fue al principio');
  await foto('lista-marcada');

  // Ir a un número, con el teclado propio.
  await tocar('[aria-label="Ir a un número"]');
  await ver('#numeros[open]');
  for (const t of '128') await tocar('.teclas button', t);
  await foto('numeros');
  await tocar('#numeros button', 'Ir');
  await esperar(() => document.querySelector('h1').textContent.startsWith('128. '));
  await tocar('[aria-label="Ir a un número"]');
  await tocar('.teclas button', '5');
  await tocar('#numeros button', 'Ir');
  await esperar(() => document.querySelector('h1').textContent.startsWith('5. '));
  await tocar('[aria-label="Ir a un número"]');
  await pagina.goBack();
  await pagina.locator('#numeros').waitFor({ state: 'hidden' });
  assert((await titulo()).startsWith('5. '));
  await tocar('[aria-label="Ir a un número"]');
  await tocar('#numeros button', 'Cancelar');
  await pagina.locator('#numeros').waitFor({ state: 'hidden' });
  await pagina.goBack();
  await conTitulo('Coritos');

  // Buscar. "Atrás" vuelve a la búsqueda y después a la lista entera.
  await pagina.locator('input[type=search]').fill('jeoba es mi pastor');
  await ver('.grupo', 'Quizás buscabas');
  await pagina.locator('input[type=search]').fill('kusikuni');
  await ver('.hallada');
  await foto('busqueda');
  await tocar('.fila');
  await ver('.hoja .letra');
  await pagina.goBack();
  await ver('.hallada');
  assert.equal(await pagina.locator('input[type=search]').inputValue(), 'kusikuni');
  await pagina.goBack();
  await esperar((n) => document.querySelectorAll('.fila').length === n && !document.querySelector('input').value, TODAS);
  await pagina.locator('input[type=search]').fill('xyzw');
  await ver('.vacio', 'No se encontró');
  await tocar('[aria-label="Borrar búsqueda"]');
  await esperar((n) => document.querySelectorAll('.fila').length === n, TODAS);

  // Recopilación y sus álbumes.
  await menu('Recopilación');
  await ver('.album');
  assert.deepEqual(await pagina.locator('.album b').allInnerTexts(), RECOPILACION.albumes.map((a) => String(a.total)));
  await foto('recopilacion');
  await tocar('.album', 'Cantando y alabando');
  await ver('.grupo', 'Año 2011');
  await foto('album');
  await tocar('.fila');
  await ver('.titulos p', 'Año 2011');
  await pagina.goBack();
  await ver('.tarjeta-marcador');
  // El menú desde adentro lleva a la sección, y "atrás" a la primera.
  await menu('Quechua');
  await conTitulo('Himnario quechua');
  assert.equal(await pagina.locator('.fila').count(), QUECHUA.albumes[0].total);
  await foto('quechua');
  await tocar('.fila >> nth=50');
  await ver('.del-libro .verso');
  await foto('himno');
  await pagina.goBack();
  await tocar('.libros button', 'Coritos');
  await esperar((n) => document.querySelectorAll('.fila').length === n, QUECHUA.albumes[1].total);
  await pagina.goBack();
  await conTitulo('Coritos');

  // Favoritos.
  await menu('Favoritos');
  assert.equal(await pagina.locator('.fila').count(), 1);
  await tocar('.fila');
  await tocar('[aria-label="Quitar de favoritos"]');
  await pagina.goBack();
  await ver('.vacio', 'Toca el corazón');
  await menu('Coritos');
  await conTitulo('Coritos');

  // Ajustes, tema oscuro y "Acerca de".
  await tocar('[aria-label=Ajustes]');
  await tocar('.opcion', 'Oscuro');
  assert(await pagina.evaluate(() => document.documentElement.classList.contains('oscuro')));
  await foto('ajustes');
  assert.equal(await pagina.locator('a.enlace').count(), nombre === 'iphone' ? 0 : 1);
  await tocar('button.enlace', 'Acerca');
  await ver('.ficha', 'Asambleas');
  await foto('acerca');
  // Dos toques muy seguidos no se pasan de largo.
  await pagina.evaluate(() => { const b = document.querySelector('[aria-label=Volver]'); b.click(); b.click(); });
  await conTitulo('Ajustes');
  await tocar('[aria-label=Volver]');
  await conTitulo('Coritos');
  await foto('oscuro');

  // Deslizar hacia abajo busca coritos nuevos.
  await pagina.locator('.rollo').evaluate((r) => { r.scrollTop = 0; });
  const lista = await pagina.locator('.rollo').boundingBox();
  await deslizar(150, lista.y + 60, 152, lista.y + 320, 12);
  await ver('#globo.visible', 'Ya tienes todos los coritos');

  // Un enlace con letra rara, o de una canción que no existe, abre el inicio.
  await pagina.goto(`${inicio}?fbclid=1#/cancion/coritos/no-existe`);
  await conTitulo('Coritos');

  // Sin internet abre igual, con el servidor apagado para la web y los coritos.
  await pagina.evaluate(() => navigator.serviceWorker.ready);
  publicado = () => null;
  await contexto.setOffline(true);
  await pagina.goto(`${inicio}?fbclid=2`);
  await ver('.fila');
  await ver('.tarjeta-marcador');
  await tocar('.menu button', 'Quechua');
  await tocar('.fila');
  await ver('.del-libro .verso');
  await pagina.evaluate(() => document.fonts.ready);
  assert(await pagina.evaluate(() => document.fonts.check('20px Tinos')));
  await pagina.goto(inicio);
  await ver('.fila');
  await pagina.locator('[aria-label=Ajustes]').tap();
  await tocar('button', 'Buscar coritos nuevos');
  await ver('#globo.visible', 'Sin conexión a internet');
  await contexto.setOffline(false);
  publicado = () => contenido;

  // Con la letra al máximo, nada se sale de la pantalla.
  await pagina.evaluate(() => { localStorage.setItem('coritos.tamano', '250'); localStorage.setItem('coritos.tema', 'CLARO'); });
  for (const id of ['himnario-quechua/x', 'coritos/sucre-2026-01', 'himnos-quechua/himno-quechua-051']) {
    await pagina.goto(`${inicio}?a=${id}#/cancion/${id}`);
    await pagina.locator('.fila, .hoja').first().waitFor();
    assert(await pagina.evaluate(() => [...document.querySelectorAll('.hoja')].every((h) => h.scrollWidth <= h.clientWidth)), `${id} se sale`);
  }

  // Llega un corito nuevo (se le saca uno a lo guardado, como si fuera de antes).
  await pagina.goto(`${inicio}?b=1`);
  await ver('.fila');
  await pagina.evaluate(async () => {
    const deposito = await caches.open('coritos-contenido');
    const [clave] = await deposito.keys();
    const viejo = JSON.parse(await (await deposito.match(clave)).text());
    viejo.version -= 1;
    viejo.colecciones[1].albumes[1].canciones.pop();
    await deposito.put(clave, new Response(JSON.stringify(viejo)));
  });
  await pagina.goto(`${inicio}?b=2`);
  await ver('#anuncio[open] h2', 'Se agregó 1 corito');
  await foto('nuevo');
  await tocar('#anuncio button', 'Entendido');
  assert.equal(await pagina.locator('.fila').count(), TODAS);

  assert.deepEqual(errores, []);
  await contexto.close();
  console.log(`Bien en ${nombre}.`);
}

servidor.listen(0, async () => {
  const navegador = await chromium.launch();
  let codigo = 0;
  try {
    // Los dos a la vez, cada uno con su propia memoria.
    await Promise.all([['android', devices['Galaxy S8']], ['iphone', devices['iPhone 13']]].map(([nombre, { defaultBrowserType, ...equipo }]) => (
      probar(navegador, nombre, equipo))));
  } catch (error) {
    console.error(error);
    codigo = 1;
  }
  await navegador.close();
  servidor.close();
  process.exit(codigo);
});
