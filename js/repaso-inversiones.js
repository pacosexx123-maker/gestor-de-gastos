// Al terminar una importación de órdenes del bróker: qué hacer con las compras y aportaciones sin movimiento
// vinculado (vinculos-inversion.js). Según el ajuste "Al importar inversiones" (Ajustes > Inversiones):
//   preguntar (por defecto): panel de repaso con un interruptor por operación, la cuenta y las coincidencias;
//   siempre: se vinculan sin preguntar (cuenta principal; las coincidencias se vinculan a su movimiento);
//   nunca: no se hace nada.
// Coincidencia: un movimiento de tipo Inversión con dinero pendiente, del mismo importe (±1 €) y a 5 días o menos.
// El mismo panel sirve para revisar las operaciones antiguas sin vincular (Ajustes > Inversiones): de la más
// reciente a la más antigua y sin marcar ninguna, con el atajo "Marcar las del ciclo actual".

import { formatoEurosVisible as formatoEuros } from './utils.js?v=86';
import { obtenerInversiones, reemplazarInversiones, escaparHTML } from './inversiones.js?v=86';
import { esCompra, totalOperacion, buscarCoincidencia, vincularOperaciones, cuentas, cuentaPrincipal, ajusteCoincidencia } from './vinculos-inversion.js?v=86';
import { periodoDeFecha, periodoActual } from './periodos.js?v=86';

export const CLAVE_IMPORTAR = 'importarInversiones';
const MODOS = ['preguntar', 'siempre', 'nunca'];

export function modoImportar() {
    let valor = null;
    try { valor = localStorage.getItem(CLAVE_IMPORTAR); } catch (error) { /* sin acceso */ }
    return MODOS.includes(valor) ? valor : 'preguntar';
}

export function cambiarModoImportar(modo) {
    try {
        if (modo === 'siempre' || modo === 'nunca') localStorage.setItem(CLAVE_IMPORTAR, modo);
        else localStorage.removeItem(CLAVE_IMPORTAR); // "Preguntar" es lo de siempre: no se guarda
    } catch (error) { /* sin acceso */ }
}

let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, alCambiarVinculos (vienen de main.js)
let filas = []; // { op, coincidencia, activa, misma }
let revisando = false; // abierto desde Ajustes > Inversiones (operaciones antiguas) y no tras una importación
let alTerminarRevision = null;

const $ = id => document.getElementById(id);
const redondear = n => Math.round(n * 100) / 100;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const fechaCorta = f => { const [anio, mes, dia] = f.split('-').map(Number); return `${dia} ${MESES[mes - 1]}${anio !== new Date().getFullYear() ? ` ${anio}` : ''}`; };
const sumar = lista => redondear(lista.reduce((s, f) => s + totalOperacion(f.op), 0));
const textoCantidad = n => `${n} ${n === 1 ? 'aportación' : 'aportaciones'}`;
const textoOperaciones = n => `${n} ${n === 1 ? 'operación' : 'operaciones'}`;
const delCicloActual = f => periodoDeFecha(f.op.fecha) === periodoActual();

// Compras y aportaciones que no cuentan en ningún ciclo: sin movimiento vinculado y sin dinero asignado desde
// un movimiento con pendiente ("Asignar"), que ya cuenta por ese movimiento
export function operacionesSinVincular(lista = obtenerInversiones()) {
    return lista.filter(op => esCompra(op) && !op.movimientoId && !(op.desdePendiente || []).length && totalOperacion(op) > 0 && op.fecha);
}

// Una fila por operación. Las coincidencias se buscan por fecha (de la más antigua a la más reciente) y un
// movimiento con pendiente no se reparte más allá de lo que le queda.
function prepararFilas(ops, { activas = true } = {}) {
    const usados = new Map();
    return [...ops].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)).map(op => {
        const coincidencia = buscarCoincidencia(op, usados);
        if (coincidencia) {
            const id = coincidencia.movimiento.id;
            const asignado = ajusteCoincidencia(op, coincidencia) ? totalOperacion(op) : Math.min(totalOperacion(op), coincidencia.pendiente);
            usados.set(id, redondear((usados.get(id) || 0) + asignado));
        }
        return { op, coincidencia, activa: activas, misma: !!coincidencia };
    });
}

function vincular(lista, cuentaId) {
    vincularOperaciones(lista.map(f => ({ op: f.op, cuentaId, coincidencia: f.misma ? f.coincidencia : null })));
    reemplazarInversiones(obtenerInversiones()); // guarda los vínculos de las operaciones
    if (ayudas.alCambiarVinculos) ayudas.alCambiarVinculos();
}

