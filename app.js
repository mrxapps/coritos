'use strict';

// Las pantallas de la app, en el navegador. Cada una se dibuja entera al abrirla; lo que cambia dentro de ella se cambia en su lugar.

const AJUSTES = 'ajustes';
const ACERCA = 'acerca';
const PESTANA = 'pestana/';
const LISTA = 'lista/';
const CANCION = 'cancion/';
const FAVORITOS = 'favoritos';
const SIN_CORITOS = 'Todavía no hay coritos en esta sección. Cuando se agreguen, aparecerán aquí solos.';
const TAMANO = { minimo: 70, maximo: 250, paso: 10 };
const ENTRE_CONSULTAS_MS = 15 * 60_000;

const raiz = document.getElementById('app');
const nada = new Consulta('');

// ---------- Lo que se recuerda en este celular ----------

function guardar(clave, valor) {
  try { localStorage.setItem(`coritos.${clave}`, valor); } catch { /* Sin permiso para guardar, sirve hasta cerrar. */ }
}

function leerFavoritos() {
  try { return new Set(JSON.parse(leerGuardado('favoritos') || '[]')); } catch { return new Set(); }
}

const acotar = (n) => Math.min(TAMANO.maximo, Math.max(TAMANO.minimo, n));

let cancionero = null;
let favoritos = leerFavoritos();
let tamano = acotar(Number(leerGuardado('tamano')) || 100);
/** Dónde se quedó la persona: "<lista>/<canción>". */
let marcador = leerGuardado('marcador') || '';
let bienvenidaVista = leerGuardado('bienvenida');
let novedades = [];

const marcada = () => marcador.slice(marcador.indexOf('/') + 1);

// ---------- Piezas ----------

/** Un elemento con sus propiedades y lo que lleva dentro. El texto entra como texto, nunca como HTML. */
function el(etiqueta, propiedades = {}, ...hijos) {
  const nuevo = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(propiedades)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (/^al[A-Z]/.test(nombre)) nuevo.addEventListener(nombre.slice(2).toLowerCase(), valor);
    else if (nombre === 'clase') nuevo.className = valor;
    else nuevo.setAttribute(nombre, valor === true ? '' : valor);
  }
  nuevo.append(...hijos.flat(9).filter((h) => h !== null && h !== undefined && h !== false));
  return nuevo;
}

const SVG = 'http://www.w3.org/2000/svg';

function dibujo(trazos, clase = 'icono', lado = 24) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${lado} ${lado}`);
  svg.setAttribute('class', clase);
  svg.setAttribute('aria-hidden', 'true');
  for (const [forma, relleno, grosor] of trazos) {
    const trazo = document.createElementNS(SVG, 'path');
    trazo.setAttribute('d', forma);
    trazo.setAttribute('fill', relleno ? 'currentColor' : 'none');
    trazo.setAttribute('fill-rule', 'evenodd');
    if (grosor) {
      trazo.setAttribute('stroke', 'currentColor');
      trazo.setAttribute('stroke-width', grosor);
    }
    svg.append(trazo);
  }
  return svg;
}

const icono = (nombre, clase) => dibujo(DIBUJOS[nombre], clase);

const boton = (nombre, descripcion, alTocar, activo = true) => el('button', {
  clase: 'boton-icono', type: 'button', 'aria-label': descripcion, alClick: alTocar, disabled: !activo,
}, icono(nombre));

const conEstilo = (linea) => tramos(linea).map(({ texto, negrita, cursiva }) => {
  const dentro = cursiva ? el('i', {}, texto) : texto;
  return negrita ? el('b', {}, dentro) : dentro;
});

/** [texto] con las palabras buscadas en color. */
function resaltado(texto, buscado) {
  if (!buscado.terminos.length) return [texto];
  const partes = [];
  let desde = 0;
  for (const palabra of texto.matchAll(PALABRA)) {
    if (!buscado.incluye(palabra[0])) continue;
    partes.push(texto.slice(desde, palabra.index), el('b', { clase: 'hallada' }, palabra[0]));
    desde = palabra.index + palabra[0].length;
  }
  return [...partes, texto.slice(desde)];
}

const aviso = (texto) => el('p', { clase: 'vacio' }, texto);

// ---------- Por dónde se anda ----------

// Pantallas abiertas, de la primera a la actual, como en la app: "pestana/<id>", "lista/<id>", "cancion/<lista>/<id>"...
// Vacía es la primera pestaña. Cada paso es uno del historial, para que el "atrás" del celular haga lo mismo que en la app.
// [busca]: hay una búsqueda por cerrar. [numeros]: está abierto el teclado para ir a un número.
let paso = { pila: [], n: 0, busca: false, numeros: false };
/** Lo que se hace al terminar de retroceder en el historial, en vez de mostrar esa pantalla. */
let despues = null;
let retrocediendo = false;
/** Lo que recuerda cada pantalla abierta: por dónde iba, qué se buscaba. */
const recuerdos = new Map();

const pantallaDe = (pila) => pila[pila.length - 1] || PESTANA;
const claveDe = (pantalla) => (pantalla.startsWith(CANCION) ? CANCION : pantalla);

function recuerdo(pantalla) {
  const clave = claveDe(pantalla);
  if (!recuerdos.has(clave)) recuerdos.set(clave, { arriba: 0, consulta: '', libro: '', marcadaVista: marcada() });
  return recuerdos.get(clave);
}

function anotarPaso(modo, cambios) {
  paso = { ...paso, busca: false, numeros: false, ...cambios, n: paso.n + (modo === 'push' ? 1 : 0) };
  const ruta = paso.pila.length ? `#/${pantallaDe(paso.pila)}` : location.pathname + location.search;
  history[`${modo}State`](paso, '', ruta);
}

