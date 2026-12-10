// Cuenta de cada inversión (para el patrimonio, patrimonio.js): las opciones del selector «Cuenta», el aviso
// «X inversiones sin cuenta · Asignar» de Inversiones y la ventana para asignarlas, una a una o todas a la vez.
// Una inversión es un activo abierto (o una cartera de activos): al asignarla se pone cuentaId en sus operaciones
// que aún no tienen cuenta. Se puede elegir cualquier cuenta (primero las que aparecen en Inversiones).

import { leerDato, usosCuenta } from './datos.js?v=92';
import { calcularPosiciones, claveActivo, escaparHTML, guardarInversionesEnMemoria, formatoEurosVisible } from './utils.js?v=92';
import { cuentaDeOperacion } from './patrimonio.js?v=92';

const $ = id => document.getElementById(id);
const ICONO = '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>';
let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, obtenerInversiones, alCambiar

export function cuentasParaInversion() {
    const lista = (leerDato('cuentas') || []).filter(c => c && c.id);
    return [...lista.filter(c => usosCuenta(c).inversiones), ...lista.filter(c => !usosCuenta(c).inversiones)];
}

// Opciones de un <select> de cuenta; vacia: el texto de la opción sin cuenta, al final ('' para no ponerla)
export function opcionesCuenta(vacia = 'Sin cuenta') {
    return cuentasParaInversion().map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`).join('') +
        (vacia ? `<option value="">${escaparHTML(vacia)}</option>` : '');
}

// Pone el valor si es una cuenta que existe (si no, «Sin cuenta»)
export function elegirCuenta(select, id) {
    select.value = id && cuentasParaInversion().some(c => c.id === id) ? id : '';
}

// La cuenta de las operaciones de un activo ('' si no tiene, o si están en varias)
export function cuentaDeActivo(clave) {
    const ids = new Set(ayudas.obtenerInversiones().filter(op => claveActivo(op) === clave).map(op => cuentaDeOperacion(op)));
    return ids.size === 1 ? [...ids][0] : '';
}

// Activos abiertos con alguna operación sin cuenta (lo más invertido primero). Sin cuentas, no hay a cuál asignar.
export function activosSinCuenta() {
    const cuentas = cuentasParaInversion();
    if (!cuentas.length) return [];
    const ops = ayudas.obtenerInversiones();
    const sin = new Set(ops.filter(op => !cuentaDeOperacion(op, cuentas)).map(claveActivo));
    if (!sin.size) return [];
    return calcularPosiciones(ops).filter(p => !p.cerrada && p.total > 0.005 && sin.has(p.clave)).sort((a, b) => b.total - a.total);
}

function asignar(claves, cuentaId) {
    const elegidas = new Set(claves);
    const cambiadas = ayudas.obtenerInversiones().filter(op => elegidas.has(claveActivo(op)) && !cuentaDeOperacion(op));
    cambiadas.forEach(op => { op.cuentaId = cuentaId; });
    guardarInversionesEnMemoria(ayudas.obtenerInversiones());
    ayudas.alCambiar();
    const cuenta = cuentasParaInversion().find(c => c.id === cuentaId);
    const n = elegidas.size;
    ayudas.mostrarToast(`${n === 1 ? '1 inversión' : `${n} inversiones`} en ${cuenta ? cuenta.nombre : 'la cuenta'}`, {
        deshacer: () => {
            cambiadas.forEach(op => { delete op.cuentaId; });
            guardarInversionesEnMemoria(ayudas.obtenerInversiones());
            ayudas.alCambiar();
            if (!$('modal-sin-cuenta').classList.contains('oculto')) pintarVentana();
        }
    });
}

// --- AVISO EN INVERSIONES ---

export function pintarAvisoSinCuenta() {
    const caja = $('inv-sin-cuenta');
    if (!caja || !ayudas.obtenerInversiones) return;
    const n = activosSinCuenta().length;
    caja.classList.toggle('oculto', !n);
    caja.innerHTML = n ? `<span class="inv-pendiente-icono" aria-hidden="true">${ICONO}</span>
        <p class="inv-pendiente-titulo"><b>${n}</b> ${n === 1 ? 'inversión' : 'inversiones'} sin cuenta</p>
        <button type="button" class="inv-pendiente-btn" id="btn-asignar-cuentas">Asignar</button>` : '';
    if (!$('modal-sin-cuenta').classList.contains('oculto')) pintarVentana();
}

// --- VENTANA PARA ASIGNAR ---

function pintarVentana() {
    const lista = activosSinCuenta();
    if (!lista.length) { ayudas.cerrarModal($('modal-sin-cuenta')); return; }
    $('sin-cuenta-resumen').textContent = `${lista.length} ${lista.length === 1 ? 'inversión' : 'inversiones'} sin cuenta`;
    const todas = $('sin-cuenta-todas');
    const antes = todas.value;
    todas.innerHTML = opcionesCuenta('');
    if (antes) elegirCuenta(todas, antes);
    $('btn-sin-cuenta-todas').textContent = lista.length === 1 ? 'Asignar' : `Asignar las ${lista.length}`;
    $('sin-cuenta-lista').innerHTML = lista.map(p => `<div class="sin-cuenta-fila">
            <span class="sin-cuenta-texto"><b>${escaparHTML(p.nombre || p.isin || 'Sin nombre')}</b><small>${escaparHTML([p.tipo, `${formatoEurosVisible(p.total)} invertidos`].filter(Boolean).join(' · '))}</small></span>
            <select class="sin-cuenta-select" data-clave="${escaparHTML(p.clave)}" aria-label="Cuenta de ${escaparHTML(p.nombre || p.isin || 'esta inversión')}"><option value="">Elegir…</option>${opcionesCuenta('')}</select>
        </div>`).join('');
    $('sin-cuenta-lista').querySelectorAll('.sin-cuenta-select').forEach(s => { s.value = ''; });
}

export function abrirAsignarCuentas() {
    $('sin-cuenta-todas').innerHTML = '';
    pintarVentana();
    if (activosSinCuenta().length) ayudas.abrirModal($('modal-sin-cuenta'));
}

export function iniciarCuentasInversion(funcionesAyuda) {
    ayudas = funcionesAyuda;
    const modal = $('modal-sin-cuenta');
    $('inv-sin-cuenta').addEventListener('click', e => { if (e.target.closest('#btn-asignar-cuentas')) abrirAsignarCuentas(); });
    $('sin-cuenta-lista').addEventListener('change', e => {
        const s = e.target.closest('.sin-cuenta-select');
        if (s && s.value) asignar([s.getAttribute('data-clave')], s.value);
    });
    $('btn-sin-cuenta-todas').addEventListener('click', () => {
        const id = $('sin-cuenta-todas').value;
        if (!id) return;
        asignar(activosSinCuenta().map(p => p.clave), id);
    });
    $('btn-cerrar-sin-cuenta').addEventListener('click', () => ayudas.cerrarModal(modal));
    modal.addEventListener('click', e => { if (e.target === modal) ayudas.cerrarModal(modal); });
}
