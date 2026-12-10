// Traspasos entre cuentas: el dinero pasa de una cuenta a otra. Resta en la de origen y suma en la de destino.
// No es gasto ni ingreso: no cuenta en Gastos, ni en los ciclos, ni en los grupos, ni en el ahorro ni en los límites,
// y no deja dinero pendiente en Inversiones. Solo cambia los saldos (resumen.js los suma desde la fecha del saldo inicial).
// Datos (localStorage "traspasos"): [{ id, desde, a, importe, fecha, nota? }]

import { abrirCalendario } from './calendario.js?v=93';
import { campoImporte, ponerImporte, pulsarTeclaImporte, formatoImporte } from './campo-importe.js?v=93';
import { cerrarTecladoMovil } from './teclado-movil.js?v=93';
import { leerDato, guardarDato, nuevoId } from './datos.js?v=93';
import { escaparHTML, obtenerFechaHoy, formatoNumero } from './utils.js?v=93';
import { eurosCortos } from './grupos.js?v=93';
import { capturarCifras, animarCifras } from './animar-cifras.js?v=93';

const $ = id => document.getElementById(id);
const redondear = v => Math.round((Number(v) || 0) * 100) / 100;
const esFecha = f => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f);
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const CIERRE = 220;

let ayudas = {}; // saldoCuenta, alCambiar, abrirModal, cerrarModal, mostrarToast
let traspasos = limpiar(leerDato('traspasos'));

function limpiarTraspaso(t) {
    if (!t || typeof t !== 'object' || typeof t.desde !== 'string' || typeof t.a !== 'string' || !t.desde || !t.a || t.desde === t.a) return null;
    const importe = redondear(t.importe);
    if (!(importe > 0)) return null;
    const limpio = { id: typeof t.id === 'string' && t.id ? t.id : nuevoId(), desde: t.desde, a: t.a, importe, fecha: esFecha(t.fecha) ? t.fecha : obtenerFechaHoy() };
    if (typeof t.nota === 'string' && t.nota.trim()) limpio.nota = t.nota.trim().slice(0, 80);
    return limpio;
}

function limpiar(valor) {
    return Array.isArray(valor) ? valor.map(limpiarTraspaso).filter(Boolean) : [];
}

function guardar() {
    guardarDato('traspasos', traspasos);
}

// Copias de seguridad: las anteriores a los traspasos no los traen y se restauran sin ninguno
export function obtenerTraspasos() {
    return traspasos;
}

export function reemplazarTraspasos(valor) {
    traspasos = limpiar(valor);
    guardar();
}

// Un traspaso hecho por la app (p. ej. al cambiar un objetivo de cuenta, resumen.js). Devuelve el guardado o null.
export function anadirTraspaso(datos) {
    const t = limpiarTraspaso(datos);
    if (!t) return null;
    traspasos.push(t);
    guardar();
    return t;
}

export function quitarTraspaso(id) {
    const antes = traspasos.length;
    traspasos = traspasos.filter(t => t.id !== id);
    if (traspasos.length !== antes) guardar();
}

// Lo que mueven los traspasos en el saldo de una cuenta desde una fecha
export function movidoPorTraspasos(cuentaId, desde) {
    let total = 0;
    traspasos.forEach(t => {
        if (t.fecha < desde) return;
        if (t.desde === cuentaId) total -= t.importe;
        if (t.a === cuentaId) total += t.importe;
    });
    return total;
}

// Traspasos de una cuenta (los más recientes primero), para "Últimos movimientos de la cuenta"
export function traspasosDeCuenta(cuentaId) {
    return traspasos.filter(t => t.desde === cuentaId || t.a === cuentaId);
}

const cuentas = () => { const l = leerDato('cuentas'); return Array.isArray(l) ? l.filter(c => c && c.id) : []; };
const cuentaPorId = id => cuentas().find(c => c.id === id) || null;
export const nombreCuenta = id => (cuentaPorId(id) || {}).nombre || 'Cuenta eliminada';
const euros = v => `${formatoNumero(v, Number.isInteger(v) ? 0 : 2).replace('-', '−')} €`;