/** Abre una pantalla encima de la actual. Si estaba el teclado de números, ocupa su lugar. */
function abrir(pantalla) {
  if (retrocediendo) return;
  anotarPaso(paso.numeros ? 'replace' : 'push', { pila: [...paso.pila, pantalla] });
  dibujar();
}

function retroceder(pasos = 1, luego = null) {
  // Dos toques seguidos no pueden retroceder dos veces.
  if (retrocediendo) return;
  if (paso.n < pasos || pasos === 0) { luego?.(); return; }
  retrocediendo = true;
  despues = luego;
  history.go(-pasos);
}

const volver = () => retroceder();

function elegirSeccion(id) {
  const pila = id === cancionero.general.id ? [] : [PESTANA + id];
  if (pila.length && paso.n === 1 && !paso.busca) {
    anotarPaso('replace', { pila });
    dibujar();
    return;
  }
  retroceder(paso.n, () => {
    if (pila.length) anotarPaso('push', { pila });
    dibujar();
  });
}

addEventListener('popstate', (evento) => {
  const anterior = paso;
  paso = evento.state || { pila: [], n: 0, busca: false, numeros: false };
  retrocediendo = false;
  // Lo que se cierra se olvida: al entrar de nuevo, empieza desde arriba.
  for (const pantalla of anterior.pila.slice(paso.pila.length)) recuerdos.delete(claveDe(pantalla));
  if (anterior.busca && !paso.busca) recuerdo(pantallaDe(paso.pila)).consulta = '';
  const pendiente = despues;
  despues = null;
  if (pendiente) pendiente();
  else if (cancionero) dibujar();
});

// ---------- Listas ----------

const listaFavoritas = () => new Coleccion({
  id: FAVORITOS, nombre: 'Favoritos', canciones: cancionero.todas.filter((c) => favoritos.has(c.id)),
});

const coleccion = (id) => (id === FAVORITOS ? listaFavoritas() : cancionero.listas.find((l) => l.id === id));

const abrirCancion = (lista, cancion) => abrir(`${CANCION}${lista.id}/${cancion.id}`);

/** Una canción que se encontró al buscar puede ser de otro libro. */
const abrirHallada = (lista, cancion) => abrirCancion(lista.tiene(cancion.id) ? lista : cancionero.listaDe(cancion.id), cancion);

function tarjetaMarcador(lista, decirLibro) {
  const cancion = lista.canciones.find((c) => c.id === marcada());
  if (!cancion) return null;
  return el('button', { clase: 'tarjeta-marcador', type: 'button', alClick: () => abrirCancion(lista, cancion) },
    icono('marcador', 'icono azul'),
    el('span', {},
      el('small', {}, 'Sigue donde te quedaste'),
      el('strong', {}, cancion.tituloCompleto),
      decirLibro && el('small', {}, `De: ${cancion.libro || lista.titulo}`)));
}

function fila(cancion, buscado, alTocar) {
  const buscando = buscado.terminos.length > 0;
  const esMarcada = cancion.id === marcada();
  const datos = [
    (buscando || cancion.decirLibro) && cancion.origen,
    buscando && cancion.grupo && nombreGrupo(cancion.grupo),
  ].filter(Boolean);
  // Sin buscar va un solo renglón, para que entren más: el libro o, dentro de un libro, el tono o el comienzo.
  const conLinea = buscando || !datos.length || cancionero.completa;
  return el('button', { clase: esMarcada ? 'fila marcada' : 'fila', type: 'button', 'data-id': cancion.id, alClick: alTocar },
    el('span', { clase: 'numero' }, cancion.numero ?? '♪'),
    el('span', { clase: 'datos' },
      el('span', { clase: 'textos' },
        el('span', { clase: 'titulo' }, resaltado(cancion.titulo, buscado)),
        conLinea && el('span', { clase: 'linea' }, resaltado((!buscando && cancion.tonos[0]) || buscado.lineaDe(cancion), buscado)),
        datos.length > 0 && el('span', { clase: 'origen' }, datos.join(' · ')),
        esMarcada && el('span', { clase: 'aqui' }, icono('marcador'), 'Estás aquí')),
      favoritos.has(cancion.id) && el('span', { clase: 'corazon', role: 'img', 'aria-label': 'Favorito' }, icono('favorito'))));
}

