// Reconoce el equipo para mostrar solo lo que le sirve. Está escrito para que funcione también en celulares viejos.
function reconocer(navegador) {
  var nombre = navegador.userAgent;
  if (/iPhone|iPod/.test(nombre)) return { clase: 'es-iphone', equipo: 'iPhone' };
  // Los iPad dicen ser una Mac, pero ninguna Mac tiene pantalla táctil.
  if (/iPad/.test(nombre) || (/Macintosh/.test(nombre) && navegador.maxTouchPoints > 1)) {
    return { clase: 'es-iphone', equipo: 'iPad' };
  }
  if (/Android/.test(nombre)) {
    // El navegador que Facebook, Instagram y otras apps abren por dentro no deja descargar.
    var integrado = /; wv\)|FBAN|FBAV|FB_IAB|Instagram/.test(nombre);
    return { clase: integrado ? 'es-integrado' : 'es-android' };
  }
  return { clase: 'es-otro' };
}

if (typeof document === 'undefined') {
  module.exports = reconocer;
} else {
  var hallado = reconocer(navigator);
  document.documentElement.className = hallado.clase;
  document.addEventListener('DOMContentLoaded', function () {
    var nombres = document.querySelectorAll('.equipo');
    for (var i = 0; hallado.equipo && i < nombres.length; i++) nombres[i].textContent = hallado.equipo;
  });
}