// --- PANEL ---

let panel = null; // { importe: '1234,5', desde, a, fecha, nota, editandoId }

const importeNumero = () => parseFloat((panel.importe || '0').replace(',', '.')) || 0;

function fechaRelativa(dias) {
    const f = new Date();
    f.setDate(f.getDate() + dias);
    return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
}

function textoFecha(fecha) {
    const [anio, mes, dia] = fecha.split('-').map(Number);
    const texto = `${dia} ${MESES_CORTOS[mes - 1]}`;
    return anio === new Date().getFullYear() ? texto : `${texto} ${anio}`;
}

const conTecladoDeLaApp = () => { try { return localStorage.getItem('tecladoImporte') === 'app'; } catch (e) { return false; } };

// Saldo de la cuenta sin este traspaso (al editar) y cómo queda con él
function saldoSin(id) {
    let saldo = ayudas.saldoCuenta ? ayudas.saldoCuenta(id) : 0;
    const editando = panel.editandoId ? traspasos.find(t => t.id === panel.editandoId) : null;
    if (editando) {
        const cuenta = cuentaPorId(id);
        const desde = cuenta && cuenta.fechaSaldoInicial ? cuenta.fechaSaldoInicial : '';
        if (editando.fecha >= desde) {
            if (editando.desde === id) saldo += editando.importe;
            if (editando.a === id) saldo -= editando.importe;
        }
    }
    return redondear(saldo);
}