/** El buscador y, debajo, las canciones de [lista]. [encabezado] va arriba mientras no se busca. */
function listaCanciones(lista, memoria, avisoVacio, encabezado = null) {
  if (!lista.canciones.length) return [aviso(avisoVacio)];
  const propias = new Set(lista.canciones.map((c) => c.id));
  const otras = cancionero.todas.filter((c) => !propias.has(c.id));
  const rollo = el('div', { clase: 'rollo' });
  rollo.addEventListener('scroll', () => { memoria.arriba = rollo.scrollTop; }, { passive: true });

  const campo = el('input', {
    type: 'search', placeholder: 'Número o palabra', 'aria-label': 'Número o palabra', enterkeyhint: 'search',
    // Sin corrector: cambiaría las palabras en quechua.
    autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false',
  });
  campo.value = memoria.consulta;
  const borrar = boton('cerrar', 'Borrar búsqueda', () => { campo.value = ''; buscar(); campo.focus(); });

  function llenar() {
    const buscado = new Consulta(memoria.consulta);
    const buscando = buscado.terminos.length > 0;
    const hallazgo = buscado.buscarEn(lista.canciones, otras);
    borrar.hidden = !memoria.consulta;
    const filaDe = (c) => fila(c, buscado, () => abrirHallada(lista, c));
    const partes = [];
    if (!hallazgo.canciones.length) {
      partes.push(aviso(`No se encontró “${memoria.consulta.trim()}”.`));
    } else if (buscando) {
      if (hallazgo.deOtros) {
        partes.push(el('h2', { clase: 'grupo' },
          `No está en ${lista.titulo}. ${hallazgo.parecidas ? 'Quizás buscabas, de otro libro:' : 'Se encontró en otro libro:'}`));
      } else if (hallazgo.parecidas) {
        partes.push(el('h2', { clase: 'grupo' }, 'Quizás buscabas'));
      }
      partes.push(el('div', { clase: 'resultados' }, hallazgo.canciones.map(filaDe)));
    } else {
      partes.push(encabezado);
      // Cada título se queda arriba mientras se recorren sus canciones.
      let seccion;
      let grupo;
      for (const cancion of lista.canciones) {
        if (!grupo || cancion.seccion !== seccion) {
          seccion = cancion.seccion;
          grupo = el('section', {}, seccion && el('h2', { clase: 'grupo' }, seccion));
          partes.push(grupo);
        }
        grupo.append(filaDe(cancion));
      }
    }
    rollo.replaceChildren(...partes.filter(Boolean));
  }

  function buscar() {
    memoria.consulta = campo.value;
    memoria.arriba = 0;
    // Con "atrás" primero se deja de buscar; recién después se sale de la lista.
    if (campo.value && !paso.busca) anotarPaso('push', { busca: true });
    llenar();
    rollo.scrollTop = 0;
  }

  campo.addEventListener('input', buscar);
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') campo.blur(); });
  // Al recorrer los resultados, el teclado deja libre la pantalla.
  rollo.addEventListener('touchmove', () => campo.blur(), { passive: true });
  llenar();
  alMostrar.push(() => {
    rollo.scrollTop = memoria.arriba;
    // Al volver de una letra después de pasar a otras, la lista muestra la última.
    if (memoria.marcadaVista === marcada()) return;
    memoria.marcadaVista = marcada();
    const suya = rollo.querySelector('.marcada');
    if (!suya) return;
    const marco = rollo.getBoundingClientRect();
    const caja = suya.getBoundingClientRect();
    if (caja.top < marco.top + marco.height / 8 || caja.bottom > marco.bottom) rollo.scrollTop += caja.top - marco.top - marco.height / 3;
  });

  return [
    el('div', { clase: 'busqueda' },
      el('label', { clase: 'buscador' }, icono('buscar'), campo, borrar),
      lista.numerada && el('button', { clase: 'boton-numeros', type: 'button', 'aria-label': 'Ir a un número', alClick: abrirNumeros }, icono('teclado'))),
    rollo,
  ];
}

// ---------- Ir a un número ----------

const ventana = document.getElementById('numeros');

function abrirNumeros() {
  if (retrocediendo || paso.numeros) return;
  anotarPaso('push', { busca: paso.busca, numeros: true });
  mostrarNumeros();
}

function mostrarNumeros() {
  const pantalla = pantallaDe(paso.pila);
  const lista = listaALaVista(pantalla);
  if (!lista?.numerada) { volver(); return; }
  let numero = '';
  const titulo = el('h2', { 'aria-live': 'polite' });
  const detalle = el('p', { 'aria-live': 'polite' });
  const ir = el('button', { clase: 'boton-texto', type: 'button', alClick: () => {
    const elegida = elegidaDe();
    if (!elegida) return;
    if (!pantalla.startsWith(CANCION)) { abrirCancion(lista, elegida); return; }
    retroceder(1, () => irA(lista, elegida));
  } }, 'Ir');
  const elegidaDe = () => lista.canciones.find((c) => String(c.numero) === numero);
  const poner = (tecla) => {
    numero = tecla === '⌫' ? numero.slice(0, -1) : (numero + tecla).slice(0, 4);
    const elegida = elegidaDe();
    titulo.textContent = numero || 'Número';
    detalle.textContent = elegida ? elegida.titulo : numero ? 'No existe ese número' : `Escribe el número del ${lista.cada}`;
    ir.disabled = !elegida;
  };
  poner('');
  ventana.onkeydown = (e) => {
    if (/^\d$/.test(e.key)) poner(e.key);
    else if (e.key === 'Backspace') poner('⌫');
    else if (e.key === 'Enter') ir.click();
    else return;
    e.preventDefault();
  };
  ventana.replaceChildren(titulo, detalle,
    el('div', { clase: 'teclas' }, [...'123456789⌫0'].map((tecla) => el('button', {
      type: 'button', 'aria-label': tecla === '⌫' ? 'Borrar' : null, alClick: () => poner(tecla),
    }, tecla))),
    el('div', { clase: 'acciones' }, el('button', { clase: 'boton-texto', type: 'button', alClick: volver }, 'Cancelar'), ir));
  if (!ventana.open) ventana.showModal();
}

// Con "atrás" o tocando afuera se cierra igual que con "Cancelar".
ventana.addEventListener('cancel', (e) => { e.preventDefault(); volver(); });
// Algunos navegadores cierran la ventana sin preguntar.
ventana.addEventListener('close', () => { if (paso.numeros) volver(); });
ventana.addEventListener('click', (e) => { if (e.target === ventana) volver(); });

