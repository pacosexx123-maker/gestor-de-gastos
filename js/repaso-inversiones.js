// Al terminar una importación de órdenes del bróker: qué hacer con las compras y aportaciones sin movimiento
// vinculado (vinculos-inversion.js). Según el ajuste "Al importar inversiones" (Ajustes > Inversiones):
//   preguntar (por defecto): panel de repaso con un interruptor por operación, la cuenta y las coincidencias;
//   siempre: se vinculan sin preguntar (cuenta principal; las coincidencias se vinculan a su movimiento);
//   nunca: no se hace nada.
// Coincidencia: un movimiento de tipo Inversión con dinero pendiente, del mismo importe (±1 €) y a 5 días o menos.

import { formatoEurosVisible as formatoEuros } from './utils.js?v=64';
import { obtenerInversiones, reemplazarInversiones, escaparHTML } from './inversiones.js?v=64';
import { esCompra, totalOperacion, buscarCoincidencia, vincularOperaciones, cuentas, cuentaPrincipal } from './vinculos-inversion.js?v=64';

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

const $ = id => document.getElementById(id);
const redondear = n => Math.round(n * 100) / 100;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const fechaCorta = f => { const [anio, mes, dia] = f.split('-').map(Number); return `${dia} ${MESES[mes - 1]}${anio !== new Date().getFullYear() ? ` ${anio}` : ''}`; };
const sumar = lista => redondear(lista.reduce((s, f) => s + totalOperacion(f.op), 0));
const textoCantidad = n => `${n} ${n === 1 ? 'aportación' : 'aportaciones'}`;

// Una fila por operación, por fecha. Un movimiento con pendiente no se reparte más allá de lo que le queda.
function prepararFilas(ops) {
    const usados = new Map();
    return [...ops].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)).map(op => {
        const coincidencia = buscarCoincidencia(op, usados);
        if (coincidencia) {
            const id = coincidencia.movimiento.id;
            usados.set(id, redondear((usados.get(id) || 0) + Math.min(totalOperacion(op), coincidencia.pendiente)));
        }
        return { op, coincidencia, activa: true, misma: !!coincidencia };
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
    const sinVinculo = ops.filter(op => esCompra(op) && !op.movimientoId && totalOperacion(op) > 0);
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
    abrirPanel();
    return null;
}

// --- PANEL DE REPASO ---

function pintarFilas() {
    $('repaso-lista').innerHTML = filas.map((f, i) => {
        const total = totalOperacion(f.op);
        const c = f.coincidencia;
        return `<div class="repaso-fila${f.activa ? '' : ' apagada'}">
            <div class="repaso-linea">
                <span class="mf-panel-texto"><b id="repaso-nombre-${i}">${escaparHTML(f.op.nombre || f.op.isin || 'Inversión')}</b><small>${fechaCorta(f.op.fecha)} · ${formatoEuros(total)}</small></span>
                <label class="interruptor"><input type="checkbox" data-activa="${i}"${f.activa ? ' checked' : ''} aria-labelledby="repaso-nombre-${i}"><span></span></label>
            </div>
            ${c && f.activa ? `<p class="repaso-coincide" id="repaso-coincide-${i}">Coincide con tu inversión del ${fechaCorta(c.movimiento.fecha)}${Math.abs(c.pendiente - total) > 0.005 ? ` (${formatoEuros(c.pendiente)} sin asignar)` : ''}</p>
            <div class="control-segmentado control-ancho repaso-elegir" role="group" aria-labelledby="repaso-coincide-${i}">
                <button type="button" data-misma="${i}" data-valor="1" class="${f.misma ? 'activo' : ''}" aria-pressed="${f.misma}">Es la misma</button>
                <button type="button" data-misma="${i}" data-valor="0" class="${f.misma ? '' : 'activo'}" aria-pressed="${!f.misma}">Es otra distinta</button>
            </div>` : ''}
        </div>`;
    }).join('');
    // La cuenta solo hace falta para los movimientos nuevos
    const hayNuevos = filas.some(f => f.activa && !f.misma);
    $('repaso-cuenta-grupo').classList.toggle('oculto', !hayNuevos || !cuentas().length);
    const activas = filas.filter(f => f.activa);
    $('repaso-total').textContent = activas.length
        ? `Se restarán ${formatoEuros(sumar(activas))} de ${activas.length === 1 ? 'tu ciclo' : 'tus ciclos'}`
        : 'No se restará ninguna';
}

function abrirPanel() {
    const n = filas.length;
    $('repaso-titulo').textContent = `Has importado ${textoCantidad(n)} (${formatoEuros(sumar(filas))})`;
    $('repaso-subtitulo').textContent = n === 1
        ? '¿Restarla de tu ciclo? Se apunta en Gastos como Inversión, con la fecha de la operación.'
        : '¿Restarlas de tus ciclos? Cada una se apunta en Gastos como Inversión, con la fecha de su operación.';
    const select = $('repaso-cuenta');
    select.innerHTML = cuentas().map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre || 'Cuenta')}</option>`).join('') +
        '<option value="">Sin cuenta (no cambia ningún saldo)</option>';
    select.value = cuentaPrincipal();
    pintarFilas();
    ayudas.abrirModal($('modal-repaso-inversiones'));
}

function confirmar() {
    const elegidas = filas.filter(f => f.activa);
    const cuentaId = $('repaso-cuenta').value;
    filas = [];
    ayudas.cerrarModal($('modal-repaso-inversiones'));
    if (!elegidas.length) return;
    vincular(elegidas, cuentaId);
    ayudas.mostrarToast(elegidas.length === 1 ? 'Aportación restada de tu ciclo' : `${textoCantidad(elegidas.length)} restadas de tus ciclos`);
}

function ahoraNo() {
    const habia = filas.length > 0;
    filas = [];
    ayudas.cerrarModal($('modal-repaso-inversiones'));
    if (habia) ayudas.mostrarToast('Puedes restarlas luego desde cada operación');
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
    $('btn-repaso-confirmar').addEventListener('click', confirmar);
    $('btn-repaso-ahora-no').addEventListener('click', ahoraNo);
    modal.querySelector('.btn-cerrar').addEventListener('click', ahoraNo);
    modal.addEventListener('click', e => { if (e.target === modal) ahoraNo(); });
}