// Se llama con las operaciones recién añadidas (las mismas que hay en la lista de Inversiones).
// Devuelve lo que hay que añadir al aviso de la importación, o null si se abre el panel (su título ya lo dice
// y el aviso taparía sus botones).
export function alImportarOperaciones(ops) {
    const sinVinculo = operacionesSinVincular(ops);
    const modo = modoImportar();
    if (!sinVinculo.length || modo === 'nunca') return '';
    const lista = prepararFilas(sinVinculo);
    if (modo === 'siempre') {
        vincular(lista, cuentaPrincipal());
        const mismas = lista.filter(f => f.misma).length;
        return ` · ${lista.length === 1 ? 'restada de tu ciclo' : 'restadas de tus ciclos'}` +
            (mismas ? ` (${mismas === 1 ? '1 ya estaba apuntada' : `${mismas} ya estaban apuntadas`})` : '');
    }
    filas = lista;
    revisando = false;
    abrirPanel();
    return null;
}

// Ajustes > Inversiones: "Revisar operaciones sin vincular". alTerminar se llama si se vincula alguna.
export function revisarSinVincular(alTerminar = null) {
    const ops = operacionesSinVincular();
    if (!ops.length) return ayudas.mostrarToast('Todas tus compras y aportaciones cuentan ya en sus ciclos');
    filas = prepararFilas(ops, { activas: false }).reverse(); // de la más reciente a la más antigua
    revisando = true;
    alTerminarRevision = alTerminar;
    abrirPanel();
}

// --- PANEL DE REPASO ---

// Si los importes no son iguales: menos de 1 € de diferencia, el movimiento se ajusta al importe real;
// 1 € o más, la diferencia sigue sin asignar
function textoDiferencia(f) {
    const total = totalOperacion(f.op), c = f.coincidencia;
    if (Math.abs(c.pendiente - total) <= 0.005) return '';
    if (ajusteCoincidencia(f.op, c)) return ` de ${formatoEuros(c.pendiente)}: ${f.misma ? 'se ajustará' : 'se ajustaría'} a ${formatoEuros(total)}`;
    return ` (${formatoEuros(c.pendiente)} sin asignar)`;
}

function pintarAtajoCiclo() {
    const boton = $('btn-repaso-ciclo');
    const delCiclo = revisando ? filas.filter(delCicloActual) : [];
    boton.classList.toggle('oculto', !delCiclo.length);
    if (!delCiclo.length) return;
    const todas = delCiclo.every(f => f.activa);
    boton.textContent = `${todas ? 'Desmarcar' : 'Marcar'} las del ciclo actual (${delCiclo.length})`;
    boton.setAttribute('aria-pressed', todas);
}

function pintarFilas() {
    $('repaso-lista').innerHTML = filas.map((f, i) => {
        const total = totalOperacion(f.op);
        const c = f.coincidencia;
        return `<div class="repaso-fila${f.activa ? '' : ' apagada'}">
            <div class="repaso-linea">
                <span class="mf-panel-texto"><b id="repaso-nombre-${i}">${escaparHTML(f.op.nombre || f.op.isin || 'Inversión')}</b><small>${fechaCorta(f.op.fecha)} · ${formatoEuros(total)}</small></span>
                <label class="interruptor"><input type="checkbox" data-activa="${i}"${f.activa ? ' checked' : ''} aria-labelledby="repaso-nombre-${i}"><span></span></label>
            </div>
            ${c && f.activa ? `<p class="repaso-coincide" id="repaso-coincide-${i}">Coincide con tu inversión del ${fechaCorta(c.movimiento.fecha)}${textoDiferencia(f)}</p>
            <div class="control-segmentado control-ancho repaso-elegir" role="group" aria-labelledby="repaso-coincide-${i}">
                <button type="button" data-misma="${i}" data-valor="1" class="${f.misma ? 'activo' : ''}" aria-pressed="${f.misma}">Es la misma</button>
                <button type="button" data-misma="${i}" data-valor="0" class="${f.misma ? '' : 'activo'}" aria-pressed="${!f.misma}">Es otra distinta</button>
            </div>` : ''}
        </div>`;
    }).join('');
    // La cuenta solo hace falta para los movimientos nuevos
    const hayNuevos = filas.some(f => f.activa && !f.misma);
    $('repaso-cuenta-grupo').classList.toggle('oculto', !hayNuevos || !cuentas().length);
    pintarAtajoCiclo();
    const activas = filas.filter(f => f.activa);
    $('repaso-total').textContent = activas.length
        ? `Se restarán ${formatoEuros(sumar(activas))} de ${activas.length === 1 ? 'tu ciclo' : 'tus ciclos'}`
        : 'No se restará ninguna';
}