// ---------- Una canción ----------

/** La letra con sus marcas ("*", "Coro:") en un margen aparte, como en el libro. */
function letra(lineas) {
  const estrofas = [[]];
  for (const linea of lineas) {
    if (linea === '') estrofas.push([]); else estrofas[estrofas.length - 1].push(linea);
  }
  return estrofas.filter((e) => e.length).map((estrofa) => {
    // El margen es tan ancho como la marca más larga de la estrofa.
    const marca = Math.max(1, ...estrofa.map((l) => (l.includes('\t') ? textoPlano(l.slice(0, l.indexOf('\t'))).length : 0)));
    const caja = el('div', { clase: 'estrofa' }, estrofa.map((linea) => {
      if (!linea.includes('\t')) return el('p', {}, conEstilo(linea));
      const margen = linea.slice(0, linea.indexOf('\t'));
      return el('p', { clase: 'con-margen' },
        el('span', { clase: margen.includes('Coro') ? 'margen coro' : 'margen' }, conEstilo(margen)),
        el('span', { clase: 'verso' }, conEstilo(linea.slice(linea.indexOf('\t') + 1))));
    }));
    caja.style.setProperty('--margen', `${0.6 + 0.5 * marca}em`);
    return caja;
  });
}

let sonando = null;

function callar() {
  if (sonando) sonando.pause();
  sonando = null;
}

function barraAudio(url) {
  const dice = el('span', {}, url ? 'Escuchar' : 'Audio no disponible');
  const redondo = el('span', { clase: 'redondo' }, icono('reproducir'));
  const barra = el('button', { clase: 'audio', type: 'button', disabled: !url }, redondo, dice);
  if (!url) return barra;
  let audio = null;
  const estado = (texto, dibujoNuevo = 'reproducir') => { dice.textContent = texto; redondo.replaceChildren(icono(dibujoNuevo)); };
  barra.addEventListener('click', () => {
    if (sonando && sonando === audio) { callar(); return; }
    callar();
    if (!audio || audio.error) {
      audio = new Audio(url);
      audio.addEventListener('playing', () => estado('Pausar', 'pausa'));
      audio.addEventListener('pause', () => { if (!audio.error) estado('Escuchar'); });
      audio.addEventListener('ended', callar);
    }
    sonando = audio;
    estado('Cargando el audio…');
    const este = audio;
    este.play().catch((error) => {
      if (error.name === 'AbortError') return;
      if (sonando === este) sonando = null;
      estado('No se pudo reproducir. Revisa tu conexión a internet.');
    });
  });
  return barra;
}

function hoja(cancion) {
  if (!cancion) return el('div', { clase: 'hoja', inert: true });
  const clase = cancion.tipoDeLibro ? 'letra del-libro' : 'letra';
  return el('div', { clase: 'hoja' },
    cancion.origen && el('p', { clase: 'origen' }, cancion.origen),
    cancion.comoHimnario
      ? [
        barraAudio(cancion.audio),
        el('div', { clase: `himno ${clase}` },
          cancion.tonos.map((t) => el('p', { clase: 'tono' }, t)),
          el('hr'),
          el('div', { clase: 'versos' }, letra(cancion.soloLetra)),
          cancion.autor && el('p', { clase: 'autor' }, cancion.autor)),
      ]
      : el('div', { clase: `recuadro ${clase}` }, dibujo(DIBUJOS.hojas, 'hojas', 200), letra(cancion.letra)));
}

function irA(lista, cancion) {
  const pila = [...paso.pila.slice(0, -1), `${CANCION}${lista.id}/${cancion.id}`];
  anotarPaso('replace', { pila });
  dibujar();
}

function botonesTamano(alCambiar = () => {}) {
  const dice = el('span', { clase: 'porcentaje', 'aria-live': 'polite' });
  const cambiar = (diferencia) => {
    tamano = acotar(tamano + diferencia);
    guardar('tamano', tamano);
    pintar();
    alCambiar();
  };
  const menos = el('button', { clase: 'boton-tamano', type: 'button', 'aria-label': 'Letra más chica', alClick: () => cambiar(-TAMANO.paso) }, 'A−');
  const mas = el('button', { clase: 'boton-tamano', type: 'button', 'aria-label': 'Letra más grande', alClick: () => cambiar(TAMANO.paso) }, 'A+');
  function pintar() {
    dice.textContent = `${tamano} %`;
    menos.disabled = tamano <= TAMANO.minimo;
    mas.disabled = tamano >= TAMANO.maximo;
    document.documentElement.style.setProperty('--tamano', tamano / 100);
  }
  pintar();
  return [menos, dice, mas];
}

let cancionAnterior = null;

