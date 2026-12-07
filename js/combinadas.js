// Tarjetas combinadas: suman el gasto de varios grupos (p. ej. "Gastos personales" = Día a día + Caprichos).
// Los datos y los cálculos están en grupos.js (van con los grupos en las copias). Aquí: cómo se pintan en Gastos
// y en Resumen, el panel para crearlas o editarlas, el menú de mantener pulsada y la sección de Ajustes.

import { escaparHTML, leerImporte } from './utils.js?v=70';
import { periodoActual, esModoNomina } from './periodos.js?v=70';
import {
    obtenerGrupos, obtenerCombinadas, combinadaPorId, gruposDeCombinada, formulaCombinada, gastoDeTarjeta, gastoPorGrupo,
    limiteDePeriodo, guardarCombinada, eliminarCombinada, eurosCortos, obtenerDatosGrupos, alPintarPantallaGrupos
} from './grupos.js?v=70';

let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, obtenerMovimientos, alCambiar
const $ = id => document.getElementById(id);

export const ICONO_MAS = '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="6" x2="12" y2="18"/><line x1="6" y1="12" x2="18" y2="12"/></svg>';
const ICONO_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const ATAJOS = [50, 100, 150]; // como en los grupos

// --- CÁLCULOS PARA PINTAR ---

// { gastado, limite, pasado, partes: [{ grupo, valor }] } de una combinada en esos periodos
export function estadoCombinada(c, movimientos, meses, porGrupo = gastoPorGrupo(movimientos, meses)) {
    const partes = gruposDeCombinada(c).map(g => ({ grupo: g, valor: porGrupo[g.id] || 0 }));
    const gastado = gastoDeTarjeta(c, movimientos, meses, porGrupo);
    const limite = limiteDePeriodo(c, meses, movimientos);
    return { gastado, limite, pasado: !!limite && gastado > limite + 0.005, partes };
}

function textoEstado({ gastado, limite, pasado }) {
    if (!limite) return 'Sin límite';
    return pasado ? `Te has pasado ${eurosCortos(gastado - limite)}` : `Quedan ${eurosCortos(limite - gastado)} de ${eurosCortos(limite)}`;
}

// Barra repartida por grupos. Con límite, ocupa lo gastado del límite; sin él, su parte de todo lo gastado.
function barraCombinada(c, estado, clave, salidas) {
    const { gastado, limite, partes } = estado;
    const ancho = limite ? Math.min(100, (gastado / limite) * 100) : salidas > 0 ? Math.min(100, (gastado / salidas) * 100) : 0;
    const tramos = partes.filter(p => p.valor > 0.005);
    return `<span class="comb-pista" aria-hidden="true"><span class="comb-relleno" data-barra="${clave}" style="width:${ancho}%">${tramos.map(p =>
        `<i data-tramo="${clave}:${escaparHTML(p.grupo.id)}" style="flex-grow:${p.valor};background:${p.grupo.color}"></i>`).join('')}</span></span>`;
}

const puntos = c => `<span class="comb-puntos" aria-hidden="true">${gruposDeCombinada(c).map(g => `<i style="background:${g.color}"></i>`).join('')}</span>`;
const icono = '<span class="comb-icono" aria-hidden="true">' + ICONO_MAS + '</span>';

// Cuadrado de la cuadrícula de Gastos > Grupos (mismo tamaño y estilo que un grupo)
export function htmlCombinadaCuadro(c, { movimientos, meses, porGrupo, salidas }) {
    const estado = estadoCombinada(c, movimientos, meses, porGrupo);
    const clave = `g:comb:${escaparHTML(c.id)}`;
    const pie = textoEstado(estado);
    return `<button type="button" class="g-grupo g-combinada${estado.pasado ? ' pasado' : ''}" data-tarjeta="${escaparHTML(c.id)}" data-ir-combinada="${escaparHTML(c.id)}"
            aria-label="${escaparHTML(`Tarjeta combinada ${c.nombre} (${formulaCombinada(c)}): ${eurosCortos(estado.gastado)}. ${pie}. Ver sus movimientos. Mantén pulsada para editarla o moverla`)}">
        <span class="g-grupo-nombre">${icono}${puntos(c)}<span>${escaparHTML(c.nombre)}</span></span>
        <b class="g-grupo-importe" data-cifra="${clave}" data-valor="${estado.gastado}">${eurosCortos(estado.gastado)}</b>
        ${barraCombinada(c, estado, clave, salidas)}
        <small class="g-grupo-pie">${pie}</small>
    </button>`;
}

