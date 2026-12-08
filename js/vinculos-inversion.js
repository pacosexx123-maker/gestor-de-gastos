// Vínculo entre una operación de Inversiones (compra o aportación) y un movimiento de tipo Inversión de Gastos.
//
// El movimiento vinculado es el que cuenta como salida del periodo (grupo Inversión) y resta del saldo de su
// cuenta, si tiene. El vínculo usa lo mismo que el dinero pendiente de asignar (pendiente-inversion.js):
//   operación: { …, movimientoId: id del movimiento, desdePendiente: [{ id: id del movimiento, importe }] }
// Así lo asignado de ese movimiento ya cuenta y no queda nada pendiente. movimientoId distingue el vínculo
// uno a uno (de la importación o del interruptor "Cuenta como salida de mi ciclo") de las compras hechas con
// parte de un movimiento desde "Asignar". Los movimientos que se crean desde una operación llevan
// origen: 'operacion'. Las ventas no se vinculan nunca. Las copias anteriores no traen estos campos: no cambia nada.

import { leerDato, nuevoId, usosCuenta } from './datos.js?v=79';
import { calcularTotalInversion, esVenta, tieneDetalleTitulos } from './utils.js?v=79';

const redondear = n => Math.round(n * 100) / 100;
const TOLERANCIA_IMPORTE = 1; // €
const TOLERANCIA_DIAS = 5;

// obtenerMovimientos, anadirMovimientos(lista), quitarMovimientos(ids), guardarMovimientos(), obtenerInversiones
let ayudas = {};

export function iniciarVinculos(funcionesAyuda) {
    ayudas = funcionesAyuda;
}

export const esCompra = op => !!op && !esVenta(op);
export const totalOperacion = op => redondear(calcularTotalInversion(op));

// "Salió de la cuenta": solo las cuentas que aparecen en Inversiones. La principal es la primera de ellas.
const todasLasCuentas = () => (leerDato('cuentas') || []).filter(c => c && c.id);
export function cuentas() {
    return todasLasCuentas().filter(c => usosCuenta(c).inversiones);
}
export function cuentaPorId(id) {
    return todasLasCuentas().find(c => c.id === id) || null;
}
export function cuentaPrincipal() {
    const lista = cuentas();
    return lista.length ? lista[0].id : '';
}

const movimientos = () => (ayudas.obtenerMovimientos ? ayudas.obtenerMovimientos() : []);
const inversiones = () => (ayudas.obtenerInversiones ? ayudas.obtenerInversiones() : []);

export function movimientoVinculado(op) {
    if (!op || !op.movimientoId) return null;
    return movimientos().find(m => m.id === op.movimientoId && m.tipo === 'inversion') || null;
}

// Operaciones vinculadas uno a uno a un movimiento
export function operacionesVinculadas(idMovimiento) {
    return inversiones().filter(op => op.movimientoId && op.movimientoId === idMovimiento);
}

function asignadoDe(id, sinContar = null) {
    let total = 0;
    inversiones().forEach(op => {
        if (op === sinContar) return;
        (op.desdePendiente || []).forEach(e => { if (e.id === id) total += parseFloat(e.importe) || 0; });
    });
    return redondear(total);
}

function diasEntre(a, b) {
    const f = t => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d); };
    return Math.round(Math.abs(f(a) - f(b)) / 86400000);
}

// Un movimiento de tipo Inversión con dinero pendiente, del mismo importe (±1 €) y a 5 días o menos.
// usados: ids ya elegidos para otras operaciones de la misma importación (con lo que se les ha asignado)
export function buscarCoincidencia(op, usados = new Map()) {
    if (!esCompra(op) || !op.fecha) return null;
    const total = totalOperacion(op);
    let mejor = null;
    movimientos().forEach(m => {
        if (m.tipo !== 'inversion' || !m.id || !m.fecha) return;
        const pendiente = redondear((parseFloat(m.cantidad) || 0) - asignadoDe(m.id) - (usados.get(m.id) || 0));
        if (!(pendiente > 0.005) || Math.abs(pendiente - total) > TOLERANCIA_IMPORTE) return;
        const dias = diasEntre(m.fecha, op.fecha);
        if (dias > TOLERANCIA_DIAS) return;
        if (!mejor || dias < mejor.dias || (dias === mejor.dias && Math.abs(pendiente - total) < Math.abs(mejor.pendiente - total))) {
            mejor = { movimiento: m, pendiente, dias };
        }
    });
    return mejor;
}

// El movimiento que representa la salida de una operación
function nuevoMovimiento(op, cuentaId) {
    const m = {
        tipo: 'inversion', id: nuevoId(), concepto: op.nombre || 'Inversión', categoria: 'Inversión',
        cantidad: totalOperacion(op), fecha: op.fecha, origen: 'operacion'
    };
    if (cuentaId && cuentaPorId(cuentaId)) m.cuentaId = cuentaId;
    return m;
}

// Diferencia entre la operación y lo pendiente del movimiento con el que coincide, si es pequeña (menos de 1 €:
// comisiones, redondeos). Al vincularlas, el movimiento pasa a tener el importe real. 0 si no hay que ajustar.
export function ajusteCoincidencia(op, coincidencia) {
    if (!coincidencia) return 0;
    const diferencia = redondear(totalOperacion(op) - coincidencia.pendiente);
    return Math.abs(diferencia) > 0.005 && Math.abs(diferencia) < TOLERANCIA_IMPORTE ? diferencia : 0;
}