function pintar() {
    const valor = importeNumero();
    const caja = $('tr-importe');
    const texto = formatoImporte(panel.importe);
    if ($('tr-campo-importe').value !== texto) ponerImporte($('tr-campo-importe'), panel.importe);
    $('tr-cifra').textContent = texto || '0';
    caja.classList.toggle('vacio', !panel.importe);
    $('tr-atajos').querySelectorAll('[data-atajo]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-atajo')) === valor)));
    const lista = cuentas();
    const opciones = lista.map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`).join('');
    ['desde', 'a'].forEach(lado => {
        const select = $(`tr-${lado}`);
        if (select.innerHTML !== opciones) select.innerHTML = opciones;
        select.value = panel[lado];
        const id = panel[lado];
        const antes = saldoSin(id);
        const despues = redondear(antes + (lado === 'desde' ? -valor : valor));
        $(`tr-${lado}-nombre`).textContent = cuentaPorId(id) ? nombreCuenta(id) : 'Elige una cuenta';
        const caja = $(`tr-${lado}-saldo`);
        caja.textContent = cuentaPorId(id) ? (valor > 0 ? `${euros(antes)} → ` : euros(antes)) : '';
        if (cuentaPorId(id) && valor > 0) {
            const queda = document.createElement('span');
            queda.textContent = euros(despues);
            if (despues < 0) queda.className = 'tr-negativo';
            caja.appendChild(queda);
        }
    });
    const misma = panel.desde && panel.desde === panel.a;
    const negativo = !misma && valor > 0 && cuentaPorId(panel.desde) ? quedaEnOrigen() : null;
    const aviso = $('tr-aviso');
    aviso.textContent = lista.length < 2 ? 'Necesitas al menos dos cuentas para traspasar.' : misma ? 'Elige dos cuentas distintas.'
        : negativo !== null && negativo < 0 ? `${nombreCuenta(panel.desde)} se quedará en ${euros(negativo)}` : '';
    aviso.classList.toggle('oculto', !aviso.textContent);
    aviso.classList.toggle('tr-aviso-negativo', !(lista.length < 2 || misma) && !!aviso.textContent);
    // Fecha
    let alguna = false;
    $('tr-fechas').querySelectorAll('[data-tr-fecha]').forEach(b => {
        const activa = fechaRelativa(Number(b.getAttribute('data-tr-fecha'))) === panel.fecha;
        alguna = alguna || activa;
        b.classList.toggle('activo', activa);
        b.setAttribute('aria-pressed', String(activa));
    });
    const otra = $('tr-otra');
    otra.classList.toggle('activo', !alguna);
    otra.setAttribute('aria-pressed', String(!alguna));
    otra.textContent = alguna ? 'Otra fecha' : textoFecha(panel.fecha);
    // Botón
    const boton = $('btn-traspasar');
    const valido = valor > 0 && cuentaPorId(panel.desde) && cuentaPorId(panel.a) && !misma;
    boton.disabled = !valido;
    boton.textContent = !(valor > 0) ? 'Escribe un importe' : panel.editandoId ? `Guardar traspaso · ${euros(valor)}` : `Traspasar ${euros(valor)}`;
}

// Cómo queda la cuenta de origen con el importe escrito
const quedaEnOrigen = () => redondear(saldoSin(panel.desde) - redondear(importeNumero()));

// Teclado propio de la app (si se ha elegido en Ajustes) y teclado físico
function pulsarTecla(tecla) {
    const texto = pulsarTeclaImporte(panel.importe, tecla);
    if (texto === null) return;
    panel.importe = texto;
    pintar();
}

// opciones: { editandoId } para editar uno; { desde } para empezar desde esa cuenta
export function abrirTraspaso(opciones = {}) {
    const lista = cuentas();
    const editando = opciones.editandoId ? traspasos.find(t => t.id === opciones.editandoId) : null;
    const desde = editando ? editando.desde : opciones.desde && cuentaPorId(opciones.desde) ? opciones.desde : (lista[0] || {}).id || '';
    const a = editando ? editando.a : ((lista.find(c => c.id !== desde) || {}).id || '');
    panel = {
        importe: editando ? String(editando.importe).replace('.', ',') : '',
        desde, a, fecha: editando ? editando.fecha : obtenerFechaHoy(), nota: editando ? editando.nota || '' : '',
        editandoId: editando ? editando.id : null
    };
    $('titulo-traspaso').textContent = editando ? 'Editar traspaso' : 'Traspasar entre cuentas';
    $('tr-nota').value = panel.nota;
    $('btn-eliminar-traspaso').classList.toggle('oculto', !editando);
    const deLaApp = conTecladoDeLaApp();
    $('modal-traspaso').classList.toggle('teclado-app', deLaApp);
    $('tr-campo-importe').readOnly = deLaApp;
    $('tr-campo-importe').tabIndex = deLaApp ? -1 : 0;
    pintar();
    ayudas.abrirModal($('modal-traspaso'));
}

function cerrar() {
    cerrarTecladoMovil($('modal-traspaso'));
    ayudas.cerrarModal($('modal-traspaso'));
    panel = null;
}

function textoAviso(t) {
    return `${eurosCortos(t.importe)} de ${nombreCuenta(t.desde)} a ${nombreCuenta(t.a)}`;
}

// Cambia los traspasos, vuelve a pintar y anima los saldos (como al guardar un movimiento)
function aplicar(cambio, { retraso = 0 } = {}) {
    const antes = capturarCifras();
    cambio();
    guardar();
    ayudas.alCambiar();
    animarCifras(antes, { retraso });
}

function confirmar() {
    if (!panel) return;
    const valor = redondear(importeNumero());
    if (!(valor > 0) || !cuentaPorId(panel.desde) || !cuentaPorId(panel.a) || panel.desde === panel.a) return;
    // Puede ser intencionado: se avisa, pero se deja
    if (quedaEnOrigen() < 0 && !confirm(`¿Traspasar igualmente? ${nombreCuenta(panel.desde)} se quedará en negativo`)) return;
    const datos = limpiarTraspaso({ id: panel.editandoId || nuevoId(), desde: panel.desde, a: panel.a, importe: valor, fecha: panel.fecha, nota: $('tr-nota').value });
    const editandoId = panel.editandoId;
    cerrar();
    if (editandoId) {
        const indice = traspasos.findIndex(t => t.id === editandoId);
        if (indice < 0) return;
        const anterior = traspasos[indice];
        aplicar(() => { traspasos[indice] = datos; }, { retraso: CIERRE });
        ayudas.mostrarToast('Traspaso actualizado', {
            accion: 'Deshacer', duracion: 5000,
            deshacer: () => aplicar(() => { const i = traspasos.findIndex(t => t.id === editandoId); if (i >= 0) traspasos[i] = anterior; })
        });
        return;
    }
    aplicar(() => { traspasos.push(datos); }, { retraso: CIERRE });
    ayudas.mostrarToast(textoAviso(datos), {
        accion: 'Deshacer', duracion: 5000,
        deshacer: () => aplicar(() => { traspasos = traspasos.filter(t => t.id !== datos.id); })
    });
}

function eliminar() {
    if (!panel || !panel.editandoId) return;
    const indice = traspasos.findIndex(t => t.id === panel.editandoId);
    if (indice < 0) return;
    const quitado = traspasos[indice];
    cerrar();
    aplicar(() => { traspasos.splice(indice, 1); }, { retraso: CIERRE });
    ayudas.mostrarToast('Traspaso eliminado', {
        accion: 'Deshacer', duracion: 5000,
        deshacer: () => aplicar(() => { if (!traspasos.some(t => t.id === quitado.id)) traspasos.splice(Math.min(indice, traspasos.length), 0, quitado); })
    });
}

export function iniciarTraspasos(funcionesAyuda) {
    ayudas = funcionesAyuda;
    const modal = $('modal-traspaso');
    modal.querySelector('.btn-cerrar').addEventListener('click', cerrar);
    modal.addEventListener('click', e => { if (e.target === modal) cerrar(); });
    // Importe con el teclado del móvil; al tocar fuera de los campos, el teclado se cierra
    campoImporte($('tr-campo-importe'), bruto => { if (panel) { panel.importe = bruto; pintar(); } });
    modal.addEventListener('click', e => { if (!e.target.closest('input, textarea, select, .tr-importe')) cerrarTecladoMovil(modal); });
    $('tr-importe').addEventListener('click', e => { if (conTecladoDeLaApp()) e.preventDefault(); });
    $('tr-teclado').addEventListener('click', e => {
        const tecla = e.target.closest('[data-tecla]');
        if (tecla && panel) pulsarTecla(tecla.getAttribute('data-tecla'));
    });
    $('tr-teclado').addEventListener('contextmenu', e => e.preventDefault());
    modal.addEventListener('keydown', e => {
        if (!panel || e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
        if (/^\d$/.test(e.key)) pulsarTecla(e.key);
        else if (e.key === ',' || e.key === '.') pulsarTecla(',');
        else if (e.key === 'Backspace') pulsarTecla('borrar');
        else return;
        e.preventDefault();
    });
    $('tr-atajos').addEventListener('click', e => {
        const b = e.target.closest('[data-atajo]');
        if (!b || !panel) return;
        panel.importe = b.getAttribute('data-atajo');
        pintar();
    });
    ['desde', 'a'].forEach(lado => $(`tr-${lado}`).addEventListener('change', e => {
        if (!panel) return;
        const otro = lado === 'desde' ? 'a' : 'desde';
        // Si se elige la misma que en la otra caja, se intercambian
        if (e.target.value === panel[otro]) panel[otro] = panel[lado];
        panel[lado] = e.target.value;
        pintar();
    }));
    $('tr-intercambiar').addEventListener('click', () => {
        if (!panel) return;
        [panel.desde, panel.a] = [panel.a, panel.desde];
        pintar();
    });
    $('tr-fechas').addEventListener('click', e => {
        const b = e.target.closest('[data-tr-fecha]');
        if (!b || !panel) return;
        panel.fecha = fechaRelativa(Number(b.getAttribute('data-tr-fecha')));
        pintar();
    });
    const nativa = $('tr-fecha-nativa');
    $('tr-otra').addEventListener('click', () => {
        if (!panel) return;
        nativa.value = panel.fecha;
        abrirCalendario(nativa);
    });
    nativa.addEventListener('change', () => {
        if (!panel || !esFecha(nativa.value)) return;
        panel.fecha = nativa.value;
        pintar();
    });
    $('tr-nota').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
    $('btn-traspasar').addEventListener('click', confirmar);
    $('btn-eliminar-traspaso').addEventListener('click', eliminar);
}