// Tarjeta a lo ancho, encima de la cuadrícula ("Destacar arriba")
export function htmlCombinadaDestacada(c, { movimientos, meses, porGrupo, salidas }) {
    const estado = estadoCombinada(c, movimientos, meses, porGrupo);
    const clave = `g:combd:${escaparHTML(c.id)}`;
    const pie = textoEstado(estado);
    const desglose = estado.partes.map(p => `${escaparHTML(p.grupo.nombre)} ${eurosCortos(p.valor)}`).join(' · ');
    return `<button type="button" class="g-tarjeta g-comb-destacada${estado.pasado ? ' pasado' : ''}" data-tarjeta="${escaparHTML(c.id)}" data-ir-combinada="${escaparHTML(c.id)}"
            aria-label="${escaparHTML(`Tarjeta combinada ${c.nombre}: ${eurosCortos(estado.gastado)}. ${desglose}. ${pie}. Ver sus movimientos. Mantén pulsada para editarla`)}">
        <span class="g-comb-cabecera"><span class="g-grupo-nombre">${icono}<span>${escaparHTML(c.nombre)}</span></span><span class="g-comb-formula">${escaparHTML(formulaCombinada(c))}</span></span>
        <b class="g-comb-importe" data-cifra="${clave}" data-valor="${estado.gastado}">${eurosCortos(estado.gastado)}</b>
        ${barraCombinada(c, estado, clave, salidas)}
        <span class="g-comb-pie"><span class="g-comb-desglose">${desglose}</span><span class="g-comb-estado">${pie}</span></span>
    </button>`;
}

// Fila de "En qué se ha ido" (Resumen). No entra en la barra repartida, para no contar dos veces.
export function htmlCombinadaResumen(c, { movimientos, meses, porGrupo, euros }) {
    const estado = estadoCombinada(c, movimientos, meses, porGrupo);
    const { gastado, limite, pasado } = estado;
    const clave = `r:comb:${escaparHTML(c.id)}`;
    return `<li><button type="button" class="r-ido-fila r-ido-combinada" data-ver-grupo="${escaparHTML(c.id)}" aria-label="${escaparHTML(`Tarjeta combinada ${c.nombre} (${formulaCombinada(c)}): ${euros(gastado)}${limite ? ` de ${euros(limite)}` : ''}. Ver sus movimientos`)}">
        <span class="r-ido-cabecera">
            ${icono}
            <span class="r-ido-nombre">${escaparHTML(c.nombre)}</span>
            <span class="r-ido-importe"><b data-cifra="${clave}" data-valor="${gastado}">${euros(gastado)}</b>${limite ? ` <small>de ${euros(limite)}</small>` : ''}</span>
        </span>
        ${limite ? `<span class="r-ido-progreso">${barraCombinada(c, estado, clave, 0)}
            <small class="${pasado ? 'r-ido-pasa' : ''}">${pasado ? `Te pasas ${euros(gastado - limite)}` : `Quedan ${euros(limite - gastado)}`}</small></span>`
            : `<span class="r-ido-progreso"><small>${escaparHTML(formulaCombinada(c))}</small></span>`}
    </button></li>`;
}

// --- PANEL "TARJETA COMBINADA" ---

let edicion = null; // { id, grupos: Set, conLimite, limite, otro, destacar, enResumen, meses }
const modal = () => $('modal-combinada');

export function abrirCombinada(id = null, { meses = null } = {}) {
    const c = id ? combinadaPorId(id) : null;
    edicion = {
        id: c ? c.id : null,
        grupos: new Set(c ? c.grupos : []),
        conLimite: !!(c && c.limite > 0),
        limite: c && c.limite > 0 ? c.limite : ATAJOS[1],
        otro: !!(c && c.limite > 0 && !ATAJOS.includes(c.limite)),
        destacar: c ? c.destacar : false,
        enResumen: c ? c.enResumen : false,
        meses: meses && meses.length ? meses : [periodoActual()]
    };
    $('titulo-modal-combinada').textContent = c ? 'Editar tarjeta combinada' : 'Tarjeta combinada';
    $('combinada-nombre').value = c ? c.nombre : '';
    $('combinada-limite-otro').value = edicion.otro ? String(edicion.limite).replace('.', ',') : '';
    const ciclo = esModoNomina();
    $('combinada-limite-etiqueta').textContent = `Límite ${ciclo ? 'por ciclo' : 'al mes'}`;
    $('combinada-con-limite').setAttribute('aria-label', `Límite ${ciclo ? 'por ciclo' : 'al mes'}`);
    pintarPanel();
    ayudas.abrirModal(modal());
    if (!c) setTimeout(() => $('combinada-nombre').focus(), 150);
}

