/* Portada del sitio: panel blanco con el título y panel rojo con el iris de
 * figuras y puntos luminosos (js/iris.js) y la opción «ICE», que abre el acceso
 * de usuario y contraseña. «← Inicio» regresa a la portada.
 *
 * El acceso se marca con #acceso en la dirección para que el botón Atrás del
 * navegador (o del celular) regrese a la portada y para que al recargar (o al
 * salir del reporte) se vuelva directo al acceso. */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const intro = $('intro'), acceso = $('iceAcceso');
  if (!intro || !acceso) return;
  const HASH = '#acceso';
  let empujado = false;   // true si el #acceso lo puso esta portada (Atrás regresa a ella)

  function verAcceso(enfocar) {
    if (!$('iceVista').hidden) return;      // ya se abrió el reporte
    intro.hidden = true;
    acceso.hidden = false;
    document.body.className = 'ice-modo-acceso';
    window.scrollTo(0, 0);
    if (enfocar) $('iceUsuario').focus();
  }

  function verPortada() {
    if (!$('iceVista').hidden) return;
    acceso.hidden = true;
    intro.hidden = false;
    document.body.className = 'modo-intro';
    window.scrollTo(0, 0);
    $('btnIce').focus();
  }

  $('btnIce').addEventListener('click', e => {
    e.preventDefault();
    if (location.hash !== HASH) { history.pushState(null, '', HASH); empujado = true; }
    verAcceso(true);
  });

  $('iceVolver').addEventListener('click', e => {
    e.preventDefault();
    if (empujado && location.hash === HASH) { history.back(); return; }
    history.replaceState(null, '', location.pathname + location.search);
    empujado = false;
    verPortada();
  });

  window.addEventListener('popstate', () => {
    if (location.hash === HASH) verAcceso(false);
    else { empujado = false; verPortada(); }
  });

  // El estado de los datos (corte y fecha de publicación) que ice.js escribe en
  // el acceso se repite en la portada
  const datos = $('iceDatos'), pie = $('introPie');
  const copiar = () => { pie.innerHTML = datos.innerHTML; };
  new MutationObserver(copiar).observe(datos, { childList: true, subtree: true, characterData: true });
  copiar();

  if (location.hash === HASH) verAcceso(false);
})();
