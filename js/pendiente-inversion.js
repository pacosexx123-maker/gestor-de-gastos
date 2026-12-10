// Dinero pendiente de asignar en Inversiones.
//
// Un movimiento de tipo "inversion" (formulario de movimiento) es una salida del mes: resta de su cuenta
// como un gasto y va al grupo Inversión. Ese dinero queda pendiente hasta que se dice en qué se ha invertido:
// al asignarlo se crea una compra en Inversiones (con la fecha del movimiento) que apunta a él:
//   operación de Inversiones: { …, desdePendiente: [{ id: id del movimiento, importe }] }
// Lo asignado de un movimiento es la suma de esos importes, así que si se borra la compra el dinero vuelve
// a quedar pendiente. Los movimientos de inversión llevan un id (gastos.js se lo pone al guardarlos).

import { obtenerInversiones, reemplazarInversiones, abrirFormularioInversion } from './inversiones.js?v=86';
import { calcularResumenPorActivo, escaparHTML, formatoNumero, leerImporte, avisarPista } from './utils.js?v=86';
import { carteraDeActivo } from './carteras.js?v=86';
import { leerDato } from './datos.js?v=86';
import { campoImporte, ponerImporte, numeroImporte } from './campo-importe.js?v=86';
import { eurosCortos } from './grupos.js?v=86';
import { capturarCifras, animarCifras } from './animar-cifras.js?v=86';

const $ = id => document.getElementById(id);
const redondear = n => Math.round(n * 100) / 100;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const TITULOS = { Fondo: 'Participaciones', Acción: 'Acciones', ETF: 'Participaciones', Otro: 'Unidades' };
const ICONO_MAS = '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
const ICONO_CHECK = '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>';
const ICONO_SUBE = '<svg viewBox="0 0 24 24"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>';

let ayudas = {}; // obtenerMovimientos, abrirModal, cerrarModal, mostrarToast
let pospuesto = 0; // "Más tarde": lo pendiente en ese momento. Plegado hasta que se abra otra vez la app o haya más dinero sin asignar
let elegido = null; // clave del activo elegido en el panel

// --- CÁLCULOS ---

export function asignadoDe(id) {
    let total = 0;
    obtenerInversiones().forEach(op => (op.desdePendiente || []).forEach(e => { if (e.id === id) total += parseFloat(e.importe) || 0; }));
    return redondear(total);
}

// Movimientos de inversión con algo sin asignar, del más antiguo al más reciente
export function obtenerPendientes() {
    if (!ayudas.obtenerMovimientos) return [];
    return ayudas.obtenerMovimientos()
        .filter(m => m.tipo === 'inversion' && m.id)
        .map(m => ({ movimiento: m, pendiente: redondear((parseFloat(m.cantidad) || 0) - asignadoDe(m.id)) }))
        .filter(p => p.pendiente > 0.005)
        .sort((a, b) => (a.movimiento.fecha || '').localeCompare(b.movimiento.fecha || ''));
}

export function totalPendiente() {
    return redondear(obtenerPendientes().reduce((s, p) => s + p.pendiente, 0));
}

// Reparte un importe entre lo pendiente, empezando por lo más antiguo: [{ id, importe, fecha }]
function repartir(importe) {
    let resto = redondear(importe);
    const trozos = [];
    for (const p of obtenerPendientes()) {
        if (resto <= 0.005) break;
        const parte = redondear(Math.min(resto, p.pendiente));
        trozos.push({ id: p.movimiento.id, importe: parte, fecha: p.movimiento.fecha });
        resto = redondear(resto - parte);
    }
    return trozos;
}

// Compras de Inversiones hechas con el dinero de un movimiento
export function operacionesDe(id) {
    return obtenerInversiones().filter(op => (op.desdePendiente || []).some(e => e.id === id));
}

// Quita esas compras (al borrar o cambiar el movimiento). Devuelve una función para deshacerlo.
export function quitarOperacionesDe(id) {
    const antes = obtenerInversiones().slice();
    reemplazarInversiones(antes.filter(op => !(op.desdePendiente || []).some(e => e.id === id)));
    refrescarPendiente();
    return () => { reemplazarInversiones(antes); refrescarPendiente(); };
}

export function nombresOperaciones(lista) {
    return [...new Set(lista.map(op => op.nombre || 'una inversión'))].join(', ');
}

// --- TEXTOS ---

function fechaLarga(fecha) {
    const [a, m, d] = fecha.split('-').map(Number);
    const dia = new Date(a, m - 1, d);
    return `${DIAS[dia.getDay()]} ${d} de ${MESES[m - 1]}${a !== new Date().getFullYear() ? ` de ${a}` : ''}`;
}

const eurosVisibles = n => eurosCortos(n, true); // formularios: siempre visibles

