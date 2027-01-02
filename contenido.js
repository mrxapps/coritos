'use strict';

// De dónde salen los coritos: el mismo archivo que usa la app. Aquí solo se lee; nunca se cambia.

const FUENTES = [
  'https://raw.githubusercontent.com/m2rodri/coritos-cristianos/main/contenido/coritos.json',
  // Una copia en otro servicio, por si GitHub no atiende. Puede estar atrasada unas horas.
  'https://cdn.jsdelivr.net/gh/m2rodri/coritos-cristianos@main/contenido/coritos.json',
];

/** La llave pública con la que la app comprueba los coritos: scripts/llave-coritos.pem. */
const LLAVE = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEIb54+sD4+/UfizXV+TwTA9UX/a58vV2wHzOLta0jOq0a4OgV9rDf/M4GXbBMe6s3Wq2tTXlry836DUEO+V1Bxg==';
const LINEA_FIRMA = /^ *"firma": "((?:[0-9a-f]{2})+)",\n/m;
const DEPOSITO = 'coritos-contenido';

/** La firma viene en DER; el navegador la quiere como dos números de 32 bytes seguidos. */
function firmaCruda(hexadecimal) {
  const der = hexadecimal.match(/../g).map((par) => parseInt(par, 16));
  const cruda = new Uint8Array(64);
  let lugar = 2;
  for (const fin of [32, 64]) {
    const largo = der[lugar + 1];
    const numero = der.slice(lugar + 2, lugar + 2 + largo).slice(-32);
    cruda.set(numero, fin - numero.length);
    lugar += 2 + largo;
  }
  return cruda;
}

async function firmaValida(texto) {
  const linea = texto.match(LINEA_FIRMA);
  if (!linea) return false;
  const llave = await crypto.subtle.importKey('spki', Uint8Array.from(atob(LLAVE), (c) => c.charCodeAt(0)),
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const firmado = new TextEncoder().encode(texto.replace(linea[0], ''));
  return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, llave, firmaCruda(linea[1]), firmado);
}

/** Lo que quedó guardado en este celular, para abrir sin internet. */
async function leerContenido() {
  try {
    const guardado = await (await caches.open(DEPOSITO)).match(FUENTES[0]);
    return guardado ? new Cancionero(await guardado.text()) : null;
  } catch {
    return null;
  }
}

/** Baja los coritos publicados. Lanza un error si no hay internet o si ninguna copia tiene la firma correcta. */
async function bajarContenido(versionActual) {
  let problema;
  for (const fuente of FUENTES) {
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), 25_000);
    try {
      const respuesta = await fetch(fuente, { cache: 'no-cache', signal: corte.signal });
      if (!respuesta.ok) throw new Error(`El servidor respondió ${respuesta.status}`);
      const texto = await respuesta.text();
      if (!await firmaValida(texto)) throw new Error('La firma no es válida');
      const nuevo = new Cancionero(texto);
      if (nuevo.version > versionActual) await guardarContenido(texto);
      return nuevo;
    } catch (error) {
      problema = error;
    } finally {
      clearTimeout(reloj);
    }
  }
  throw problema;
}

async function guardarContenido(texto) {
  try {
    await (await caches.open(DEPOSITO)).put(FUENTES[0], new Response(texto));
  } catch {
    // Sin lugar o en modo incógnito: se ven igual, pero la próxima vez hará falta internet.
  }
}
