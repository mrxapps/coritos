// Uso: node armar.cjs            junta plantilla.html, los estilos y el código en index.html, y pone la versión en sw.js
//      node armar.cjs --revisar  solo mira que estén al día
// Va todo en un archivo para que, con internet lento, la web se vea apenas llega.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const leer = (archivo) => fs.readFileSync(path.join(__dirname, archivo));
const huella = (texto) => `'sha256-${createHash('sha256').update(texto).digest('base64')}'`;

// El navegador solo acepta el código y los estilos que tengan estas huellas.
const guiones = [];
const estilos = [];
const pagina = leer('plantilla.html').toString()
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, archivo) => {
    const texto = leer(archivo).toString();
    estilos.push(huella(texto));
    return `<style>${texto}</style>`;
  })
  .replace(/<script src="([^"]+)"><\/script>/g, (_, archivo) => {
    const texto = leer(archivo).toString();
    if (/<\/script|<!--/i.test(texto)) throw new Error(`${archivo} tiene texto que cortaría la página`);
    guiones.push(huella(texto));
    return `<script>${texto}</script>`;
  })
  .replace('<!-- AVISO -->', '<!-- Este archivo lo hace armar.cjs: los cambios van en plantilla.html, estilo-app.css y los .js. -->')
  .replace('script-src GUIONES; style-src ESTILOS', () => `script-src ${guiones.join(' ')}; style-src ${estilos.join(' ')}`);

const sw = leer('sw.js').toString();
const suma = createHash('sha256').update(sw.replace(/VERSION = '[^']*'/, '')).update(pagina);
for (const [, archivo] of sw.match(/ARCHIVOS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)) {
  if (archivo !== './') suma.update(leer(archivo));
}
const swNuevo = sw.replace(/VERSION = '[^']*'/, `VERSION = '${suma.digest('hex').slice(0, 10)}'`);

if (process.argv[2] === '--revisar') {
  if (swNuevo !== sw || pagina !== leer('index.html').toString()) throw new Error('Cambió la web: falta correr `node armar.cjs`');
} else {
  fs.writeFileSync(path.join(__dirname, 'index.html'), pagina);
  fs.writeFileSync(path.join(__dirname, 'sw.js'), swNuevo);
}