function pantallaCancion(pantalla) {
  const [origen, id] = pantalla.slice(CANCION.length).split('/');
  const lista = coleccion(origen) || cancionero.listaDe(id);
  // Con el número que tiene en esa lista. Puede faltar si se le acaba de quitar el corazón.
  const posicion = lista.canciones.findIndex((c) => c.id === id);
  const cancion = lista.canciones[posicion] || cancionero.todas.find((c) => c.id === id);
  if (!cancion) return null;
  marcador = `${origen}/${id}`;
  guardar('marcador', marcador);
  const anterior = posicion < 0 ? null : lista.canciones[posicion - 1];
  const siguiente = posicion < 0 ? null : lista.canciones[posicion + 1];

  const corazon = boton('favorito_borde', '', () => {
    if (favoritos.has(id)) favoritos.delete(id); else favoritos.add(id);
    guardar('favoritos', JSON.stringify([...favoritos]));
    pintarCorazon();
  });
  function pintarCorazon() {
    const es = favoritos.has(id);
    corazon.replaceChildren(icono(es ? 'favorito' : 'favorito_borde'));
    corazon.setAttribute('aria-label', es ? 'Quitar de favoritos' : 'Agregar a favoritos');
  }
  pintarCorazon();

  const central = hoja(cancion);
  const tira = el('div', { clase: 'tira' }, hoja(anterior), central, hoja(siguiente));
  for (const lado of [tira.firstChild, tira.lastChild]) {
    lado.inert = true;
    lado.setAttribute('aria-hidden', 'true');
  }
  deslizable(tira, anterior && (() => irA(lista, anterior)), siguiente && (() => irA(lista, siguiente)));

  const memoria = recuerdo(pantalla);
  if (memoria.id !== id) Object.assign(memoria, { id, arriba: 0 });
  central.addEventListener('scroll', () => { memoria.arriba = central.scrollTop; }, { passive: true });
  alMostrar.push(() => { central.scrollTop = memoria.arriba; });

  const visor = el('div', { clase: 'visor' }, tira);
  const cambioDeGrupo = cancionAnterior && cancionAnterior.lista === lista.id && cancion.seccion && cancion.seccion !== cancionAnterior.cancion.seccion;
  if (cambioDeGrupo) {
    // En el mismo libro basta con decir el año.
    const grupo = cancion.grupo && nombreGrupo(cancion.grupo);
    const corto = grupo && cancion.libro === cancionAnterior.cancion.libro && cancion.seccion.endsWith(grupo);
    visor.append(el('p', { clase: 'otro-grupo' }, corto ? grupo : cancion.seccion));
  }
  cancionAnterior = { lista: lista.id, cancion };

  return marco(cancion.tituloCompleto, {
    subtitulo: cancion.grupo && nombreGrupo(cancion.grupo),
    acciones: [lista.numerada && boton('teclado', 'Ir a un número', abrirNumeros), corazon],
    abajo: el('footer', { clase: 'barra-cancion' },
      el('div', { clase: 'pasar' },
        boton('anterior', 'Anterior', () => irA(lista, anterior), !!anterior),
        el('button', { clase: 'boton-texto', type: 'button', 'aria-label': 'Volver a la lista', alClick: volver },
          icono('lista'), posicion < 0 ? '' : `${posicion + 1} de ${lista.canciones.length}`),
        boton('siguiente', 'Siguiente', () => irA(lista, siguiente), !!siguiente)),
      el('div', { clase: 'tamanos' }, botonesTamano())),
  }, visor);
}

// En una computadora, también con las flechas del teclado.
addEventListener('keydown', (e) => {
  const boton = { ArrowLeft: 'Anterior', ArrowRight: 'Siguiente' }[e.key];
  if (!boton || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector('dialog[open]')) return;
  document.querySelector(`.pasar [aria-label=${boton}]:not(:disabled)`)?.click();
});

/** Pasa a otra canción deslizando hacia los costados. Hacia arriba y abajo se ocupa el navegador. */
function deslizable(tira, alAnterior, alSiguiente) {
  let inicio = null;
  let corrido = 0;
  let yendo = false;
  const mover = (x) => { tira.style.transform = `translateX(calc(-100% / 3 + ${x}px))`; };
  const soltar = (cancelado) => {
    if (!inicio) return;
    const veloz = Math.abs(corrido) / Math.max(1, performance.now() - inicio.hora) > 0.4 && Math.abs(corrido) > 30;
    const ancho = tira.clientWidth / 3;
    const alIr = corrido > 0 ? alAnterior : alSiguiente;
    inicio = null;
    if (!yendo) return;
    tira.classList.add('suelta');
    if (!cancelado && alIr && (veloz || Math.abs(corrido) > ancho / 3)) {
      mover(corrido > 0 ? ancho : -ancho);
      setTimeout(() => { if (tira.isConnected) alIr(); }, 190);
    } else {
      yendo = false;
      mover(0);
    }
  };
  tira.addEventListener('pointerdown', (e) => {
    if (yendo || !e.isPrimary || e.pointerType === 'mouse') return;
    tira.classList.remove('suelta');
    inicio = { x: e.clientX, y: e.clientY, hora: performance.now() };
    corrido = 0;
  });
  tira.addEventListener('pointermove', (e) => {
    if (!inicio || !e.isPrimary) return;
    const x = e.clientX - inicio.x;
    if (!yendo) {
      if (Math.abs(x) < 10 || Math.abs(x) < Math.abs(e.clientY - inicio.y)) return;
      yendo = true;
      tira.setPointerCapture(e.pointerId);
    }
    // En la primera y la última cede un poco, para que se note que no hay más.
    corrido = (x > 0 ? alAnterior : alSiguiente) ? x : x / 4;
    mover(corrido);
  });
  tira.addEventListener('pointerup', () => soltar(false));
  tira.addEventListener('pointercancel', () => soltar(true));
}

// ---------- Las otras pantallas ----------

