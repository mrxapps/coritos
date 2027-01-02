// Uso: node pruebas/version.cjs            escribe en sw.js la versión que corresponde a los archivos
//      node pruebas/version.cjs --revisar  solo mira que esté bien
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const raiz = path.join(__dirname, '..');
const sw = fs.readFileSync(path.join(raiz, 'sw.js'), 'utf8');
const archivos = [...sw.match(/ARCHIVOS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((a) => a[1]);
const suma = createHash('sha256').update(sw.replace(/VERSION = '[^']*'/, ''));
for (const archivo of archivos) suma.update(fs.readFileSync(path.join(raiz, archivo === './' ? 'index.html' : archivo)));
const nuevo = sw.replace(/VERSION = '[^']*'/, `VERSION = '${suma.digest('hex').slice(0, 10)}'`);
if (process.argv[2] === '--revisar') {
  if (nuevo !== sw) throw new Error('Cambió la web: falta correr `node pruebas/version.cjs`');
} else {
  fs.writeFileSync(path.join(raiz, 'sw.js'), nuevo);
}
