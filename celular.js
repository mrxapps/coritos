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

// Dentro de Facebook y otras apps: le pide a Android que abra esta página en Chrome, sola y también con el botón.
// Va en un marco escondido para que, si la app lo bloquea, la página se siga viendo.
function salirAChrome() {
  var enChrome = 'intent://mrxapps.github.io/coritos/descargar.html#Intent;scheme=https;action=android.intent.action.VIEW;' +
    'category=android.intent.category.BROWSABLE;package=com.android.chrome;end';
  document.querySelector('.boton').href = enChrome;
  var marco = document.createElement('iframe');
  marco.hidden = true;
  marco.src = enChrome;
  document.body.appendChild(marco);
}

if (typeof document === 'undefined') {
  module.exports = reconocer;
} else {
  var hallado = reconocer(navigator);
  document.documentElement.className = hallado.clase;
  document.addEventListener('DOMContentLoaded', function () {
    if (hallado.clase === 'es-integrado') salirAChrome();
    var nombres = document.querySelectorAll('.equipo');
    for (var i = 0; hallado.equipo && i < nombres.length; i++) nombres[i].textContent = hallado.equipo;
  });
}
