'use strict';

// Va antes que todo lo demás, para que quien usa el tema oscuro no vea un destello blanco al abrir.
function leerGuardado(clave) {
  // Con las cookies bloqueadas, el navegador no deja ni leer: la web sigue, sin recordar nada.
  try { return localStorage.getItem('coritos.' + clave); } catch { return null; }
}

function pintarTema() {
  const tema = leerGuardado('tema') || 'CLARO';
  const oscuro = tema === 'OSCURO' || (tema === 'AUTOMATICO' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('oscuro', oscuro);
  document.querySelector('meta[name=theme-color]').content = oscuro ? '#111318' : '#ffffff';
}

pintarTema();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', pintarTema);