function menu() {
  const seccion = [...paso.pila].reverse().find((p) => p.startsWith(PESTANA))?.slice(PESTANA.length);
  // Ajustes y "Acerca de la app" no son parte de ninguna sección.
  const actual = paso.pila.includes(AJUSTES) ? null : seccion || cancionero.general.id;
  const uno = (id, nombre, comun, lleno, propio) => {
    const elegida = id === actual;
    const suyo = propio ? dibujo([[elegida ? propio.lleno : propio.dibujo, elegida, 1.8]]) : icono(elegida ? lleno : comun);
    return el('button', { type: 'button', 'aria-current': elegida ? 'page' : null, alClick: () => elegirSeccion(id) },
      el('span', { clase: 'pastilla' }, suyo), el('span', { clase: 'nombre' }, nombre));
  };
  return el('nav', { clase: 'menu', 'aria-label': 'Secciones' },
    cancionero.secciones.map((s) => {
      const dibujoDe = s.aparte ? 'quechua' : s.albumes ? 'album' : 'libro';
      return uno(s.id, s.nombre, dibujoDe, `${dibujoDe}_lleno`, s.icono);
    }),
    uno(FAVORITOS, 'Favoritos', 'favorito_borde', 'favorito'));
}

/** Una pantalla con su barra arriba, que tiene la flecha para volver. */
function marco(titulo, { subtitulo = null, acciones = [], abajo = menu() } = {}, ...contenido) {
  return [
    el('header', { clase: 'barra' },
      boton('atras', 'Volver', volver),
      el('div', { clase: subtitulo ? 'titulos con-subtitulo' : 'titulos' }, el('h1', {}, titulo), subtitulo && el('p', {}, subtitulo)),
      acciones),
    el('main', {}, contenido),
    abajo,
  ];
}

/** El libro elegido en una sección con varios, como la de quechua. */
const libroElegido = (seccion, memoria) => seccion.albumes.find((l) => l.id === memoria.libro) || seccion.albumes[0];

/** La lista de canciones que se está viendo, o en la que está la canción. */
function listaALaVista(pantalla) {
  if (pantalla.startsWith(CANCION)) {
    const [origen, id] = pantalla.slice(CANCION.length).split('/');
    return coleccion(origen) || cancionero.listaDe(id);
  }
  if (pantalla.startsWith(LISTA)) return coleccion(pantalla.slice(LISTA.length));
  const seccion = coleccion(pantalla.slice(PESTANA.length)) || cancionero.general;
  return seccion.aparte ? libroElegido(seccion, recuerdo(pantalla)) : seccion;
}

function pantallaSeccion(pantalla) {
  const id = pantalla.slice(PESTANA.length);
  const seccion = id ? coleccion(id) : cancionero.general;
  if (!seccion) return null;
  const memoria = recuerdo(pantalla);
  const abierto = seccion.aparte ? libroElegido(seccion, memoria) : seccion;
  let contenido;
  if (seccion.aparte) {
    contenido = [
      seccion.albumes.length > 1 && el('div', { clase: 'libros' }, seccion.albumes.map((libro) => el('button', {
        type: 'button',
        'aria-pressed': String(libro === abierto),
        alClick: () => {
          if (libro === abierto || retrocediendo) return;
          memoria.libro = libro.id;
          dibujar();
        },
      }, libro.clase))),
      // Cada libro recuerda por dónde iba.
      abierto ? listaCanciones(abierto, memoriaDeLibro(memoria, abierto), SIN_CORITOS) : aviso(SIN_CORITOS),
    ];
  } else if (seccion.albumes) {
    const rollo = el('div', { clase: 'rollo albumes' }, seccion.albumes.map((album) => el('button', {
      clase: 'album', type: 'button', alClick: () => abrir(LISTA + album.id),
    }, el('span', {}, el('strong', {}, album.nombre), album.detalle && el('span', { clase: 'detalle' }, album.detalle)),
    album.total > 0 && el('b', {}, album.total))));
    rollo.addEventListener('scroll', () => { memoria.arriba = rollo.scrollTop; }, { passive: true });
    alMostrar.push(() => { rollo.scrollTop = memoria.arriba; });
    contenido = [seccion.albumes.length ? rollo : aviso('Todavía no hay álbumes. Cuando se agreguen, aparecerán aquí solos.')];
  } else if (id === FAVORITOS) {
    contenido = listaCanciones(seccion, memoria, 'Toca el corazón de un corito para guardarlo aquí.');
  } else {
    // Se vuelve a la lista en la que estaba, si la canción sigue en ella.
    const origen = coleccion(marcador.slice(0, marcador.indexOf('/')));
    const suya = origen?.tiene(marcada()) ? origen : cancionero.listaDe(marcada());
    contenido = listaCanciones(seccion, memoria, SIN_CORITOS, tarjetaMarcador(suya, true));
  }
  return [
    el('header', { clase: 'portada' },
      el('div', {}, el('h1', {}, seccion.titulo), el('p', {}, (abierto || seccion).cuantas)),
      boton('ajustes', 'Ajustes', () => abrir(AJUSTES))),
    el('main', {}, contenido),
    menu(),
  ];
}

function memoriaDeLibro(memoria, libro) {
  memoria.libros ||= {};
  const suya = memoria.libros[libro.id] ||= { arriba: 0, consulta: '', marcadaVista: marcada() };
  // "Atrás" olvida la búsqueda de la sección: aquí está la de cada libro.
  if (!paso.busca && !paso.numeros) suya.consulta = '';
  return suya;
}

function pantallaLista(pantalla) {
  const lista = coleccion(pantalla.slice(LISTA.length));
  if (!lista) return null;
  return marco(lista.nombre, {}, listaCanciones(lista, recuerdo(pantalla), SIN_CORITOS, tarjetaMarcador(lista, false)));
}

