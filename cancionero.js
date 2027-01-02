'use strict';

// Lee el archivo de coritos y busca en él, igual que la app (Cancionero.kt y Busqueda.kt). No toca la pantalla: se prueba con node.

const ETIQUETA = /<\/?[bi]>/g;

/** Las partes de una línea, cada una con su estilo. El texto admite <b> e <i>. */
function tramos(linea) {
  const partes = [];
  let negrita = false;
  let cursiva = false;
  let desde = 0;
  const agregar = (hasta) => {
    if (hasta > desde) {
      partes.push({ texto: linea.slice(desde, hasta).replaceAll('&lt;', '<').replaceAll('&amp;', '&'), negrita, cursiva });
    }
  };
  for (const hallada of linea.matchAll(ETIQUETA)) {
    agregar(hallada.index);
    const abre = hallada[0][1] !== '/';
    if (hallada[0].includes('b')) negrita = abre; else cursiva = abre;
    desde = hallada.index + hallada[0].length;
  }
  agregar(linea.length);
  return partes;
}

const textoPlano = (linea) => tramos(linea).map((t) => t.texto).join('');

const despuesDelTab = (linea) => linea.slice(linea.indexOf('\t') + 1);

/** Quita mayúsculas, tildes, apóstrofos y signos, para que se encuentre aunque se escriba distinto. */
const paraBuscar = (texto) => texto.replace(/['’‘´`ʼªº°]/g, '').normalize('NFD').replace(/\p{Mn}+/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{Nd}]+/gu, ' ').trim();

/** Si es un año, lo dice. */
const nombreGrupo = (grupo) => (/^\d{4}$/.test(grupo) ? `Año ${grupo}` : grupo);

/** Una canción del archivo. Las de una lista con varios libros son copias con su número y su libro: ver [enLista]. */
class Cancion {
  constructor(c, comoHimnario, tipoDeLibro) {
    if (!c.letra.some((linea) => linea.trim())) throw new Error('Canción sin letra');
    this.id = c.id;
    this.numero = c.numero ?? null;
    this.titulo = c.titulo;
    this.letra = c.letra;
    this.grupo = c.grupo ?? null;
    this.audio = c.audio || null;
    this.comoHimnario = comoHimnario;
    this.tipoDeLibro = tipoDeLibro;
    this.libro = null;
    this.numeroEnLibro = null;
    this.seccion = this.grupo && nombreGrupo(this.grupo);
    this.decirLibro = false;

    // Las líneas sin tabulador son indicaciones, no letra: solo si no hay otra cosa.
    const primeras = [...c.letra.filter((l) => l.includes('\t')), ...c.letra.filter((l) => !l.includes('\t'))];
    this.primeraLinea = primeras.map((l) => textoPlano(despuesDelTab(l)).trim()).find(Boolean) || '';

    // Las líneas en cursiva de arriba de la letra: el tono y el autor. Lo que tiene números es el tono: "H. y C. 477".
    const vacia = c.letra.indexOf('');
    let arriba = c.letra.slice(0, vacia < 0 ? c.letra.length : vacia);
    if (!arriba.every((l) => l.startsWith('<i>') && l.endsWith('</i>'))) arriba = [];
    const encabezado = arriba.map((l) => textoPlano(l).trim());
    const ultima = encabezado[encabezado.length - 1];
    this.autor = ultima && !ultima.startsWith('Tono') && !/\d/.test(ultima) ? ultima : null;
    this.tonos = encabezado.filter((l) => l !== this.autor);
    this.soloLetra = c.letra.slice(arriba.length);
    while (this.soloLetra[0] === '') this.soloLetra.shift();
  }

  enLista(cambios) {
    return Object.assign(Object.create(Cancion.prototype), this, { preparada: null }, cambios);
  }

  get tituloCompleto() { return this.numero === null ? this.titulo : `${this.numero}. ${this.titulo}`; }

  /** De dónde viene, con el número que tiene allí. */
  get origen() {
    return this.libro && (this.numeroEnLibro === null ? this.libro : `${this.libro}, n.º ${this.numeroEnLibro}`);
  }

  /** Con qué letra empieza el título: "1ª Corintios" va en la C. */
  get inicial() { return paraBuscar(this.titulo.replace(/^\d(ª|°|ra|da)\s/, '')).match(/\p{L}/u)?.[0].toUpperCase() ?? null; }

  /** El texto preparado una sola vez para que buscar sea inmediato. Empieza con un espacio para encontrar comienzos de palabra. */
  get indice() {
    if (!this.preparada) {
      const titulo = ` ${paraBuscar(this.titulo)}`;
      const todo = `${titulo} ${paraBuscar(this.letra.map(textoPlano).join(' '))}`;
      this.preparada = {
        numero: this.numero === null ? null : String(this.numero),
        numeroEnLibro: this.numeroEnLibro === null ? null : String(this.numeroEnLibro),
        grupo: this.grupo && paraBuscar(this.grupo),
        titulo,
        comienzo: ` ${paraBuscar(this.primeraLinea)}`,
        todo,
        pegado: todo.replaceAll(' ', ''),
        sonidos: null,
      };
    }
    return this.preparada;
  }
}

/** Una lista de canciones, o una sección con álbumes si [albumes] no es null. */
class Coleccion {
  constructor(datos) {
    Object.assign(this, { canciones: [], detalle: null, albumes: null, libro: null, cada: 'corito', aparte: false, icono: null }, datos);
  }

  get titulo() { return this.libro || this.nombre; }

  get clase() { return `${this.cada[0].toUpperCase()}${this.cada.slice(1)}s`; }

  get total() { return this.canciones.length + (this.albumes || []).reduce((suma, a) => suma + a.total, 0); }

  get cuantas() { return this.total === 1 ? `1 ${this.cada}` : `${this.total} ${this.cada}s`; }

  /** Si se puede ir a una canción por su número. */
  get numerada() {
    const numeros = this.canciones.map((c) => c.numero);
    return numeros.length > 0 && !numeros.includes(null) && new Set(numeros).size === numeros.length;
  }

  tiene(id) { return this.canciones.some((c) => c.id === id); }

  con(cambios) { return new Coleccion({ ...this, ...cambios }); }
}

function leerColeccion(c, himnarioDeArriba = !!c.aparte, tipoDeArriba = !!c.aparte) {
  const comoHimnario = 'diseno' in c ? c.diseno === 'himnario' : himnarioDeArriba;
  const tipoDeLibro = 'tipoDeLetra' in c ? c.tipoDeLetra === 'libro' : tipoDeArriba;
  return new Coleccion({
    id: c.id,
    nombre: c.nombre,
    canciones: (c.canciones || []).map((x) => new Cancion(x, comoHimnario, tipoDeLibro)),
    detalle: c.detalle ?? null,
    albumes: c.albumes ? c.albumes.map((a) => leerColeccion(a, comoHimnario, tipoDeLibro)) : null,
    libro: c.libro ?? null,
    cada: c.cada || 'corito',
    aparte: !!c.aparte,
    icono: c.icono?.dibujo && c.icono.lleno ? c.icono : null,
  });
}

class Cancionero {
  /** Lanza un error si el archivo está dañado o es de un formato que esta web no conoce. */
  constructor(texto) {
    const raiz = JSON.parse(texto);
    if (raiz.formato !== 1) throw new Error('Formato desconocido');
    this.version = raiz.version;
    this.presentacion = raiz.presentacion || [{ texto: raiz.acerca }];
    this.bienvenida = raiz.bienvenida || null;
    const lista = raiz.lista || {};
    this.completa = !!lista.completa;

    const colecciones = raiz.colecciones.map((c) => leerColeccion(c));
    const comoLibro = (c) => c.con({ id: `libro-${c.id}`, nombre: c.titulo });
    /** Cada libro con sus propias canciones y números. Ninguna canción está en dos. */
    this.libros = colecciones.flatMap((c) => c.albumes || [comoLibro(c)]);
    this.aparte = colecciones.filter((c) => c.aparte).flatMap((c) => c.albumes || []);
    this.canciones = this.libros.flatMap((l) => l.canciones);
    if (!this.canciones.length) throw new Error('No hay canciones');

    /** La lista general: las canciones de todos los libros, menos los que van aparte. */
    const titulos = ['ninguno', 'letra'].includes(lista.titulos) ? lista.titulos : 'libro';
    const juntas = this.libros.filter((l) => !this.aparte.includes(l)).flatMap((libro) => libro.canciones.map((c) => c.enLista({
      libro: libro.nombre,
      numeroEnLibro: c.numero,
      seccion: titulos === 'ninguno' ? null : titulos === 'letra' ? c.inicial : [libro.nombre, c.seccion].filter(Boolean).join(' · '),
      decirLibro: !!lista.libro,
    })));
    const lugar = new Map((lista.orden || []).map((id, i) => [id, i]));
    juntas.sort((a, b) => (lugar.get(a.id) ?? 1e9) - (lugar.get(b.id) ?? 1e9));
    if (lista.numeros !== 'libro') juntas.forEach((c, i) => { c.numero = i + 1; });
    const [primera] = colecciones;
    this.general = new Coleccion({ id: primera.id, nombre: primera.nombre, canciones: juntas, icono: primera.icono });

    /** Todas: las de la lista general y las de los libros que van aparte, que dicen de cuál son. */
    this.todas = this.general.canciones.concat(this.aparte.flatMap((libro) => libro.canciones.map((c) => c.enLista({
      libro: libro.nombre, numeroEnLibro: c.numero, decirLibro: true,
    }))));

    /** Lo que se ve en el menú. */
    const sueltos = colecciones.filter((c) => !c.albumes).map(comoLibro);
    this.secciones = [this.general, ...colecciones.filter((c) => c.albumes)
      .map((s, i) => (i === 0 ? s.con({ albumes: sueltos.concat(s.albumes) }) : s))];
    this.listas = this.secciones.flatMap((s) => [s, ...(s.albumes || [])]);

    const ids = [...this.canciones.map((c) => c.id), ...this.listas.map((l) => `lista ${l.id}`)];
    if (new Set(ids).size !== ids.length) throw new Error('Hay ids repetidos');
  }

  /** La lista en la que está la canción: la general o la de su libro, si va aparte. */
  listaDe(id) { return this.aparte.find((l) => l.tiene(id)) || this.general; }

  /** Los libros con canciones que no estaban en [anterior], solo con esas canciones. */
  nuevasDesde(anterior) {
    const conocidas = new Set(anterior.canciones.map((c) => c.id));
    return this.libros.map((l) => l.con({ canciones: l.canciones.filter((c) => !conocidas.has(c.id)) })).filter((l) => l.canciones.length);
  }
}

const tienePalabra = (texto, palabra) => texto.includes(` ${palabra} `) || texto.endsWith(` ${palabra}`);

/** Iguala las letras que se confunden al escribir: "b" y "v", "s", "c" y "z", "ll" e "y", la "h"... */
const sonido = (palabra) => palabra.replaceAll('ch', 'x').replaceAll('hu', 'w').replaceAll('h', '').replaceAll('ll', 'y')
  .replace(/c(?=[ei])/g, 's').replace(/g(?=[ei])/g, 'j').replace(/qu(?=[ei])/g, 'k')
  .replace(/[cq]/g, 'k').replaceAll('v', 'b').replaceAll('z', 's').replace(/(.)\1+/g, '$1');

/** Cuántas letras hay que cambiar, poner o quitar en [buscado] para que [palabra] empiece así. */
function diferencias(buscado, palabra, maximo) {
  if (palabra.startsWith(buscado)) return 0;
  if (maximo === 0 || palabra.length < buscado.length - maximo) return maximo + 1;
  let fila = Array.from({ length: palabra.length + 1 }, (_, i) => i);
  for (let i = 1; i <= buscado.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= palabra.length; j++) {
      nueva[j] = Math.min(fila[j - 1] + (buscado[i - 1] === palabra[j - 1] ? 0 : 1), fila[j] + 1, nueva[j - 1] + 1);
    }
    fila = nueva;
    if (Math.min(...fila) > maximo) return maximo + 1;
  }
  return Math.min(...fila);
}

/** Una palabra con sus apóstrofos y tildes. */
const PALABRA = /[\p{L}\p{Nd}\p{Mn}'’‘´`ʼªº°]+/gu;

/** Lo que la persona escribió, ya entendido: un número de canción o palabras en cualquier orden. */
class Consulta {
  constructor(texto) {
    this.frase = paraBuscar(texto)
      // "salmo23" es "salmo 23", "1ra corintios" es "1 corintios" y "n° 35" es "35".
      .replace(/\b([1-3])(ra|er|ro|da|do|a|o)\b/g, '$1')
      .replace(/(\p{L})(?=\d)/gu, '$1 ').replace(/(\d)(?=\p{L})/gu, '$1 ')
      .replace(/^(n|no|nro|num|numero|corito|coro|ano) (?=\d+$)/, '');
    this.terminos = this.frase.split(' ').filter(Boolean);
    this.numero = /^\d+$/.test(this.frase) ? this.frase.replace(/^0+(?=\d)/, '') : null;
  }

  /** Las canciones encontradas, primero las que mejor coinciden. En [otras] busca solo si en [canciones] no hay. */
  buscarEn(canciones, otras = []) {
    if (!this.terminos.length) return { canciones, parecidas: false, deOtros: false };
    const sonidos = this.terminos.map(sonido);
    for (const parecidas of this.numero ? [false] : [false, true]) {
      for (const deOtros of [false, true]) {
        const halladas = (deOtros ? otras : canciones)
          .map((c) => [c, parecidas ? this.parecido(c.indice, sonidos) : this.puntaje(c.indice)])
          .filter(([, puntaje]) => puntaje !== null).sort((a, b) => a[1] - b[1]).map(([c]) => c);
        if (halladas.length) return { canciones: halladas, parecidas, deOtros };
      }
    }
    return { canciones: [], parecidas: false, deOtros: false };
  }

  /** Menos es mejor; null si no coincide. */
  puntaje(i) {
    const { frase, terminos, numero } = this;
    if (numero !== null) {
      if (i.numero === numero) return 0;
      if (i.numeroEnLibro === numero) return 1;
      if (i.numero?.startsWith(numero)) return 2;
      if (i.grupo === numero) return 3;
      if (tienePalabra(i.titulo, numero)) return 4;
      return tienePalabra(i.todo, numero) ? 5 : null;
    }
    const inicio = ` ${frase}`;
    let puntaje;
    if (i.titulo.startsWith(inicio)) puntaje = 0;
    else if (i.comienzo.startsWith(inicio)) puntaje = 1;
    else if (i.titulo.includes(inicio)) puntaje = 2;
    else if (terminos.every((t) => i.titulo.includes(` ${t}`))) puntaje = 3;
    // Con una sola letra, casi todas las canciones tienen alguna palabra que empieza así.
    else if (frase.length === 1) return null;
    else if (i.todo.includes(inicio)) puntaje = 4;
    else if (terminos.every((t) => i.todo.includes(` ${t}`) || t === i.numero)) puntaje = 5;
    // En medio de una palabra, o con los espacios puestos de otra manera.
    else if (frase.length >= 3 && i.pegado.includes(frase.replaceAll(' ', ''))) puntaje = 6;
    else return null;
    // Entre dos que coinciden igual, va antes la que tiene las palabras completas.
    return puntaje * 2 + (terminos.every((t) => tienePalabra(i.todo, t)) ? 0 : 1);
  }

  parecido(i, sonidos) {
    i.sonidos ||= [...new Set([...new Set(i.todo.trim().split(' '))].map(sonido))];
    let total = 0;
    for (const buscado of sonidos) {
      const permitidas = buscado.length < 4 || /^\d/.test(buscado) ? 0 : buscado.length < 8 ? 1 : 2;
      let menor = permitidas + 1;
      for (const s of i.sonidos) menor = Math.min(menor, diferencias(buscado, s, permitidas));
      if (menor > permitidas) return null;
      total += menor;
    }
    return total;
  }

  /** Si [palabra], tal como está en la canción, es una de las buscadas. */
  incluye(palabra) {
    const p = paraBuscar(palabra);
    return this.terminos.some((t) => p.startsWith(t));
  }

  /** La línea que conviene mostrar en la lista: la que tiene lo que se buscó o, si está en el título, la primera. */
  lineaDe(cancion) {
    const { terminos } = this;
    if (!terminos.length || this.numero !== null || terminos.every((t) => cancion.indice.titulo.includes(` ${t}`))) return cancion.primeraLinea;
    let mejor = '';
    let mas = -1;
    for (const cruda of cancion.letra) {
      const linea = textoPlano(despuesDelTab(cruda)).trim();
      const preparada = ` ${paraBuscar(linea)}`;
      const puntos = terminos.filter((t) => preparada.includes(` ${t}`)).length * 2 + (preparada.includes(` ${this.frase}`) ? 1 : 0);
      if (puntos > mas) { mas = puntos; mejor = linea; }
    }
    return (mejor.match(PALABRA) || []).some((p) => this.incluye(p)) ? mejor : cancion.primeraLinea;
  }
}

if (typeof module !== 'undefined') module.exports = { Cancionero, Consulta, tramos, textoPlano, PALABRA };
