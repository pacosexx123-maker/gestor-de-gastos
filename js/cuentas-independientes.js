// Cuentas con "saldo independiente" (p. ej. una tarjeta restaurante de empresa): su dinero no se mezcla con el
// general. Cada una tiene su propio grupo (grupos.js) y todos sus movimientos van a él, sea cual sea la categoría.
// Sus gastos e ingresos no cuentan en los grupos generales, las combinadas, el ahorro ni los ingresos; sí cambian
// el saldo de la cuenta. Los traspasos siguen siendo neutros.
//
// Se guarda en la cuenta: uso: 'independiente' (sin el campo, o cualquier otro valor, es dinero general).
// Los movimientos no cambian: al cambiar el uso de la cuenta, todo se calcula de nuevo hacia atrás.

import { leerDato } from './datos.js?v=97';

// Resumen registra su lista en memoria (la que se edita); hasta entonces, la guardada
let fuente = () => leerDato('cuentas');
let saldo = () => 0;

export function registrarCuentas({ cuentas, saldoCuenta }) {
    if (cuentas) fuente = cuentas;
    if (saldoCuenta) saldo = saldoCuenta;
}

const lista = () => { const l = fuente(); return Array.isArray(l) ? l : []; };

export const esCuentaIndependiente = c => !!c && c.uso === 'independiente';

export function cuentasIndependientes() {
    return lista().filter(esCuentaIndependiente);
}

// La cuenta independiente de un movimiento (o null)
export function cuentaIndependienteDe(m) {
    if (!m || !m.cuentaId) return null;
    return lista().find(c => c.id === m.cuentaId && esCuentaIndependiente(c)) || null;
}

export const esIndependiente = m => !!cuentaIndependienteDe(m);

// Lo personal general: ni apartados ni cuentas independientes
export const esPersonal = m => !!m && !m.apartado && !esIndependiente(m);

export const saldoDeCuenta = id => saldo(id);

// Todas las cuentas (configuración inicial)
export const todasLasCuentas = () => lista();