function pantallaAjustes() {
  const actual = leerGuardado('tema') || 'CLARO';
  const temas = [['CLARO', 'Blanco'], ['OSCURO', 'Oscuro'], ['AUTOMATICO', 'Automático']];
  return marco('Ajustes', {}, el('div', { clase: 'rollo ajustes' },
    el('h2', {}, 'Tema'),
    el('div', { role: 'radiogroup', 'aria-label': 'Tema' }, temas.map(([valor, nombre]) => {
      const punto = el('input', { type: 'radio', name: 'tema', value: valor, checked: valor === actual });
      punto.addEventListener('change', () => { guardar('tema', valor); pintarTema(); });
      return el('label', { clase: 'opcion' }, punto, nombre);
    })),
    el('hr'),
    el('h2', {}, 'Tamaño de la letra'),
    el('div', { clase: 'tamanos juntos' }, botonesTamano()),
    el('p', { clase: 'muestra' }, 'Así se verá la letra'),
    el('hr'),
    el('h2', {}, 'Coritos nuevos'),
    el('p', { clase: 'suave' }, 'Los coritos nuevos llegan solos cuando hay internet.'),
    el('button', { clase: 'boton-borde', type: 'button', alClick: refrescar }, 'Buscar coritos nuevos'),
    el('hr'),
    // En iPhone no se puede instalar.
    !/iPhone|iPad|iPod/.test(navigator.userAgent) && el('a', { clase: 'enlace', href: 'descargar.html' },
      'Descargar la app para Android', icono('siguiente')),
    el('button', { clase: 'enlace', type: 'button', alClick: () => abrir(ACERCA) }, 'Acerca de la app', icono('siguiente'))));
}

function pantallaAcerca() {
  return marco('Acerca de la app', {}, el('div', { clase: 'rollo acerca' },
    el('img', { src: 'icono-192.png', alt: '', width: 104, height: 104 }),
    el('h2', { clase: 'nombre-app' }, 'Coritos Taquiycuna'),
    el('p', { clase: 'suave' }, 'Versión web'),
    cancionero.presentacion.map((ficha) => el('section', {},
      ficha.titulo && el('h2', {}, ficha.titulo),
      el('div', { clase: ficha.centrada ? 'ficha centrada' : 'ficha' }, ficha.texto.map((p) => el('p', {}, conEstilo(p))))))));
}

// ---------- Dibujar ----------

/** Lo que se hace apenas la pantalla nueva está puesta, como volver a donde estaba la lista. */
let alMostrar = [];

function dibujar() {
  const pantalla = pantallaDe(paso.pila);
  callar();
  alMostrar = [];
  if (!pantalla.startsWith(CANCION)) cancionAnterior = null;
  let partes = null;
  if (pantalla === AJUSTES) partes = pantallaAjustes();
  else if (pantalla === ACERCA) partes = pantallaAcerca();
  else if (pantalla.startsWith(CANCION)) partes = pantallaCancion(pantalla);
  else if (pantalla.startsWith(LISTA)) partes = pantallaLista(pantalla);
  else if (pantalla.startsWith(PESTANA)) partes = pantallaSeccion(pantalla);
  if (!partes) {
    // Un enlace viejo o una canción que se quitó: se muestra el inicio.
    anotarPaso('replace', { pila: [] });
    dibujar();
    return;
  }
  raiz.className = pantalla.startsWith(CANCION) ? 'en-cancion' : '';
  raiz.replaceChildren(...partes.filter(Boolean));
  for (const hacer of alMostrar) hacer();
  if (paso.numeros) mostrarNumeros(); else if (ventana.open) ventana.close();
  avisar();
}

const anuncio = document.getElementById('anuncio');

/** La bienvenida y los coritos nuevos esperan a que se salga de la letra, para no taparla mientras se canta. */
function avisar() {
  if (anuncio.open || pantallaDe(paso.pila).startsWith(CANCION) || paso.numeros) return;
  const { bienvenida } = cancionero;
  if (bienvenida?.id && bienvenida.id !== bienvenidaVista) {
    anuncio.onclose = () => { bienvenidaVista = bienvenida.id; guardar('bienvenida', bienvenida.id); setTimeout(avisar); };
    anuncio.className = 'bienvenida';
    anuncio.replaceChildren(
      el('img', { src: 'icono-192.png', alt: '', width: 76, height: 76 }),
      el('h2', {}, bienvenida.titulo),
      bienvenida.texto.map((p) => el('p', {}, conEstilo(p))).reduce((caja, p) => { caja.append(p); return caja; }, el('div')),
      el('button', { clase: 'boton-lleno', type: 'button', alClick: () => anuncio.close() }, bienvenida.boton || 'Empezar'));
    anuncio.showModal();
  } else if (novedades.length) {
    const total = novedades.reduce((suma, l) => suma + l.canciones.length, 0);
    anuncio.onclose = () => { novedades = []; };
    anuncio.className = '';
    anuncio.replaceChildren(
      el('h2', {}, total === 1 ? 'Se agregó 1 corito' : `Se agregaron ${total} coritos`),
      el('div', { clase: 'nuevos' }, novedades.map((l) => [el('b', {}, l.nombre), ...l.canciones.map((c) => el('p', {}, `• ${c.titulo}`))]).flat()),
      el('div', { clase: 'acciones' }, el('button', { clase: 'boton-texto', type: 'button', alClick: () => anuncio.close() }, 'Entendido')));
    anuncio.showModal();
  }
}

const globo = document.getElementById('globo');
let relojGlobo = 0;

