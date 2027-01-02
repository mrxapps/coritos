// Uso: node pruebas/datos.cjs ruta/a/coritos.json
// Las mismas pruebas del buscador de la app (BusquedaTest.kt), con los coritos publicados.
const assert = require('node:assert');
const fs = require('node:fs');
const { Cancionero, Consulta, tramos } = require('../cancionero.js');

const texto = fs.readFileSync(process.argv[2], 'utf8');
const cancionero = new Cancionero(texto);
const coritos = cancionero.libros[0].canciones;
const buscar = (t, donde = coritos, otras = []) => new Consulta(t).buscarEn(donde, otras);
const titulos = (t) => buscar(t).canciones.map((c) => c.titulo);

for (const t of ['35', '035', '#35', 'n° 35', 'corito 35']) assert.equal(buscar(t).canciones[0].numero, 35, t);
assert.deepEqual(buscar('23').canciones.slice(0, 3).map((c) => c.numero), [23, 230, 231]);
assert(titulos('23').includes('Salmos 23:1 a 6 (#1)'));
assert.equal(buscar('999').canciones.length, 0);

const album = cancionero.listas.find((l) => l.id === 'sucre-2026').canciones;
for (const t of ['2013', 'año 2013']) assert.deepEqual(buscar(t, album).canciones, album.filter((c) => c.grupo === '2013'), t);

const otras = cancionero.general.canciones.filter((c) => c.libro !== cancionero.libros[0].nombre);
const enOtro = buscar('salvawanna', coritos, otras);
assert(enOtro.deOtros);
assert.equal(enOtro.canciones[0].origen, 'Cantando y alabando al Señor, n.º 21');
assert(!buscar('salmo 23', coritos, otras).deOtros);
assert(!buscar('salvawanna', album, coritos).deOtros);

const [general, enLibro, enOtroLibro] = buscar('7', cancionero.general.canciones).canciones;
assert.deepEqual([general.numero, enLibro.numeroEnLibro, enOtroLibro.numeroEnLibro], [7, 7, 7]);

assert.deepEqual(titulos('g').slice(0, 2), ['Génesis 1:1', 'Gálatas 2:20']);
assert(titulos('sal')[0].startsWith('Salmos 1:'));
assert.equal(titulos("JAP'INANKUPAJ")[0], '1ª Timoteo 1:15 (#2)');
assert.equal(titulos('exodo')[0], 'Éxodo 3:2 a 5');
assert.equal(titulos('1ra corintios 13')[0], '1ª Corintios 13:1 a 8');
assert.equal(titulos('salmo23')[0], 'Salmos 23:1 a 6 (#1)');
assert.equal(titulos('juan 3:16')[0], 'San Juan 3:16 (#1)');
assert(titulos('nada pastor jehova').includes('Salmos 23:1 a 6 (#1)'));
assert.equal(titulos('zarza ardia')[0], 'Éxodo 3:2 a 5');
assert(buscar('jeoba es mi pastor').parecidas);
assert.equal(titulos('jeoba es mi pastor')[0], 'Salmos 23:1 a 6 (#1)');
assert(!buscar('jehova').parecidas);
assert.equal(buscar('xyzw').canciones.length, 0);
assert.equal(buscar('  ').canciones, coritos);
const consulta = new Consulta('oro afinado');
assert(consulta.lineaDe(consulta.buscarEn(coritos).canciones[0]).includes('oro afinado'));
assert(consulta.incluye('Afinado'));

// Están todas, una sola vez, y en el orden del archivo.
const crudo = JSON.parse(texto);
const todosLosIds = crudo.colecciones.flatMap((c) => (c.albumes || [c]).flatMap((a) => a.canciones.map((x) => x.id)));
assert.deepEqual(cancionero.todas.map((c) => c.id).sort(), [...todosLosIds].sort());
// El orden nombra también las de quechua, que van en su sección.
const enGeneral = new Set(cancionero.general.canciones.map((c) => c.id));
assert.deepEqual([...enGeneral], crudo.lista.orden.filter((id) => enGeneral.has(id)));
assert.deepEqual(cancionero.general.canciones.map((c) => c.numero), cancionero.general.canciones.map((_, i) => i + 1));
for (const c of cancionero.todas) {
  assert(c.primeraLinea, c.id);
  if (c.comoHimnario) assert(c.soloLetra.length, c.id);
  for (const l of c.letra) assert(!tramos(l).some((t) => /<\/?[a-z]/i.test(t.texto)), `${c.id}: ${l}`);
}
assert.throws(() => new Cancionero('{"formato": 2}'));
console.log(`Bien: ${cancionero.todas.length} canciones, versión ${cancionero.version}.`);
