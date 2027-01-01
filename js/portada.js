/* Portada del sitio: panel blanco con el título y panel rojo con el iris de
 * figuras y puntos luminosos (js/iris.js) y la opción «ICE», que abre el acceso
 * de usuario y contraseña. «← Inicio» regresa a la portada.
 *
 * El acceso se marca con #acceso en la dirección para que el botón Atrás del
 * navegador (o del celular) regrese a la portada y para que al recargar (o al
 * salir del reporte) se vuelva directo al acceso.
 *
 * «Presentación» pide la contraseña del Administrador: con ella se abre su archivo
 * de llaves (datos/a-<casilla>.bin, js/cripto.js), el único que dice cuáles son las
 * presentaciones y trae su llave. Cada presentación va en un d-*.bin con doble
 * cifrado: se descifra aquí la capa de afuera y se baja el HTML, que a su vez se
 * abre con la contraseña de la presentación. Nada de esto se guarda en el navegador. */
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

  // ── «Presentación»: solo con la contraseña del Administrador ────────────
  const btnPres = $('btnPres'), panelPres = $('presPanel'), formPres = $('presForm'), passPres = $('presPass'),
        entrarPres = $('presEntrar'), estadoPres = $('presEstado'), listaPres = $('presLista'), notaPres = $('presNota');
  if (!btnPres || !panelPres || !formPres) return;
  const USUARIO_ADMIN = 'Administrador';
  const MAX_INTENTOS_PRES = 3;                   // igual que el acceso: luego hay que recargar
  let configPres = null, fallidosPres = 0, bloqueadoPres = false, listo = false;

  const tamano = b => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const avisoPres = (texto, error) => { estadoPres.textContent = texto; estadoPres.className = 'pres-estado' + (error ? ' error' : ''); };

  async function bajarBin(ruta, opcional) {
    const r = await fetch(ruta, { cache: 'no-store', credentials: 'same-origin', referrerPolicy: 'no-referrer' });
    if (opcional && r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.arrayBuffer();
  }

  async function prepararPres() {
    if (configPres || bloqueadoPres) return;
    if (!Cripto.disponible()) { avisoPres('Este navegador no puede descifrar; usa Chrome, Edge, Firefox o Safari actualizados.', true); return; }
    try {
      const b = await bajarBin('datos/config.json?t=' + Date.now(), true);
      configPres = b ? JSON.parse(new TextDecoder().decode(b)) : null;
    } catch (e) { configPres = null; }
    if (!configPres || !configPres.sal || !configPres.iter) { avisoPres('Aún no hay datos publicados.', true); configPres = null; return; }
    passPres.disabled = entrarPres.disabled = false;
    passPres.focus();
  }

  function bloquearPres() {
    bloqueadoPres = true;
    configPres = null;
    passPres.value = '';
    passPres.disabled = entrarPres.disabled = true;
    formPres.classList.add('bloqueado');
    avisoPres(`Contraseña incorrecta ${MAX_INTENTOS_PRES} veces: se bloqueó. Vuelve a cargar la página para intentarlo de nuevo.`, true);
  }

  function mostrarLista(lista) {
    listaPres.textContent = '';
    lista.forEach(p => {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'pres-bajar';
      const titulo = document.createElement('span');
      titulo.className = 'pb-titulo';
      titulo.textContent = p.unidad;
      const texto = document.createElement('span');
      texto.className = 'pb-texto';
      texto.textContent = [p.de || '', p.corte ? 'Datos al ' + p.corte : '', p.bytes ? tamano(p.bytes) : ''].filter(Boolean).join(' · ');
      const icono = document.createElement('span');
      icono.className = 'pb-icono';
      icono.setAttribute('aria-hidden', 'true');
      icono.textContent = '↓';
      boton.append(titulo, texto, icono);
      boton.addEventListener('click', () => bajarPresentacion(p, boton, texto));
      listaPres.appendChild(boton);
    });
    formPres.hidden = true;
    listaPres.hidden = notaPres.hidden = false;
    avisoPres(lista.length ? '' : 'Todavía no hay presentaciones: se arman en la siguiente publicación.');
    listo = true;
  }

  async function bajarPresentacion(p, boton, texto) {
    const antes = texto.textContent;
    boton.disabled = true;
    texto.textContent = 'Descifrando…';
    try {
      const datos = await Cripto.abrirDatos(await bajarBin('datos/' + p.archivo), p.llave);
      const bin = atob(datos.datos), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      Archivos.descargar(new Blob([bytes], { type: 'text/html' }), datos.nombre || ('Presentacion_ICE_' + p.unidad + '.html'));
      texto.textContent = antes;
    } catch (e) {
      console.error(e);
      texto.textContent = 'No se pudo descargar; vuelve a cargar la página e inténtalo de nuevo.';
    } finally {
      boton.disabled = false;
    }
  }

  formPres.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (bloqueadoPres || !configPres) return;
    const pass = passPres.value;
    if (!pass) { avisoPres('Escribe la contraseña de Administrador.', true); passPres.focus(); return; }
    entrarPres.disabled = true;
    avisoPres('Comprobando…');
    try {
      const { llave, casilla } = await Cripto.derivar(USUARIO_ADMIN, pass, configPres.sal, configPres.iter);
      const buffer = await bajarBin(`datos/a-${casilla}.bin`, true);
      let acceso = null;
      if (buffer) { try { acceso = await Cripto.abrirAcceso(buffer, llave); } catch (e) { acceso = null; } }
      if (acceso && acceso.rol === 'admin') {
        passPres.value = '';
        mostrarLista((Array.isArray(acceso.presentaciones) ? acceso.presentaciones : [])
          .filter(p => p && p.unidad && p.llave && /^d-[0-9a-f]{32}\.bin$/.test(p.archivo || '')));
      } else if (++fallidosPres >= MAX_INTENTOS_PRES) {
        bloquearPres();
      } else {
        const quedan = MAX_INTENTOS_PRES - fallidosPres;
        avisoPres(`Contraseña incorrecta. ${quedan === 1 ? 'Te queda 1 intento' : `Te quedan ${quedan} intentos`}.`, true);
        passPres.select();
      }
    } catch (e) {
      console.error(e);
      avisoPres('No se pudo comprobar; revisa tu conexión y vuelve a intentarlo.', true);
    } finally {
      if (!bloqueadoPres) entrarPres.disabled = false;
    }
  });

  btnPres.addEventListener('click', () => {
    const abrir = panelPres.hidden;
    panelPres.hidden = !abrir;
    btnPres.setAttribute('aria-expanded', String(abrir));
    if (abrir && !listo) prepararPres();
  });
})();