function nombreCuenta(id) {
    const cuenta = (leerDato('cuentas') || []).find(c => c.id === id);
    return cuenta ? cuenta.nombre : '';
}

// --- AVISO EN LA PESTAÑA Y PUNTO EN LA BARRA ---

export function refrescarPendiente() {
    const caja = $('inv-pendiente');
    if (!caja) return;
    const lista = obtenerPendientes();
    const total = redondear(lista.reduce((s, p) => s + p.pendiente, 0));
    const nav = document.querySelector('.nav-item[data-seccion="inversiones"]');
    if (nav) {
        nav.classList.toggle('con-aviso', lista.length > 0);
        nav.setAttribute('aria-label', lista.length ? 'Inversiones (dinero sin asignar)' : 'Inversiones');
    }
    caja.classList.toggle('oculto', !lista.length);
    if (!lista.length) { caja.innerHTML = ''; return; }
    if (!$('seccion-inversiones').classList.contains('oculto')) avisarPista('pendiente', 700);
    const ultimo = lista[lista.length - 1].movimiento;
    const cuenta = lista.length === 1 ? nombreCuenta(ultimo.cuentaId) : '';
    const detalle = lista.length === 1
        ? `Los apartaste el ${fechaLarga(ultimo.fecha)}${cuenta ? ` desde ${escaparHTML(cuenta)}` : ''}. ¿Dónde los has invertido?`
        : `Suma de ${lista.length} aportaciones, la última el ${fechaLarga(ultimo.fecha)}. ¿Dónde los has invertido?`;
    if (pospuesto && total > pospuesto + 0.005) pospuesto = 0;
    const plegado = pospuesto > 0;
    caja.classList.toggle('plegado', plegado);
    caja.innerHTML = plegado
        ? `<span class="inv-pendiente-icono" aria-hidden="true">${ICONO_SUBE}</span>
           <p class="inv-pendiente-titulo"><b data-cifra="inv:pendiente" data-valor="${total}">${eurosCortos(total)}</b> sin asignar</p>
           <button type="button" class="inv-pendiente-btn" data-asignar>Asignar</button>`
        : `<div class="inv-pendiente-cabecera">
               <span class="inv-pendiente-icono" aria-hidden="true">${ICONO_SUBE}</span>
               <p class="inv-pendiente-titulo">Tienes <b data-cifra="inv:pendiente" data-valor="${total}">${eurosCortos(total)}</b> sin asignar</p>
           </div>
           <p class="inv-pendiente-texto">${detalle}</p>
           <div class="inv-pendiente-botones">
               <button type="button" class="inv-pendiente-btn" data-asignar>Asignar</button>
               <button type="button" class="inv-pendiente-btn inv-pendiente-btn-suave" data-mas-tarde>Más tarde</button>
           </div>`;
}

// --- PANEL "¿DÓNDE HAS INVERTIDO?" ---

function activos() {
    return calcularResumenPorActivo(obtenerInversiones());
}

export function abrirAsignar() {
    const total = totalPendiente();
    if (!(total > 0)) return;
    const lista = activos();
    elegido = lista.length === 1 ? lista[0].clave : null;
    $('asignar-subtitulo').textContent = `${eurosVisibles(total)} sin asignar`;
    ponerImporte($('asignar-importe'), String(redondear(total)).replace('.', ','));
    $('asignar-titulos').value = '';
    pintarPanel();
    ayudas.abrirModal($('modal-asignar'));
}