function leerLimite() {
    if (!edicion.conLimite) return null;
    if (edicion.otro) {
        const valor = leerImporte($('combinada-limite-otro').value);
        return valor > 0 ? Math.round(valor * 100) / 100 : NaN;
    }
    return edicion.limite;
}

function pintarPanel() {
    $('combinada-grupos').innerHTML = obtenerGrupos().map(g => {
        const activo = edicion.grupos.has(g.id);
        return `<button type="button" class="grupo-pildora${activo ? ' activo' : ''}" data-grupo-comb="${escaparHTML(g.id)}" aria-pressed="${activo}">
            ${activo ? `<span class="grupo-pildora-check">${ICONO_CHECK}</span>` : ''}<span class="chip-punto" style="background:${g.color}"></span><span>${escaparHTML(g.nombre)}</span>
        </button>`;
    }).join('');
    $('combinada-con-limite').checked = edicion.conLimite;
    $('combinada-limite-opciones').classList.toggle('oculto', !edicion.conLimite);
    $('combinada-limite-atajos').innerHTML = ATAJOS.map(v => {
        const activo = !edicion.otro && edicion.limite === v;
        return `<button type="button" class="grupo-atajo${activo ? ' activo' : ''}" data-limite="${v}" aria-pressed="${activo}">${v} €</button>`;
    }).join('') + `<button type="button" class="grupo-atajo${edicion.otro ? ' activo' : ''}" data-limite="otro" aria-pressed="${edicion.otro}">Otro</button>`;
    $('combinada-limite-otro-campo').classList.toggle('oculto', !edicion.otro);
    $('combinada-aviso').textContent = obtenerDatosGrupos().aviso80
        ? 'Te avisamos al llegar al 80 % y si te pasas, como en los grupos'
        : 'Los avisos del 80 % están desactivados en Ajustes > Grupos de gasto';
    $('combinada-destacar').checked = edicion.destacar;
    $('combinada-resumen').checked = edicion.enResumen;
    $('btn-eliminar-combinada').classList.toggle('oculto', !edicion.id);
    pintarPrevia();
}

function pintarPrevia() {
    const n = edicion.grupos.size;
    $('combinada-nota').textContent = n >= 2 ? `${n} grupos elegidos` : n === 1 ? 'Elige al menos un grupo más' : 'Elige al menos 2 grupos';
    $('combinada-nota').classList.toggle('combinada-falta', n < 2);
    const movimientos = ayudas.obtenerMovimientos();
    const total = gastoDeTarjeta({ grupos: [...edicion.grupos] }, movimientos, edicion.meses);
    $('combinada-previa').textContent = n >= 2 ? `Este periodo sumaría ${eurosCortos(total)}` : '';
    const nombre = $('combinada-nombre').value.trim();
    $('btn-guardar-combinada').disabled = !nombre || n < 2 || Number.isNaN(leerLimite());
}

function guardar() {
    const nombre = $('combinada-nombre').value.trim();
    const limite = leerLimite();
    if (!nombre) return $('combinada-nombre').focus();
    if (edicion.grupos.size < 2 || Number.isNaN(limite)) return;
    const orden = obtenerGrupos().map(g => g.id);
    guardarCombinada({ id: edicion.id, nombre, grupos: orden.filter(id => edicion.grupos.has(id)), limite, destacar: edicion.destacar, enResumen: edicion.enResumen });
    ayudas.cerrarModal(modal());
    ayudas.alCambiar();
    ayudas.mostrarToast(edicion.id ? 'Tarjeta guardada' : 'Tarjeta combinada creada');
}

export function pedirEliminarCombinada(id) {
    const c = combinadaPorId(id);
    if (!c || !confirm(`¿Eliminar la tarjeta combinada "${c.nombre}"?\n\nLos grupos y sus gastos no cambian.`)) return false;
    const deshacer = eliminarCombinada(id);
    ayudas.alCambiar();
    ayudas.mostrarToast(`Tarjeta "${c.nombre}" eliminada`, { deshacer: () => { deshacer(); ayudas.alCambiar(); } });
    return true;
}

// --- MENÚ AL MANTENER PULSADA ---

let enMenu = null;
export function abrirMenuCombinada(id, opciones = {}) {
    const c = combinadaPorId(id);
    if (!c) return;
    enMenu = { id, opciones };
    $('acciones-tarjeta-titulo').textContent = c.nombre;
    $('acciones-tarjeta-formula').textContent = formulaCombinada(c);
    ayudas.abrirModal($('modal-acciones-tarjeta'));
}

