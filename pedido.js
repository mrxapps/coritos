'use strict';

// Pide los coritos apenas llega la página, sin esperar al resto. contenido.js recibe la respuesta.
const ORIGEN = 'https://raw.githubusercontent.com/m2rodri/coritos-cristianos/main/contenido/coritos.json';
const ESPERA_MS = 25_000;

function pedir(fuente) {
  const corte = new AbortController();
  setTimeout(() => corte.abort(), ESPERA_MS);
  return fetch(fuente, { cache: 'no-cache', signal: corte.signal });
}

let pedidoTemprano = pedir(ORIGEN);
// Si falla, lo ve quien lo usa.
pedidoTemprano.catch(() => {});