function abrirPanel() {
    const n = filas.length;
    if (revisando) {
        $('repaso-titulo').textContent = 'Operaciones sin vincular';
        $('repaso-subtitulo').textContent = `${n === 1 ? 'Tienes 1 compra o aportación' : `Tienes ${n} compras y aportaciones`} (${formatoEuros(sumar(filas))}) que no ${n === 1 ? 'cuenta' : 'cuentan'} en ningún ciclo. ` +
            'Marca las que quieras restar: cada una se apunta en Gastos como Inversión, con la fecha de su operación.';
    } else {
        $('repaso-titulo').textContent = `Has importado ${textoCantidad(n)} (${formatoEuros(sumar(filas))})`;
        $('repaso-subtitulo').textContent = n === 1
            ? '¿Restarla de tu ciclo? Se apunta en Gastos como Inversión, con la fecha de la operación.'
            : '¿Restarlas de tus ciclos? Cada una se apunta en Gastos como Inversión, con la fecha de su operación.';
    }
    $('btn-repaso-ahora-no').textContent = revisando ? 'Cerrar' : 'Ahora no';
    const select = $('repaso-cuenta');
    select.innerHTML = cuentas().map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre || 'Cuenta')}</option>`).join('') +
        '<option value="">Sin cuenta (no cambia ningún saldo)</option>';
    select.value = cuentaPrincipal();
    pintarFilas();
    const modal = $('modal-repaso-inversiones');
    ayudas.abrirModal(modal);
    modal.querySelector('.modal-contenido').scrollTop = 0;
}

function confirmar() {
    const elegidas = filas.filter(f => f.activa);
    const cuentaId = $('repaso-cuenta').value;
    const alTerminar = revisando ? alTerminarRevision : null;
    const textoN = revisando ? textoOperaciones : textoCantidad;
    filas = [];
    ayudas.cerrarModal($('modal-repaso-inversiones'));
    if (!elegidas.length) return;
    vincular(elegidas, cuentaId);
    if (alTerminar) alTerminar();
    ayudas.mostrarToast(elegidas.length === 1
        ? `${revisando ? 'Operación restada' : 'Aportación restada'} de su ciclo`
        : `${textoN(elegidas.length)} restadas de sus ciclos`);
}

function ahoraNo() {
    const avisar = filas.length > 0 && !revisando;
    filas = [];
    ayudas.cerrarModal($('modal-repaso-inversiones'));
    if (avisar) ayudas.mostrarToast('Puedes restarlas luego desde cada operación');
}

function alternarCicloActual() {
    const delCiclo = filas.filter(delCicloActual);
    const marcar = !delCiclo.every(f => f.activa);
    delCiclo.forEach(f => { f.activa = marcar; });
    pintarFilas();
}

export function iniciarRepasoInversiones(funcionesAyuda) {
    ayudas = funcionesAyuda;
    const modal = $('modal-repaso-inversiones');
    $('repaso-lista').addEventListener('change', e => {
        const i = e.target.getAttribute('data-activa');
        if (i === null || !filas[i]) return;
        filas[i].activa = e.target.checked;
        pintarFilas();
        const input = $('repaso-lista').querySelector(`[data-activa="${i}"]`);
        if (input) input.focus({ preventScroll: true });
    });
    $('repaso-lista').addEventListener('click', e => {
        const boton = e.target.closest('[data-misma]');
        if (!boton) return;
        const i = boton.getAttribute('data-misma');
        if (!filas[i]) return;
        filas[i].misma = boton.getAttribute('data-valor') === '1';
        pintarFilas();
        const otro = $('repaso-lista').querySelector(`[data-misma="${i}"][data-valor="${boton.getAttribute('data-valor')}"]`);
        if (otro) otro.focus({ preventScroll: true });
    });
    $('btn-repaso-ciclo').addEventListener('click', alternarCicloActual);
    $('btn-repaso-confirmar').addEventListener('click', confirmar);
    $('btn-repaso-ahora-no').addEventListener('click', ahoraNo);
    modal.querySelector('.btn-cerrar').addEventListener('click', ahoraNo);
    modal.addEventListener('click', e => { if (e.target === modal) ahoraNo(); });
}
