# Coritos Taquiycuna

La versión web de la app, igual a la de Android y sin descargar nada: **https://mrxapps.github.io/coritos/**
La página para descargar la app está en https://mrxapps.github.io/coritos/descargar.html (se llega desde *Ajustes*).

- Se publica sola desde la rama `main` (*Settings > Pages > Deploy from a branch > main > / (root)*).
- El código de la app y los coritos están en [m2rodri/coritos-cristianos](https://github.com/m2rodri/coritos-cristianos).

## La web

- **No tiene coritos propios**: lee `contenido/coritos.json` de ese repositorio, el mismo archivo que baja la app, y comprueba la
  misma firma. Solo lo lee, nunca lo cambia. Un corito nuevo llega solo a las dos, con unos 5 minutos de demora.
- `cancionero.js` lee los coritos y busca (es `Cancionero.kt` y `Busqueda.kt`), `contenido.js` los baja y los guarda en el celular,
  `app.js` dibuja las pantallas, `dibujos.js` son los íconos y `sw.js` hace que abra sin internet.
- Los favoritos y los ajustes quedan en cada navegador. No hay cuentas ni se manda nada a ningún lado.
- **Después de cambiar cualquier archivo de la web**: `node pruebas/version.cjs`. Sin eso, los celulares siguen con la versión guardada.
- Para probar: `node pruebas/version.cjs --revisar`, `node pruebas/datos.cjs ruta/a/coritos.json` y, con Playwright,
  `node pruebas/web.cjs ruta/a/coritos.json` y `node pruebas/tamanos.cjs ruta/a/coritos.json` (celulares, tablets y computadoras).

## La página de descarga

- `descargar.html`, `estilo.css`, `celular.js`, `capturas/` y `pasos/`.
- El botón baja el APK de `https://m2rodri.github.io/coritos-cristianos/Coritos-Taquiycuna.apk`, que siempre es la versión más
  nueva. Aquí no hay que copiar nada en cada publicación, pero esa página tiene que seguir activa.
- `vista-previa.png` es la imagen que sale al mandar el enlace por WhatsApp.
- `capturas/` son las imágenes de la app. Si cambia el diseño, se reemplazan con las del borrador de *Releases* de ese repositorio.
- `pasos/` son los dibujos de los pasos para instalar. El 10 es una captura de la app.