// Vincula una operación (no la guarda: lo hace quien llama). Con coincidencia, a ese movimiento; si no, crea
// uno nuevo. Devuelve los movimientos nuevos que hay que añadir a Gastos.
export function prepararVinculo(op, { cuentaId = '', coincidencia = null } = {}) {
    if (!esCompra(op)) return [];
    const otros = (op.desdePendiente || []).filter(e => e.id !== op.movimientoId);
    if (coincidencia) {
        const m = coincidencia.movimiento;
        const ajuste = ajusteCoincidencia(op, coincidencia);
        // Diferencia pequeña: el movimiento sube o baja hasta el importe real (y con él el saldo de su cuenta);
        // de 1 € o más, se asigna lo que se pueda y el resto sigue sin asignar
        if (ajuste) m.cantidad = redondear((parseFloat(m.cantidad) || 0) + ajuste);
        const importe = ajuste ? totalOperacion(op) : redondear(Math.min(totalOperacion(op), coincidencia.pendiente));
        op.movimientoId = m.id;
        op.desdePendiente = [...otros, { id: m.id, importe }];
        return [];
    }
    const m = nuevoMovimiento(op, cuentaId);
    op.movimientoId = m.id;
    op.desdePendiente = [...otros, { id: m.id, importe: m.cantidad }];
    return [m];
}

// Vincula una lista de operaciones y añade a Gastos los movimientos nuevos (cada uno con la fecha de su operación)
export function vincularOperaciones(lista) {
    const nuevos = [];
    lista.forEach(({ op, cuentaId, coincidencia }) => nuevos.push(...prepararVinculo(op, { cuentaId, coincidencia })));
    if (nuevos.length) ayudas.anadirMovimientos(nuevos);
    else if (lista.length) ayudas.guardarMovimientos();
    return nuevos;
}

// Quita el vínculo de una operación. borrarMovimiento: también el movimiento (solo si nadie más lo usa).
// Devuelve el movimiento borrado (para deshacer) o null.
export function quitarVinculo(op, { borrarMovimiento = false } = {}) {
    const id = op.movimientoId;
    if (!id) return null;
    delete op.movimientoId;
    op.desdePendiente = (op.desdePendiente || []).filter(e => e.id !== id);
    if (!op.desdePendiente.length) delete op.desdePendiente;
    const m = movimientos().find(x => x.id === id);
    if (borrarMovimiento && m && asignadoDe(id, op) <= 0.005) {
        ayudas.quitarMovimientos([id]);
        return m;
    }
    ayudas.guardarMovimientos();
    return null;
}

// Tras editar una operación vinculada: el movimiento creado desde ella sigue su importe, fecha y nombre;
// uno que ya existía (vinculado con "Es la misma") se queda como está y solo cambia lo asignado.
export function sincronizarDesdeOperacion(op) {
    const m = movimientoVinculado(op);
    if (!m) return;
    if (m.origen === 'operacion') {
        m.cantidad = totalOperacion(op);
        m.fecha = op.fecha;
        m.concepto = op.nombre || m.concepto;
    }
    const otros = (op.desdePendiente || []).filter(e => e.id !== m.id);
    const libre = redondear((parseFloat(m.cantidad) || 0) - asignadoDe(m.id, op));
    op.desdePendiente = [...otros, { id: m.id, importe: redondear(Math.max(0, Math.min(totalOperacion(op), libre))) }];
    ayudas.guardarMovimientos();
}

// Tras editar en Gastos un movimiento vinculado (sigue siendo de tipo Inversión): lo asignado sigue su importe;
// una operación de solo importe creada con él también cambia de importe y de fecha.
export function sincronizarDesdeMovimiento(m) {
    const ops = operacionesVinculadas(m.id);
    if (!ops.length) return false;
    ops.forEach(op => {
        if (m.origen === 'operacion' && !tieneDetalleTitulos(op)) {
            op.importe = redondear(parseFloat(m.cantidad) || 0);
            op.fecha = m.fecha;
        }
        const otros = (op.desdePendiente || []).filter(e => e.id !== m.id);
        const libre = redondear((parseFloat(m.cantidad) || 0) - asignadoDe(m.id, op));
        op.desdePendiente = [...otros, { id: m.id, importe: redondear(Math.max(0, Math.min(totalOperacion(op), libre))) }];
    });
    return true;
}

// Al borrar un movimiento y conservar sus compras: dejan de apuntar a él. Devuelve cómo deshacerlo.
export function soltarOperacionesDe(id) {
    const copias = [];
    inversiones().forEach(op => {
        if (op.movimientoId !== id && !(op.desdePendiente || []).some(e => e.id === id)) return;
        copias.push({ op, movimientoId: op.movimientoId, desdePendiente: op.desdePendiente });
        if (op.movimientoId === id) delete op.movimientoId;
        op.desdePendiente = (op.desdePendiente || []).filter(e => e.id !== id);
        if (!op.desdePendiente.length) delete op.desdePendiente;
    });
    return () => copias.forEach(({ op, movimientoId, desdePendiente }) => {
        if (movimientoId) op.movimientoId = movimientoId;
        if (desdePendiente) op.desdePendiente = desdePendiente;
    });
}