// --- AJUSTES > GRUPOS DE GASTO: SECCIÓN "TARJETAS COMBINADAS" ---

function pintarAjustes() {
    const lista = $('lista-combinadas');
    if (!lista) return;
    const combinadas = obtenerCombinadas();
    lista.innerHTML = combinadas.length ? combinadas.map(c => {
        const extras = [c.destacar ? 'destacada' : '', c.enResumen ? 'en Resumen' : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="grupo-abrir comb-fila-ajustes" data-editar-combinada="${escaparHTML(c.id)}">
            ${icono}
            <span class="grupo-texto"><b>${escaparHTML(c.nombre)}</b><small>${escaparHTML(formulaCombinada(c))}${extras ? ` · ${extras}` : ''}</small></span>
            <span class="grupo-limite${c.limite > 0 ? '' : ' sin-limite'}">${c.limite > 0 ? `${eurosCortos(c.limite)}/${esModoNomina() ? 'ciclo' : 'mes'}` : 'Sin límite'}</span>
        </button>`;
    }).join('') : '<p class="comb-vacio">Suman el gasto de varios grupos, por ejemplo "Gastos personales" = Día a día + Caprichos.</p>';
}

// --- ARRANQUE ---

export function iniciarCombinadas(funcionesAyuda) {
    ayudas = funcionesAyuda;
    alPintarPantallaGrupos(pintarAjustes);
    pintarAjustes();
    const m = modal();
    $('combinada-nombre').addEventListener('input', pintarPrevia);
    $('combinada-grupos').addEventListener('click', e => {
        const b = e.target.closest('[data-grupo-comb]');
        if (!b) return;
        const id = b.getAttribute('data-grupo-comb');
        if (edicion.grupos.has(id)) edicion.grupos.delete(id); else edicion.grupos.add(id);
        pintarPanel();
        const mismo = $('combinada-grupos').querySelector(`[data-grupo-comb="${CSS.escape(id)}"]`);
        if (mismo) mismo.focus({ preventScroll: true });
    });
    $('combinada-con-limite').addEventListener('change', e => { edicion.conLimite = e.target.checked; pintarPanel(); });
    $('combinada-limite-atajos').addEventListener('click', e => {
        const b = e.target.closest('[data-limite]');
        if (!b) return;
        const valor = b.getAttribute('data-limite');
        edicion.otro = valor === 'otro';
        if (!edicion.otro) edicion.limite = Number(valor);
        pintarPanel();
        if (edicion.otro) $('combinada-limite-otro').focus();
    });
    $('combinada-limite-otro').addEventListener('input', pintarPrevia);
    $('combinada-destacar').addEventListener('change', e => { edicion.destacar = e.target.checked; });
    $('combinada-resumen').addEventListener('change', e => { edicion.enResumen = e.target.checked; });
    $('btn-eliminar-combinada').addEventListener('click', () => { if (pedirEliminarCombinada(edicion.id)) ayudas.cerrarModal(m); });
    $('formulario-combinada').addEventListener('submit', e => { e.preventDefault(); guardar(); });
    m.querySelector('.btn-cerrar').addEventListener('click', () => ayudas.cerrarModal(m));
    m.addEventListener('click', e => { if (e.target === m) ayudas.cerrarModal(m); });

    // Ajustes
    $('lista-combinadas').addEventListener('click', e => {
        const b = e.target.closest('[data-editar-combinada]');
        if (b) abrirCombinada(b.getAttribute('data-editar-combinada'));
    });
    $('btn-nueva-combinada-ajustes').addEventListener('click', () => abrirCombinada(null));

    // Menú de mantener pulsada
    const menu = $('modal-acciones-tarjeta');
    $('btn-accion-editar').addEventListener('click', () => {
        const datos = enMenu;
        ayudas.cerrarModal(menu);
        if (datos) abrirCombinada(datos.id, datos.opciones);
    });
    $('btn-accion-eliminar').addEventListener('click', () => {
        const datos = enMenu;
        ayudas.cerrarModal(menu);
        if (datos) setTimeout(() => pedirEliminarCombinada(datos.id), 50);
    });
    menu.querySelector('.btn-cerrar').addEventListener('click', () => ayudas.cerrarModal(menu));
    menu.addEventListener('click', e => { if (e.target === menu) ayudas.cerrarModal(menu); });
}
