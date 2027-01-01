/* Pestaña Plan Chaleco de cada unidad (js/ice.js): clientes que trabajaron los
 * brigadistas en el mes (los SAP que el administrador carga en el bot con /addjob,
 * Historico/ActividadBrigadas.db) y si les subió la calificación ICE contra el mes
 * anterior. Datos: D.plan_chaleco (ProgramasPY/actividad_brigadas.py):
 *   filas: [{sap, nombre, jefatura, ruta, tipo, dias, brigadistas, antes: [fecha, ICE] | null,
 *            despues: [fecha, ICE] | null, estado}]
 *   resumen: {trabajados, visitas, brigadistas, subio, bajo, igual, nuevo, antes, pendiente,
 *             comparables, prom_antes, prom_despues, cambio, prom_nuevos, referencia}
 * Solo cuenta como efecto de la brigada una evaluación del mes hecha el día de la
 * primera visita o después; un cliente sin ICE el mes anterior solo trae su ICE actual. */
const IceChaleco = (function () {
  'use strict';
  const { esc, num } = Util;
  const VERDE = '#1E8C45', ROJO = '#F40000', GRIS = '#8C8C8C', GRIS_CLARO = '#D9D9D9';
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const ESTADOS = {
    subio:     { nombre: 'Subió', clase: 'sube' },
    igual:     { nombre: 'Igual', clase: 'igual' },
    bajo:      { nombre: 'Bajó', clase: 'baja' },
    nuevo:     { nombre: 'No recurrente', clase: 'nuevo' },
    antes:     { nombre: 'Evaluado antes de la visita', clase: 'espera' },
    pendiente: { nombre: 'Sin ICE este mes', clase: 'espera' },
  };
  const FILTROS = [['todos', 'Todos'], ['subio', 'Subieron'], ['bajo', 'Bajaron'], ['igual', 'Igual'],
                   ['nuevo', 'No recurrentes'], ['espera', 'Por evaluar']];
  const $ = id => document.getElementById(id);
  const dec1 = v => v == null ? '—' : num(v, 1);
  const uno = v => Math.round(Number(v) * 10) / 10;
  const fecha = iso => { const [, m, d] = String(iso || '').split('-').map(Number); return d ? `${d} ${MESES[m - 1]}` : '—'; };
  const plural = (n, s, p) => `${num(n)} ${n === 1 ? s : (p || s + 's')}`;
  const pct = (n, t) => t ? `${num(n / t * 100, 0)}%` : '—';

  function cambio(d) {
    if (d == null) return '<span class="muted">—</span>';
    const r = uno(d);
    if (r === 0) return '<span class="ch-cambio igual">= 0.0</span>';
    return `<span class="ch-cambio ${r > 0 ? 'sube' : 'baja'}">${r > 0 ? '▲' : '▼'} ${num(Math.abs(r), 1)}</span>`;
  }

  function seccion(titulo, sub, cuerpo) {
    return `<section class="ice-seccion"><header class="ice-sec-cab"><div><h2>${esc(titulo)}</h2>${sub ? `<p>${sub}</p>` : ''}</div></header>${cuerpo}</section>`;
  }

  function kpi(etiqueta, valor, sub, destacado) {
    return `<div class="ice-kpi${destacado ? ' destacado' : ''}"><p class="kpi-etiqueta">${esc(etiqueta)}</p>
      <p class="kpi-valor">${valor}</p><p class="kpi-sub">${sub}</p></div>`;
  }

  function tipo(t) {
    const P = Ice.util.PRIO[t];
    return P ? `<span class="prio ${P.clase}">${P.corto}</span>` : '<span class="muted">—</span>';
  }

  function panel(cont, D) {
    const P = D.plan_chaleco;
    if (!P) { cont.innerHTML = '<p class="muted">Esta sección aparece a partir de la siguiente publicación del sitio.</p>'; return; }
    const R = P.resumen, F = P.filas, M = P.mes, MA = P.mes_anterior;
    const queEs = `Clientes de ${esc(D.unidad)} que trabajaron los brigadistas en ${esc(M)} (el administrador manda sus SAP al bot con /addjob) y si les subió la calificación ICE contra ${esc(MA)}.`;
    if (!F.length) {
      cont.innerHTML = seccion('Plan Chaleco', queEs, `<p class="muted ch-vacio">Todavía no hay clientes de ${esc(D.unidad)} trabajados por brigadistas en ${esc(M)}.</p>`);
      return;
    }
    const ref = R.referencia, comp = R.comparables, porEvaluar = R.antes + R.pendiente;
    const extra = ref && R.cambio != null ? uno(R.cambio) - uno(ref.cambio) : null;
    cont.innerHTML = `
      <div class="ice-kpis">
        ${kpi('Clientes trabajados', num(R.trabajados), `${plural(R.visitas, 'visita')}${R.brigadistas ? ` · ${plural(R.brigadistas, 'brigadista')}` : ''}`)}
        ${kpi(`Promedio ${MA} → ${M}`, comp ? `${dec1(R.prom_antes)} → ${dec1(R.prom_despues)} ${cambio(R.cambio)}` : '—',
              comp ? `${plural(comp, 'cliente')} con ICE en ${esc(MA)} y en ${esc(M)} después de la visita` : `aún sin clientes con ICE en ${esc(MA)} evaluados después de la visita`, true)}
        ${kpi('Subieron su calificación', comp ? `${num(R.subio)} <small>de ${num(comp)}</small>` : '—',
              comp ? `${pct(R.subio, comp)} · bajaron ${num(R.bajo)} · igual ${num(R.igual)}` : '')}
        ${kpi('Sin brigadista (referencia)', ref ? cambio(ref.cambio) : '—',
              ref ? `${plural(ref.n, 'cliente')} de ${esc(D.unidad)} evaluados en ${esc(MA)} y ${esc(M)} que no trabajaron: ${dec1(ref.prom_antes)} → ${dec1(ref.prom_despues)}` : 'sin clientes para comparar')}
        ${kpi('No recurrentes', num(R.nuevo), R.nuevo ? `sin ICE en ${esc(MA)}; su ICE de ${esc(M)}: ${dec1(R.prom_nuevos)} en promedio` : `todos traían ICE de ${esc(MA)}`)}
      </div>
      <p class="ice-nota">${conclusion(R, ref, extra, M, MA)}</p>
      ${seccion('¿Les subió la calificación?', `Clientes trabajados que el ICE evaluó en ${esc(MA)} y otra vez en ${esc(M)} el día de la visita o después: su calificación de ${esc(MA)} contra la de ${esc(M)}.${porEvaluar ? ` ${plural(porEvaluar, 'cliente')} todavía no ${porEvaluar === 1 ? 'tiene' : 'tienen'} evaluación después de la visita.` : ''}`,
        `<div class="ice-dos">
          <figure><figcaption>Cuántos subieron o bajaron</figcaption><div class="grafica" id="chBarras"></div></figure>
          <figure><figcaption>Cada cliente: ${esc(MA)} → ${esc(M)}</figcaption><div class="g-scroll ch-mancuernas"><div class="grafica" id="chCambio"></div></div></figure>
        </div>`)}
      ${seccion('Clientes trabajados', `Los ${num(R.trabajados)} clientes, con los días que los visitaron los brigadistas. A los no recurrentes (sin ICE en ${esc(MA)}) solo se les pone su calificación de ${esc(M)}.`,
        `<div class="segmento ch-filtro" id="chFiltro" role="group" aria-label="Filtrar clientes">${FILTROS.map(([v, t], i) =>
          `<button type="button" data-f="${v}" aria-pressed="${i === 0}">${esc(t)}</button>`).join('')}</div>
         <div class="tabla-scroll"><table class="ice-tabla ch-tabla">
          <thead><tr><th class="izq">Estado</th><th class="izq">SAP</th><th class="izq">Cliente</th><th>Tipo</th><th class="izq">Jefatura</th><th class="izq">Ruta</th>
            <th class="izq">Visitas</th><th class="izq">Brigadista</th><th>ICE ${esc(MA)}</th><th>ICE ${esc(M)}</th><th>Cambio</th></tr></thead>
          <tbody id="chCuerpo"></tbody></table></div>`)}
      <p class="ice-nota">La calificación de cada mes es la de la evaluación ICE más reciente del cliente en ese mes (reporte oficial). Una evaluación de ${esc(M)} anterior a la primera visita del brigadista no cuenta como efecto de la brigada («Evaluado antes de la visita»). Los SAP se cargan en el bot con /addjob${P.ultima_carga ? `; última carga: ${esc(fecha(P.ultima_carga.slice(0, 10)))} ${esc(P.ultima_carga.slice(11, 16))}` : ''}.</p>`;

    // Barras: subieron, igual, bajaron y los que faltan
    const filasB = [['Subieron', R.subio, VERDE], ['Igual', R.igual, GRIS], ['Bajaron', R.bajo, ROJO],
                    ['No recurrentes', R.nuevo, GRIS_CLARO], ['Por evaluar', porEvaluar, GRIS_CLARO]];
    Graficas.barras($('chBarras'), {
      titulo: `Clientes trabajados por brigadistas en ${M}: cuántos subieron o bajaron su calificación`,
      anchoEtiqueta: 150, margenDerecho: 70, max: Math.max(1, ...filasB.map(f => f[1])),
      filas: filasB.map(([e, n, c]) => ({ etiqueta: e, valor: n, color: c, texto: `${num(n)} · ${pct(n, R.trabajados)}` })),
    });
    // Mancuernas: cada cliente comparable, del que más subió al que más bajó
    const comparables = F.filter(f => ['subio', 'bajo', 'igual'].includes(f.estado))
      .sort((a, b) => (uno(b.despues[1]) - uno(b.antes[1])) - (uno(a.despues[1]) - uno(a.antes[1])));
    if (comparables.length) {
      Graficas.mancuernas($('chCambio'), {
        titulo: `Calificación de ${MA} y de ${M} de cada cliente trabajado`, nombreAntes: MA, nombreDespues: M,
        colorSube: VERDE, colorBaja: ROJO, colorIgual: GRIS, anchoEtiqueta: 190,
        filas: comparables.map(f => ({
          etiqueta: f.nombre || f.sap, antes: f.antes[1], despues: f.despues[1],
          tip: `<b>${esc(f.nombre || f.sap)}</b> · ${esc(f.sap)}<table class="tip-tabla"><tr><td>${esc(MA)}</td><td>${dec1(f.antes[1])} (${esc(fecha(f.antes[0]))})</td></tr>
            <tr><td>${esc(M)}</td><td>${dec1(f.despues[1])} (${esc(fecha(f.despues[0]))})</td></tr><tr><td>Visitas</td><td>${esc(f.dias.map(fecha).join(', '))}</td></tr></table>`,
        })),
      });
    } else {
      $('chCambio').innerHTML = `<p class="muted">Todavía no hay clientes con ICE en ${esc(MA)} evaluados después de la visita.</p>`;
    }
    // Tabla con filtro
    const pintar = f => {
      const lista = f === 'todos' ? F : f === 'espera' ? F.filter(x => x.estado === 'antes' || x.estado === 'pendiente') : F.filter(x => x.estado === f);
      $('chCuerpo').innerHTML = lista.length ? lista.map(x => {
        const E = ESTADOS[x.estado], d = x.antes && x.despues && ['subio', 'bajo', 'igual'].includes(x.estado) ? uno(x.despues[1]) - uno(x.antes[1]) : null;
        return `<tr><td class="izq"><span class="ch-estado ${E.clase}">${esc(E.nombre)}</span></td><td class="izq">${esc(x.sap)}</td>
          <td class="izq ch-cliente">${esc(x.nombre || '—')}</td><td>${tipo(x.tipo)}</td><td class="izq">${esc(x.jefatura || '—')}</td><td class="izq">${esc(x.ruta || '—')}</td>
          <td class="izq">${esc(x.dias.map(fecha).join(', '))}</td><td class="izq">${esc(x.brigadistas.join(', '))}</td>
          <td>${x.antes ? `${dec1(x.antes[1])} <span class="muted ch-f">${esc(fecha(x.antes[0]))}</span>` : '<span class="muted">—</span>'}</td>
          <td>${x.despues ? `<b>${dec1(x.despues[1])}</b> <span class="muted ch-f">${esc(fecha(x.despues[0]))}</span>` : '<span class="muted">—</span>'}</td>
          <td>${d == null ? '' : cambio(d)}</td></tr>`;
      }).join('') : `<tr><td colspan="11" class="izq muted">Ningún cliente en este grupo.</td></tr>`;
    };
    $('chFiltro').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      $('chFiltro').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      pintar(b.dataset.f);
    });
    pintar('todos');
  }

  // En palabras: si subió, y contra la referencia de los clientes sin brigadista
  function conclusion(R, ref, extra, M, MA) {
    if (!R.comparables) {
      return `Todavía no se puede saber si la brigada les subió la calificación: ninguno de los clientes trabajados con ICE en ${esc(MA)} se ha vuelto a evaluar después de la visita.`;
    }
    const c = uno(R.cambio);
    let t = `Los <b>${plural(R.comparables, 'cliente')}</b> trabajados que el ICE evaluó los dos meses pasaron de <b>${dec1(R.prom_antes)}</b> a <b>${dec1(R.prom_despues)}</b>: `
      + (c > 0 ? `<b>subieron ${num(c, 1)} puntos</b> en promedio` : c < 0 ? `<b>bajaron ${num(-c, 1)} puntos</b> en promedio` : '<b>se quedaron igual</b> en promedio')
      + ` (${num(R.subio)} subieron, ${num(R.bajo)} bajaron y ${num(R.igual)} se quedaron igual).`;
    if (ref && extra != null) {
      const r = uno(ref.cambio);
      t += ` En los clientes de la unidad que no trabajaron los brigadistas el cambio fue de ${r > 0 ? '+' : r < 0 ? '−' : ''}${num(Math.abs(r), 1)}: `
        + (extra > 0 ? `con brigadista les fue <b>${num(extra, 1)} puntos mejor</b>.` : extra < 0 ? `con brigadista les fue <b>${num(-extra, 1)} puntos peor</b>.` : 'igual que con brigadista.');
    }
    if (R.comparables < 10) t += ' Con tan pocos clientes todavía puede ser casualidad.';
    return t;
  }

  return { panel };
})();