function pintarPanel() {
    const lista = activos();
    $('asignar-lista').innerHTML = lista.map(a => {
        const activo = a.clave === elegido;
        const cartera = carteraDeActivo(a.clave);
        const detalle = [a.tipo, cartera ? `en ${cartera.nombre}` : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="mf-panel-fila${activo ? ' activa' : ''}" role="radio" aria-checked="${activo}" data-activo="${escaparHTML(a.clave)}">
            <span class="mf-panel-texto"><b>${escaparHTML(a.nombre)}</b><small>${escaparHTML(detalle)}</small></span>
            <span class="mf-panel-check" aria-hidden="true">${ICONO_CHECK}</span></button>`;
    }).join('') + `<button type="button" class="mf-panel-fila asignar-nueva" data-nueva-inversion>
            <span class="asignar-nueva-icono" aria-hidden="true">${ICONO_MAS}</span>
            <span class="mf-panel-texto"><b>Nueva inversión</b><small>Créala con el formulario de siempre</small></span></button>`;
    pintarImporte();
}

function leerCampos() {
    const total = totalPendiente();
    const importe = redondear(numeroImporte($('asignar-importe').value));
    const titulosTexto = $('asignar-titulos').value.trim();
    const titulos = titulosTexto ? leerImporte(titulosTexto) : 0;
    let error = '';
    if (!(importe > 0)) error = 'Escribe cuánto has invertido.';
    else if (importe > total + 0.005) error = `Como mucho ${eurosVisibles(total)}, lo que tienes sin asignar.`;
    else if (titulosTexto && !(titulos > 0)) error = 'Las participaciones tienen que ser un número mayor que 0.';
    return { total, importe, titulos, error };
}

function pintarImporte() {
    const { total, importe, error } = leerCampos();
    const activo = activos().find(a => a.clave === elegido);
    const nombreTitulos = TITULOS[activo ? activo.tipo : 'Fondo'] || 'Participaciones';
    $('asignar-etiqueta-titulos').textContent = `${nombreTitulos} (opcional)`;
    const campoVacio = !$('asignar-importe').value.trim();
    $('asignar-error').textContent = campoVacio ? '' : error;
    $('asignar-error').classList.toggle('oculto', campoVacio || !error);
    const resto = redondear(total - importe);
    const hayResto = !error && resto > 0.005;
    $('asignar-resto').classList.toggle('oculto', !hayResto);
    if (hayResto) $('asignar-resto').textContent = `Los ${eurosVisibles(resto)} restantes seguirán pendientes para asignarlos después.`;
    const boton = $('btn-asignar');
    boton.disabled = !activo || !!error;
    boton.textContent = !activo ? 'Elige una inversión' : error ? 'Revisa el importe' : `Asignar ${eurosVisibles(importe)} a ${activo.nombre}`;
}

function asignar() {
    const { importe, titulos, error } = leerCampos();
    const activo = activos().find(a => a.clave === elegido);
    if (!activo || error) return;
    const trozos = repartir(importe);
    // Una compra por cada movimiento (cada una con su fecha). Con participaciones, se reparten en proporción.
    const precio = titulos > 0 ? importe / titulos : 0;
    const nuevas = trozos.map(t => {
        const op = { nombre: activo.nombre, isin: activo.isin || '', tipo: activo.tipo || 'Fondo', fecha: t.fecha, desdePendiente: [{ id: t.id, importe: t.importe }] };
        if (titulos > 0) Object.assign(op, { cantidad: titulos * (t.importe / importe), precio, comision: 0 });
        else Object.assign(op, { cantidad: 0, precio: 0, comision: 0, importe: t.importe });
        return op;
    });
    const antes = obtenerInversiones().slice();
    const cifras = capturarCifras();
    reemplazarInversiones([...antes, ...nuevas]);
    ayudas.cerrarModal($('modal-asignar'));
    refrescarPendiente();
    animarCifras(cifras, { retraso: 220 }); // al acabar de cerrarse el panel
    ayudas.mostrarToast(`${eurosVisibles(importe)} añadidos a ${activo.nombre}`, {
        accion: 'Deshacer',
        duracion: 5000,
        deshacer: () => { const previo = capturarCifras(); reemplazarInversiones(antes); refrescarPendiente(); animarCifras(previo); }
    });
}

// "Nueva inversión": el formulario de siempre, con el importe y la fecha ya puestos.
// Al guardarlo, la compra se queda con el dinero pendiente (lo más antiguo primero).
function nuevaInversion() {
    const { importe, error } = leerCampos();
    const cantidad = error ? totalPendiente() : importe;
    const primera = obtenerPendientes()[0];
    ayudas.cerrarModal($('modal-asignar'));
    setTimeout(() => abrirFormularioInversion({
        pendiente: {
            importe: cantidad,
            fecha: primera ? primera.movimiento.fecha : undefined,
            maximo: totalPendiente(),
            repartir: total => repartir(Math.min(total, totalPendiente())).map(({ id, importe: parte }) => ({ id, importe: parte })),
            alGuardar: () => refrescarPendiente()
        }
    }), 220);
}

// --- ARRANQUE ---

export function iniciarPendienteInversion(funcionesAyuda) {
    ayudas = funcionesAyuda;
    $('inv-pendiente').addEventListener('click', e => {
        if (e.target.closest('[data-asignar]')) abrirAsignar();
        if (e.target.closest('[data-mas-tarde]')) { pospuesto = totalPendiente(); refrescarPendiente(); }
    });
    $('asignar-lista').addEventListener('click', e => {
        if (e.target.closest('[data-nueva-inversion]')) return nuevaInversion();
        const fila = e.target.closest('[data-activo]');
        if (!fila) return;
        elegido = fila.getAttribute('data-activo');
        pintarPanel();
    });
    campoImporte($('asignar-importe'), pintarImporte, { cerrarConIntro: false });
    $('asignar-titulos').addEventListener('input', pintarImporte);
    $('formulario-asignar').addEventListener('submit', e => { e.preventDefault(); asignar(); });
    const modal = $('modal-asignar');
    modal.querySelector('.btn-cerrar').addEventListener('click', () => ayudas.cerrarModal(modal));
    modal.addEventListener('click', e => { if (e.target === modal) ayudas.cerrarModal(modal); });
    refrescarPendiente();
}