function decir(texto) {
  globo.textContent = texto;
  globo.classList.add('visible');
  clearTimeout(relojGlobo);
  relojGlobo = setTimeout(() => globo.classList.remove('visible'), 2500);
}

// ---------- Coritos nuevos ----------

let busquedaEnCurso = null;
let ultimaConsulta = 0;

/** Trae lo publicado. Responde si cambió algo; lanza un error si no se pudo. */
function actualizar() {
  busquedaEnCurso ||= (async () => {
    try {
      const nuevo = await bajarContenido(cancionero?.version ?? 0);
      ultimaConsulta = Date.now();
      if (cancionero && nuevo.version <= cancionero.version) return false;
      if (cancionero) novedades = novedades.concat(nuevo.nuevasDesde(cancionero));
      mostrar(nuevo);
      return true;
    } finally {
      busquedaEnCurso = null;
    }
  })();
  return busquedaEnCurso;
}

function mostrar(nuevo) {
  const primera = !cancionero;
  const cambiar = () => {
    cancionero = nuevo;
    dibujar();
    // Deja listo el buscador antes de que se escriba la primera letra.
    setTimeout(() => cancionero.todas.forEach((c) => c.indice), 300);
  };
  const campo = document.activeElement;
  // Mientras se escribe en el buscador o se pasa de canción no se cambia nada.
  if (!primera && campo?.type === 'search') campo.addEventListener('blur', () => setTimeout(cambiar), { once: true });
  else if (!primera && (retrocediendo || document.querySelector('.tira.suelta'))) setTimeout(cambiar, 400);
  else cambiar();
}

const circulo = document.getElementById('circulo');
let refrescando = false;

/** Busca coritos nuevos porque la persona lo pidió, y le dice qué pasó. */
async function refrescar() {
  if (refrescando) return;
  refrescando = true;
  circulo.style.transform = '';
  circulo.classList.add('girando');
  try {
    const cambio = await actualizar();
    decir(novedades.length ? 'Llegaron coritos nuevos' : cambio ? 'Coritos actualizados' : 'Ya tienes todos los coritos');
  } catch {
    decir('Sin conexión a internet');
  }
  refrescando = false;
  circulo.classList.remove('girando');
}

// Deslizar hacia abajo, con la lista arriba del todo, busca coritos nuevos.
let tiron = null;
raiz.addEventListener('touchstart', (e) => {
  const rollo = e.target.closest('.rollo, .hoja');
  tiron = rollo && rollo.scrollTop <= 0 && e.touches.length === 1 && !refrescando
    ? { x: e.touches[0].clientX, y: e.touches[0].clientY, largo: 0, rollo } : null;
}, { passive: true });
raiz.addEventListener('touchmove', (e) => {
  if (!tiron) return;
  const y = e.touches[0].clientY - tiron.y;
  // Si empezó hacia arriba o hacia un costado, es otra cosa.
  if (e.touches.length > 1 || (!tiron.largo && (y < 0 || Math.abs(e.touches[0].clientX - tiron.x) > y)) || tiron.rollo.scrollTop > 0) {
    tiron = null;
    circulo.style.transform = '';
    return;
  }
  tiron.largo = y;
  if (y > 12) circulo.style.transform = `translate(-50%, ${Math.min(y / 2, 90) - 60}px) rotate(${y * 2}deg)`;
}, { passive: true });
for (const fin of ['touchend', 'touchcancel']) {
  raiz.addEventListener(fin, () => {
    const largo = tiron?.largo ?? 0;
    tiron = null;
    if (refrescando) return;
    circulo.style.transform = '';
    if (fin === 'touchend' && largo > 130) refrescar();
  }, { passive: true });
}

const consultarSiToca = () => {
  if (document.visibilityState === 'visible' && Date.now() - ultimaConsulta > ENTRE_CONSULTAS_MS) actualizar().catch(() => {});
};
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') callar();
  else if (cancionero) consultarSiToca();
});
// Con una parte al azar, para que no pregunten todos a la vez.
setInterval(consultarSiToca, ENTRE_CONSULTAS_MS + Math.random() * 5 * 60_000);

// ---------- Empezar ----------

async function empezar() {
  raiz.className = 'cargando';
  raiz.replaceChildren(el('img', { src: 'icono-192.png', alt: '', width: 104, height: 104 }), el('p', { role: 'status' }, 'Cargando los coritos…'));
  const guardado = await leerContenido();
  if (guardado) {
    mostrar(guardado);
    actualizar().catch(() => {});
    return;
  }
  try {
    await actualizar();
  } catch {
    raiz.replaceChildren(
      el('p', { role: 'status' }, 'No se pudieron cargar los coritos. Revisa tu conexión a internet.'),
      el('button', { clase: 'boton-lleno', type: 'button', alClick: empezar }, 'Intentar otra vez'));
  }
}

addEventListener('online', () => {
  if (cancionero) consultarSiToca();
  else if (!busquedaEnCurso) empezar();
});

if (history.state?.pila) {
  paso = history.state;
  // Lo que se buscaba no se recuerda al recargar.
} else {
  // Si se entró con el enlace de una canción, "atrás" lleva al inicio.
  let enlace = '';
  try { enlace = decodeURIComponent(location.hash.replace(/^#\/?/, '')); } catch { /* Un enlace mal escrito abre el inicio. */ }
  anotarPaso('replace', { pila: [] });
  if (enlace) anotarPaso('push', { pila: [enlace] });
}
document.documentElement.style.setProperty('--tamano', tamano / 100);
empezar();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
