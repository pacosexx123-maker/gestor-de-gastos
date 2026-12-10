// Pantalla de Resumen: ahorro del periodo elegido (uno o varios meses), evolución del ahorro,
// cuentas, objetivos (con aportaciones), próximos movimientos fijos y en qué se va el dinero.
//
// Todo sale de los datos de la app:
// - ingresos y gastos: los movimientos de Gastos (lo personal; los apartados, como Hogar, y las cuentas con saldo
//   independiente van aparte)
// - cuentas: [{ id, nombre, saldoInicial, fechaSaldoInicial, incluidoAlFijar, saldo, fecha, paraGastos, paraInversiones,
//   uso: 'independiente' (opcional, ver cuentas-independientes.js), color, tipo, enPatrimonio (opcionales, ver patrimonio.js) }]
//   El saldo actual se calcula (ver SALDOS DE LAS CUENTAS): saldo inicial + ingresos − gastos − aportaciones
//   + retiradas de esa cuenta con fecha desde fechaSaldoInicial.
// - objetivos: [{ id, nombre, meta, ahorrado, fechaLimite, cuentaId }]
//   Cada objetivo es una "hucha" dentro de una cuenta (cuentaId): el saldo de la cuenta es lo disponible más lo
//   que hay en sus objetivos. Lo que hay en un objetivo es ahorrado menos los gastos pagados con él
//   (movimientos de Gastos con objetivoId, ver ahorradoObjetivo en datos.js).
// - aportaciones: [{ id, objetivoId, cuentaId, cuentaObjetivo, importe, fecha, tipo: 'aportacion' | 'retirada', recurrenteId? }]
//   Una aportación pasa dinero de una cuenta (cuentaId) al objetivo, que está en cuentaObjetivo (una retirada, al
//   revés). Desde la misma cuenta solo baja lo disponible (el saldo no cambia); desde otra es un traspaso. Nunca
//   cuenta como gasto ni como ingreso.
//   Los objetivos de antes (sin cuentaId) se ponen en la cuenta de sus aportaciones o, si hay duda, en la principal,
//   sin cambiar el total de lo que tienes (migrarObjetivos).
// - movimientos fijos: los recurrentes (recurrentes.js)

import { leerDato, guardarDato, nuevoId, usosCuenta, ahorradoObjetivo } from './datos.js?v=95';
import {
    obtenerMesActual, sumarMeses, diasDelMes, obtenerFechaHoy, formatoNumero, formatoEuros,
    escaparHTML, leerImporte, modoDiscreto, IMPORTE_OCULTO, etiquetaDia, avisarPista
} from './utils.js?v=95';
import { obtenerMovimientos, botonesPeriodosDelAnio, equivalentesDePeriodos, htmlEtiquetaPrevisto } from './gastos.js?v=95';
import {
    periodoDeFecha, periodoActual, periodoDesplazado, periodosSeguidos, rangoPeriodo, existePeriodo,
    textoRangoDe, esModoNomina, palabraPeriodo, alCambiarPeriodos
} from './periodos.js?v=95';
import {
    obtenerGrupos, gastoPorGrupo, limiteDePeriodo, obtenerCombinadas, gruposDeCuentas, grupoDeCuenta, sincronizarGruposDeCuentas,
    copiaGrupoDeCuenta, ICONO_CARTERA
} from './grupos.js?v=95';
import { registrarCuentas, esCuentaIndependiente, esPersonal } from './cuentas-independientes.js?v=95';
import { invalidarPeriodos } from './periodos.js?v=95';
import { campoImporte, ponerImporte, numeroImporte } from './campo-importe.js?v=95';
import { htmlCombinadaResumen } from './combinadas.js?v=95';
import { ajusteSaldoDivididos, pintarTeDeben } from './divididos.js?v=95';
import { crearRecurrente, obtenerRecurrentes, eliminarRecurrente, actualizarRecurrente } from './recurrentes.js?v=95';
import { conectarFilasDeslizables } from './filas-deslizables.js?v=95';
import { movidoPorTraspasos, traspasosDeCuenta, nombreCuenta, abrirTraspaso, anadirTraspaso } from './traspasos.js?v=95';
import {
    registrarPatrimonio, htmlPatrimonio, htmlTarjetasCuentas, htmlEvolucionPatrimonio, elegirMesEvolucion, datosCuenta,
    COLORES_CUENTA, TIPOS_CUENTA, tipoCuenta, colorCuenta, enPatrimonio, iconoTipo, nombreTipo
} from './patrimonio.js?v=95';
import { periodoMaximo, esPeriodoFuturo, movimientosQueCuentan } from './previsiones.js?v=95';

const ICONO = {
    eliminar: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    bandera: '<svg viewBox="0 0 24 24"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    retirar: '<svg viewBox="0 0 24 24"><polyline points="7 13 12 18 17 13"/><line x1="12" y1="18" x2="12" y2="6"/></svg>',
    repetir: '<svg viewBox="0 0 24 24"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>'
};

const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const $ = id => document.getElementById(id);
const modalCuenta = $('modal-cuenta');
const modalObjetivo = $('modal-objetivo');
const modalAportar = $('modal-aportar');
const modalAportaciones = $('modal-aportaciones');
const modalAlcance = $('modal-alcance');
const modalPatrimonio = $('modal-patrimonio');

let cuentas = leerDato('cuentas');
// Las cuentas independientes se consultan sobre esta lista (la que se edita), con su saldo
registrarCuentas({ cuentas: () => cuentas, saldoCuenta: id => saldoCuenta(id) });
let objetivos = leerDato('objetivos');
let aportaciones = leerDato('aportaciones');
let editandoCuenta = null;
let editandoObjetivo = null;
let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, irA, abrirFormularioGasto

// Periodo de la cabecera: claves 'AAAA-MM' elegidas (meses o ciclos de nómina, ver periodos.js), de menor a mayor
let seleccion = [periodoActual()];
const panel = { abierto: false, modo: 'uno', anio: Number(periodoActual().substring(0, 4)), borrador: [] };
// Periodo del gráfico de evolución: '1m', '3m', '6m', '12m', 'todo' o 'rango' (con fechas)
let periodoEvo = '6m';
let rangosSeleccion = []; // días de lo elegido, para saltar al periodo equivalente si cambia el modo
let rangoEvo = null; // { desde, hasta } 'AAAA-MM-DD'

// --- DATOS (copias de seguridad) ---

export function obtenerDatosResumen() {
    actualizarCopiaSaldos();
    return { cuentas, objetivos, aportaciones };
}

// Las copias anteriores no traen aportaciones: se quedan sin ninguna (los saldos y lo ahorrado vienen en la copia).
// Las cuentas sin saldo inicial (copias anteriores a los saldos automáticos) toman el saldo de la copia
// como saldo inicial con fecha de hoy. Se calcula con los movimientos de la propia copia, que se restauran después.
export function reemplazarDatosResumen(datos) {
    cuentas = Array.isArray(datos.cuentas) ? datos.cuentas.filter(c => c && typeof c === 'object') : [];
    objetivos = Array.isArray(datos.objetivos) ? datos.objetivos : [];
    aportaciones = Array.isArray(datos.aportaciones) ? datos.aportaciones.filter(a => a && typeof a === 'object') : [];
    const movimientosCopia = Array.isArray(datos.movimientos) ? datos.movimientos : [];
    migrarCuentas(movimientosCopia);
    avisarMigracion(migrarObjetivos());
    guardarDato('cuentas', cuentas);
    guardarDato('objetivos', objetivos);
    guardarDato('aportaciones', aportaciones);
}

function guardarTodo() {
    actualizarCopiaSaldos();
    guardarDato('cuentas', cuentas);
    guardarDato('objetivos', objetivos);
    guardarDato('aportaciones', aportaciones);
}

// --- AYUDAS DE FORMATO ---

const numero = valor => parseFloat(valor) || 0;
const redondear = valor => Math.round(valor * 100) / 100;
const anioActual = () => periodoActual().substring(0, 4);
const nombreMes = mes => MESES_LARGOS[Number(mes.substring(5, 7)) - 1];
const cortoMes = mes => MESES_CORTOS[Number(mes.substring(5, 7)) - 1];
const mayuscula = texto => texto.charAt(0).toUpperCase() + texto.slice(1);

// "octubre" o, si es de otro año, "octubre de 2025"
function mesEnTexto(mes) {
    return mes.substring(0, 4) === anioActual() ? nombreMes(mes) : `${nombreMes(mes)} de ${mes.substring(0, 4)}`;
}

// "febrero, junio y diciembre"
function enumerar(lista) {
    return lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;
}

// Importe sin céntimos si es redondo: "2.880 €", "12,50 €". En modo discreto, "•••• €".
function euros(valor) {
    if (modoDiscreto()) return `${IMPORTE_OCULTO} €`;
    const r = redondear(valor);
    return `${formatoNumero(r, Number.isInteger(r) ? 0 : 2).replace('-', '−')} €`;
}

function porcentaje(valor) {
    return `${formatoNumero(valor, 0)} %`;
}

// "12 dic 2026"
function fechaCorta(fecha) {
    const [anio, mes, dia] = fecha.split('-');
    return `${Number(dia)} ${MESES_CORTOS[Number(mes) - 1].toLowerCase()} ${anio}`;
}

function sumarDias(fecha, dias) {
    const [a, m, d] = fecha.split('-').map(Number);
    const nueva = new Date(a, m - 1, d + dias);
    return `${nueva.getFullYear()}-${String(nueva.getMonth() + 1).padStart(2, '0')}-${String(nueva.getDate()).padStart(2, '0')}`;
}

function diasEntre(desde, hasta) {
    const [a1, m1, d1] = desde.split('-').map(Number);
    const [a2, m2, d2] = hasta.split('-').map(Number);
    return Math.round((new Date(a2, m2 - 1, d2) - new Date(a1, m1 - 1, d1)) / 86400000);
}

// 1 = lunes ... 7 = domingo
function diaSemana(fecha) {
    const [a, m, d] = fecha.split('-').map(Number);
    return new Date(a, m - 1, d).getDay() || 7;
}

const seguidos = meses => periodosSeguidos(meses);
const nomina = () => esModoNomina();

// Estado vacío con un botón para crear el primero
function estadoVacio(texto, boton, accion) {
    return `<div class="r-vacio"><p>${texto}</p><button type="button" class="r-btn r-btn-oscuro" data-vacio="${accion}">${boton}</button></div>`;
}

// --- INGRESOS Y GASTOS ---
// El ahorro es lo personal: ingresos − todas las salidas (gastos e inversiones). Los apartados van aparte.
// Las aportaciones a objetivos no están en los movimientos: son traspasos y nunca cuentan como salida.

function totales(lista) {
    let ingresos = 0, gastos = 0, inversiones = 0;
    lista.forEach(m => {
        if (!esPersonal(m)) return; // ni apartados ni cuentas independientes
        if (m.tipo === 'ingreso') ingresos += numero(m.cantidad);
        else if (m.tipo === 'inversion') inversiones += numero(m.cantidad);
        else gastos += numero(m.cantidad);
    });
    return { ingresos, gastos, inversiones, ahorro: ingresos - gastos - inversiones };
}

// Lo que cuenta en unos periodos (previsiones.js): lo apuntado hasta hoy y, en los futuros, lo previsto
function movimientosDeMeses(meses) {
    const elegidos = new Set(meses);
    return movimientosQueCuentan(obtenerMovimientos()).filter(m => elegidos.has(periodoDeFecha(m.fecha)));
}

// Lo que ya ha pasado entre dos fechas (lo apuntado con fecha futura no cuenta hasta su día)
function movimientosEntre(desde, hasta) {
    const hoy = obtenerFechaHoy();
    return obtenerMovimientos().filter(m => m.fecha && m.fecha >= desde && m.fecha <= hasta && m.fecha <= hoy);
}

// --- APORTACIONES ---

const signoAportacion = a => (a.tipo === 'retirada' ? -1 : 1) * numero(a.importe);
const objetivoPorId = id => objetivos.find(o => o.id === id);
const cuentaPorId = id => cuentas.find(c => c.id === id);
// Lo que hay en un objetivo (lo aportado menos lo gastado con él)
const ahorradoDe = o => ahorradoObjetivo(o, obtenerMovimientos());
const enObjetivosDe = id => redondear(objetivos.filter(o => o && o.cuentaId === id).reduce((s, o) => s + Math.max(0, ahorradoDe(o)), 0));

// Aviso (no bloquea) si en los objetivos de una cuenta habría más dinero que en la cuenta.
// cambios: [[cuentaId, { saldo: lo que cambia el saldo, objetivos: lo que cambia lo apartado }]]
function textoExceso(cambios) {
    for (const [id, d] of cambios) {
        const c = cuentaPorId(id);
        if (!c) continue;
        const saldo = redondear(saldoActual(c) + (d.saldo || 0));
        const apartado = redondear(enObjetivosDe(id) + (d.objetivos || 0));
        if (apartado > 0.005 && apartado > saldo + 0.005) return `En los objetivos de ${c.nombre} habría ${euros(apartado)} y en la cuenta solo ${euros(saldo)}.`;
    }
    return '';
}

// Pasa lo de la aportación al objetivo (signo 1) o lo quita (signo -1). En la cuenta no hace falta:
// su saldo se calcula con las aportaciones (saldoActual)
function aplicarAportacion(a, signo) {
    const cantidad = signoAportacion(a) * signo;
    const objetivo = objetivoPorId(a.objetivoId);
    if (objetivo) objetivo.ahorrado = redondear(numero(objetivo.ahorrado) + cantidad);
}

// --- SALDOS DE LAS CUENTAS ---
// Cada cuenta guarda su saldo inicial (el que se escribió a mano o, la primera vez, el que tenía) y el día en
// que se fijó. Desde ese día (incluido), los movimientos de Gastos con su cuentaId suman (ingresos) o restan
// (gastos), y las aportaciones a objetivos desde ella restan (las retiradas suman). Lo anterior a ese día y lo
// que no tiene cuenta no cambia el saldo. Al editar o borrar cualquiera de ellos, el saldo se recalcula solo.
// incluidoAlFijar: lo que ya movían, al fijar el saldo, los de ese día en adelante; se descuenta para que,
// justo al fijarlo, el saldo actual sea exactamente el escrito (y nada cuente dos veces).
// saldo y fecha: copia del saldo actual y de la fecha del saldo inicial (para versiones anteriores de la app).

const tieneSaldoInicial = c => typeof c.saldoInicial === 'number' && isFinite(c.saldoInicial) && /^\d{4}-\d{2}-\d{2}$/.test(c.fechaSaldoInicial || '');

function movidoEnCuenta(id, desde, movimientos, listaAportaciones) {
    let total = 0;
    movimientos.forEach(m => {
        if (m && id && m.cuentaId === id && (m.fecha || '') >= desde) total += (m.tipo === 'ingreso' ? 1 : -1) * numero(m.cantidad);
    });
    // Aportaciones: salen de su cuenta y entran en la del objetivo (en la misma, no cambia nada)
    listaAportaciones.forEach(a => {
        if (!a || !id || (a.fecha || '') < desde) return;
        if (a.cuentaId === id) total -= signoAportacion(a);
        if (a.cuentaObjetivo === id) total += signoAportacion(a);
    });
    // Gastos divididos: la cuenta baja el total pagado y sube con cada pago que te hacen (no son ingresos)
    total += ajusteSaldoDivididos(id, desde, movimientos);
    // Traspasos: restan en la cuenta de origen y suman en la de destino (no son gasto ni ingreso)
    total += movidoPorTraspasos(id, desde);
    return total;
}

// Lo movido en una cuenta desde una fecha hasta hoy: lo apuntado con fecha futura no cuenta hasta su día
function movidoHastaHoy(id, desde, movimientos, listaAportaciones) {
    const manana = sumarDias(obtenerFechaHoy(), 1);
    return movidoEnCuenta(id, desde, movimientos, listaAportaciones) - movidoEnCuenta(id, desde > manana ? desde : manana, movimientos, listaAportaciones);
}

function saldoActual(cuenta, movimientos = obtenerMovimientos()) {
    if (!tieneSaldoInicial(cuenta)) return numero(cuenta.saldo);
    return redondear(cuenta.saldoInicial - numero(cuenta.incluidoAlFijar) + movidoHastaHoy(cuenta.id, cuenta.fechaSaldoInicial, movimientos, aportaciones));
}

// Saldo actual de una cuenta por su id (para el formulario de movimiento)
export function saldoCuenta(id) {
    const cuenta = cuentaPorId(id);
    return cuenta ? saldoActual(cuenta) : 0;
}

// El saldo escrito pasa a ser el saldo inicial, con la fecha de hoy
function fijarSaldo(cuenta, valor, movimientos = obtenerMovimientos()) {
    const hoy = obtenerFechaHoy();
    cuenta.saldoInicial = redondear(valor);
    cuenta.fechaSaldoInicial = hoy;
    cuenta.incluidoAlFijar = redondear(movidoHastaHoy(cuenta.id, hoy, movimientos, aportaciones));
    cuenta.saldo = cuenta.saldoInicial;
    cuenta.fecha = hoy;
}

// Cuentas de antes de los saldos automáticos: su saldo de ahora es el saldo inicial, con fecha de hoy
function migrarCuentas(movimientos = obtenerMovimientos()) {
    let cambiadas = false;
    cuentas.forEach(c => {
        if (tieneSaldoInicial(c)) return;
        fijarSaldo(c, numero(c.saldo), movimientos);
        cambiadas = true;
    });
    return cambiadas;
}

function actualizarCopiaSaldos() {
    const movimientos = obtenerMovimientos();
    cuentas.forEach(c => { if (tieneSaldoInicial(c)) c.saldo = saldoActual(c, movimientos); });
}

if (migrarCuentas()) guardarDato('cuentas', cuentas);

// La cuenta principal: la primera corriente; si no, la primera que no sea independiente ni de inversión
function cuentaPrincipal() {
    return cuentas.find(c => tipoCuenta(c) === 'corriente')
        || cuentas.find(c => !['independiente', 'inversion'].includes(tipoCuenta(c))) || cuentas[0] || null;
}

// Objetivos de antes de las huchas (sin cuentaId): van a la cuenta desde la que se aportó (si es una sola) o, si hay
// duda, a la principal. Sus aportaciones apuntan a esa cuenta. El total de lo que tienes no cambia: cada cuenta
// sube lo que hay en sus objetivos menos lo que esas aportaciones ya le suman con la regla nueva.
// Devuelve false si no había nada que cambiar; si no, { cuenta, nombres } con los que se pusieron en la principal
// por duda (nombres vacío si no hubo ninguno).
function migrarObjetivos() {
    const pendientes = objetivos.filter(o => o && typeof o === 'object' && typeof o.cuentaId !== 'string');
    if (!pendientes.length) return false;
    const principal = cuentaPrincipal();
    const dudosos = [];
    pendientes.forEach(o => {
        const desde = [...new Set(aportaciones.filter(a => a && a.objetivoId === o.id && a.tipo !== 'retirada' && cuentaPorId(a.cuentaId)).map(a => a.cuentaId))];
        if (desde.length === 1) o.cuentaId = desde[0];
        else {
            o.cuentaId = principal ? principal.id : '';
            if (principal) dudosos.push(o.nombre);
        }
    });
    const ids = new Set(pendientes.map(o => o.id));
    aportaciones.forEach(a => {
        if (a && ids.has(a.objetivoId) && typeof a.cuentaObjetivo !== 'string') a.cuentaObjetivo = objetivoPorId(a.objetivoId).cuentaId;
    });
    cuentas.forEach(c => {
        const suyos = pendientes.filter(o => o.cuentaId === c.id);
        if (!suyos.length) return;
        let ajuste = suyos.reduce((s, o) => s + numero(o.ahorrado), 0);
        if (tieneSaldoInicial(c)) {
            aportaciones.forEach(a => {
                if (a && ids.has(a.objetivoId) && a.cuentaObjetivo === c.id && (a.fecha || '') >= c.fechaSaldoInicial) ajuste -= signoAportacion(a);
            });
            c.saldoInicial = redondear(c.saldoInicial + ajuste);
        } else c.saldo = redondear(numero(c.saldo) + ajuste);
    });
    return { cuenta: principal ? principal.nombre : '', nombres: dudosos };
}

// El aviso de los que fueron a la principal se da al abrir la app (cuando ya se pueden mostrar avisos)
function avisarMigracion(informe) {
    if (!informe || !informe.nombres.length) return;
    try { sessionStorage.setItem('informeObjetivos', JSON.stringify(informe)); } catch (error) { /* sin acceso */ }
}
{
    const informe = migrarObjetivos();
    if (informe) {
        avisarMigracion(informe);
        guardarDato('cuentas', cuentas); guardarDato('objetivos', objetivos); guardarDato('aportaciones', aportaciones);
    }
}

// Saldo a final de un día pasado: el de ahora menos lo que se ha movido después de ese día
function saldoEnFecha(cuenta, fecha) {
    if (!tieneSaldoInicial(cuenta)) return numero(cuenta.saldo);
    const hoy = obtenerFechaHoy();
    return redondear(saldoActual(cuenta) - movidoHastaHoy(cuenta.id, sumarDias(fecha < hoy ? fecha : hoy, 1), obtenerMovimientos(), aportaciones));
}

// Lo que había en un objetivo a final de un día pasado
function ahorradoEnFecha(objetivo, fecha) {
    let total = numero(objetivo.ahorrado);
    aportaciones.forEach(a => { if (a && a.objetivoId === objetivo.id && (a.fecha || '') > fecha) total -= signoAportacion(a); });
    obtenerMovimientos().forEach(m => { if (m && m.objetivoId === objetivo.id && m.tipo === 'gasto' && (m.fecha || '') <= fecha) total -= numero(m.cantidad); });
    return redondear(total);
}

registrarPatrimonio({ cuentas: () => cuentas, movimientos: () => obtenerMovimientos(), saldoActual: c => saldoActual(c), saldoEnFecha, objetivos: () => objetivos, ahorradoEnFecha });

// Las que apuntan los recurrentes cada mes (recurrentes.js)
export function anadirAportaciones(lista) {
    lista.forEach(datos => {
        if (!objetivoPorId(datos.objetivoId)) return; // el objetivo ya no existe
        const a = {
            id: nuevoId(), objetivoId: datos.objetivoId, cuentaId: datos.cuentaId || '', cuentaObjetivo: objetivoPorId(datos.objetivoId).cuentaId || '', importe: numero(datos.importe),
            fecha: datos.fecha, tipo: datos.tipo === 'retirada' ? 'retirada' : 'aportacion', recurrenteId: datos.recurrenteId
        };
        aplicarAportacion(a, 1);
        aportaciones.push(a);
    });
    guardarTodo();
    renderizarResumen();
}

// Lo aportado (menos lo retirado) a cada objetivo en esos meses, solo los que quedan en positivo
function aportadoEnMeses(meses) {
    const elegidos = new Set(meses);
    const porObjetivo = new Map();
    aportaciones.forEach(a => {
        if (!elegidos.has(periodoDeFecha(a.fecha)) || !objetivoPorId(a.objetivoId)) return;
        porObjetivo.set(a.objetivoId, (porObjetivo.get(a.objetivoId) || 0) + signoAportacion(a));
    });
    return [...porObjetivo].filter(([, total]) => total > 0.005)
        .map(([id, total]) => ({ objetivo: objetivoPorId(id), total }))
        .sort((a, b) => a.total - b.total);
}

function ordenarAportaciones(lista) {
    return [...lista].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || aportaciones.indexOf(b) - aportaciones.indexOf(a));
}

// --- CABECERA Y SELECTOR DE MESES ---

function textoBotonPeriodo() {
    const primero = seleccion[0];
    const ultimo = seleccion[seleccion.length - 1];
    if (seleccion.length === 1) return `${mayuscula(nombreMes(primero))} ${primero.substring(0, 4)}`;
    if (seguidos(seleccion)) {
        const conAnio = primero.substring(0, 4) !== ultimo.substring(0, 4) || ultimo.substring(0, 4) !== anioActual();
        return conAnio
            ? `${cortoMes(primero)} ${primero.substring(2, 4)} – ${cortoMes(ultimo)} ${ultimo.substring(2, 4)}`
            : `${cortoMes(primero)} – ${cortoMes(ultimo)}`;
    }
    return `${seleccion.length} ${nomina() ? 'ciclos' : 'meses'}`;
}

// Debajo del nombre, en ciclos de nómina: sus días ("27 nov – 26 dic"); con varios seguidos, del primero al último
function rangoBotonPeriodo() {
    if (!nomina() || (seleccion.length > 1 && !seguidos(seleccion))) return '';
    return textoRangoDe(seleccion);
}

// "diciembre", "de septiembre a diciembre" o "febrero, junio y diciembre"
function periodoEnTexto(meses) {
    if (meses.length === 1) return mesEnTexto(meses[0]);
    if (seguidos(meses)) return `de ${mesEnTexto(meses[0])} a ${mesEnTexto(meses[meses.length - 1])}`;
    return enumerar(meses.map(mesEnTexto));
}

function pintarCabecera() {
    $('r-periodo-texto').innerHTML = escaparHTML(textoBotonPeriodo()) + htmlEtiquetaPrevisto(seleccion);
    const rango = rangoBotonPeriodo();
    $('r-periodo-rango').textContent = rango;
    $('r-periodo-rango').classList.toggle('oculto', !rango);
    $('r-periodo-boton').classList.toggle('con-rango', !!rango);
    const uno = seleccion.length === 1;
    const palabra = nomina() ? 'Ciclo' : 'Mes';
    ['anterior', 'siguiente'].forEach(lado => {
        $(`r-mes-${lado}`).setAttribute('aria-label', `${palabra} ${lado}`);
        $(`r-mes-${lado}`).title = `${palabra} ${lado}`;
    });
    $('r-mes-anterior').disabled = !uno;
    $('r-mes-siguiente').disabled = !uno || seleccion[0] >= periodoMaximo();
    $('r-periodo-boton').setAttribute('aria-expanded', String(panel.abierto));
    $('r-periodo-boton').classList.toggle('abierto', panel.abierto);
    $('r-panel-meses').classList.toggle('oculto', !panel.abierto);
    if (panel.abierto) pintarPanelMeses();
}

function pintarPanelMeses() {
    const varios = panel.modo === 'varios';
    const marcados = varios ? panel.borrador : seleccion;
    const ciclos = nomina();
    document.querySelectorAll('[data-modo-meses]').forEach(b => {
        const modo = b.getAttribute('data-modo-meses');
        const activo = modo === panel.modo;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
        b.textContent = modo === 'uno' ? (ciclos ? 'Un ciclo' : 'Un mes') : (ciclos ? 'Varios ciclos' : 'Varios meses');
    });
    $('r-anio-texto').textContent = panel.anio;
    $('r-anio-siguiente').disabled = String(panel.anio) >= periodoMaximo().substring(0, 4);
    $('r-rejilla-meses').classList.toggle('con-rangos', ciclos);
    $('r-rejilla-meses').innerHTML = botonesPeriodosDelAnio(panel.anio, marcados);
    const n = panel.borrador.length;
    $('r-meses-elegidos').classList.toggle('oculto', !varios);
    $('r-meses-elegidos').textContent = `${n} ${ciclos ? (n === 1 ? 'ciclo elegido' : 'ciclos elegidos') : (n === 1 ? 'mes elegido' : 'meses elegidos')}`;
    $('r-acciones-meses').classList.toggle('oculto', !varios);
    $('r-meses-aceptar').textContent = `Aceptar (${panel.borrador.length})`;
    $('r-meses-aceptar').disabled = panel.borrador.length === 0;
}

function abrirPanelMeses(abrir) {
    panel.abierto = abrir;
    if (abrir) {
        panel.modo = seleccion.length > 1 ? 'varios' : 'uno';
        panel.borrador = [...seleccion];
        panel.anio = Number(seleccion[seleccion.length - 1].substring(0, 4));
    }
    pintarCabecera();
}

function elegirMeses(meses) {
    const maximo = periodoMaximo();
    seleccion = [...new Set(meses)].filter(m => m <= maximo && existePeriodo(m)).sort();
    if (!seleccion.length) seleccion = [periodoActual()];
    panel.abierto = false;
    renderizarResumen();
}

function conectarCabecera() {
    $('r-periodo-boton').addEventListener('click', () => abrirPanelMeses(!panel.abierto));
    $('r-mes-anterior').addEventListener('click', () => { if (seleccion.length === 1) elegirMeses([periodoDesplazado(seleccion[0], -1)]); });
    $('r-mes-siguiente').addEventListener('click', () => {
        if (seleccion.length === 1 && seleccion[0] < periodoMaximo()) elegirMeses([periodoDesplazado(seleccion[0], 1)]);
    });
    document.querySelectorAll('[data-modo-meses]').forEach(b => b.addEventListener('click', () => {
        panel.modo = b.getAttribute('data-modo-meses');
        if (panel.modo === 'varios') panel.borrador = [...seleccion];
        pintarPanelMeses();
    }));
    $('r-anio-anterior').addEventListener('click', () => { panel.anio -= 1; pintarPanelMeses(); });
    $('r-anio-siguiente').addEventListener('click', () => {
        if (String(panel.anio) < periodoMaximo().substring(0, 4)) { panel.anio += 1; pintarPanelMeses(); }
    });
    $('r-rejilla-meses').addEventListener('click', e => {
        const boton = e.target.closest('[data-mes]');
        if (!boton || boton.disabled) return;
        const mes = boton.getAttribute('data-mes');
        if (panel.modo === 'uno') return elegirMeses([mes]);
        panel.borrador = panel.borrador.includes(mes) ? panel.borrador.filter(m => m !== mes) : [...panel.borrador, mes].sort();
        pintarPanelMeses();
    });
    $('r-meses-borrar').addEventListener('click', () => { panel.borrador = []; pintarPanelMeses(); });
    $('r-meses-cancelar').addEventListener('click', () => { panel.borrador = [...seleccion]; abrirPanelMeses(false); });
    $('r-meses-aceptar').addEventListener('click', () => { if (panel.borrador.length) elegirMeses(panel.borrador); });
}

// --- BLOQUE PRINCIPAL DE AHORRO ---

function pintarCifra(elemento, valor) {
    elemento.setAttribute('data-valor', valor); // para animarla tras un cambio (animar-cifras.js)
    if (modoDiscreto()) {
        elemento.innerHTML = `${IMPORTE_OCULTO}<span> €</span>`;
    } else {
        const [entero, decimales] = formatoNumero(Math.abs(valor), 2).split(',');
        elemento.innerHTML = `${valor < -0.005 ? '−' : ''}${entero}<span>,${decimales} €</span>`;
    }
    elemento.classList.toggle('negativa', valor < -0.005);
}

function pintarAhorro() {
    const { ingresos, inversiones, ahorro } = totales(movimientosDeMeses(seleccion));
    const negativo = ahorro < -0.005;
    const uno = seleccion.length === 1;
    const esteMes = uno && seleccion[0] === periodoActual();
    const periodo = periodoEnTexto(seleccion);
    const palabra = palabraPeriodo();

    const futuros = seleccion.filter(esPeriodoFuturo).length;
    if (futuros === seleccion.length) return pintarPrevision(ingresos, inversiones, ahorro, periodo);
    $('r-ahorro').classList.remove('r-ahorro-previsto');
    let etiqueta;
    if (negativo) {
        if (esteMes) etiqueta = `Este ${palabra} gastaste más de lo que ingresaste`;
        else if (uno || !seguidos(seleccion)) etiqueta = `En ${periodo} gastaste más de lo que ingresaste`;
        else etiqueta = `${mayuscula(periodo)} gastaste más de lo que ingresaste`;
    } else {
        etiqueta = esteMes ? `Has ahorrado este ${palabra}` : uno || !seguidos(seleccion) ? `Ahorraste en ${periodo}` : `Ahorraste ${periodo}`;
    }
    $('r-ahorro-etiqueta').textContent = etiqueta;
    pintarCifra($('r-ahorro-cifra'), ahorro);
    // "de 1.850 € de ingresos · además, invertiste 50 €" (lo de la inversión, solo si la hubo)
    $('r-ahorro-linea').innerHTML = `de <b>${euros(ingresos)}</b> de ingresos` +
        (inversiones > 0.005 ? ` · además, invertiste <b>${euros(inversiones)}</b>` : '') +
        (futuros ? ` · incluye lo previsto de ${futuros} ${nomina() ? (futuros === 1 ? 'ciclo' : 'ciclos') : (futuros === 1 ? 'mes' : 'meses')}` : '');

    // Aportaciones a objetivos del periodo (solo si se ha ahorrado)
    const aportado = negativo ? [] : aportadoEnMeses(seleccion);
    const tarjeta = $('r-aportes-periodo');
    tarjeta.classList.toggle('oculto', aportado.length === 0);
    if (aportado.length === 1) {
        const [{ objetivo, total }] = aportado;
        $('r-aportes-texto').innerHTML = `De ellos, <b>${euros(total)}</b> han ido a tu objetivo <b>${escaparHTML(objetivo.nombre)}</b>`;
    } else if (aportado.length > 1) {
        const suma = aportado.reduce((s, x) => s + x.total, 0);
        const partes = aportado.map(x => `${euros(x.total)} a ${escaparHTML(x.objetivo.nombre)}`);
        $('r-aportes-texto').innerHTML = `De ellos, <b>${euros(suma)}</b> han ido a tus objetivos: ${enumerar(partes)}`;
    }

    // Comparación con el mes (o ciclo) anterior, o la media si hay varios
    const pildora = $('r-ahorro-pildora');
    let texto = '', clase = 'r-pildora';
    if (uno) {
        const anterior = periodoDesplazado(seleccion[0], -1);
        const delAnterior = movimientosDeMeses([anterior]);
        if (delAnterior.length) {
            const diferencia = ahorro - totales(delAnterior).ahorro;
            const nombre = nomina() ? 'el ciclo anterior' : mesEnTexto(anterior);
            const deNombre = nomina() ? 'del ciclo anterior' : `de ${nombre}`;
            if (Math.abs(diferencia) < 0.5) {
                texto = `Igual que en ${nombre}`;
                clase += ' r-pildora-neutra';
            } else if (diferencia > 0) {
                texto = esteMes ? `Vas ${euros(diferencia)} por delante ${deNombre}` : `Ahorraste ${euros(diferencia)} más que en ${nombre}`;
                clase += ' r-pildora-buena';
            } else {
                texto = `${esteMes ? 'Has ahorrado' : 'Ahorraste'} ${euros(-diferencia)} menos que en ${nombre}`;
                clase += ' r-pildora-mala';
            }
        }
    } else {
        texto = `Media de ${euros(ahorro / seleccion.length)} al ${palabra}`;
        clase += ' r-pildora-neutra';
    }
    pildora.textContent = texto;
    pildora.className = clase;
    pildora.classList.toggle('oculto', !texto);
}

// Periodos futuros: "Previsión: X €" (ingresos previstos − gastos previstos), sin comparación ni objetivos
function pintarPrevision(ingresos, inversiones, ahorro, periodo) {
    $('r-ahorro').classList.add('r-ahorro-previsto');
    $('r-ahorro-etiqueta').textContent = `Previsión para ${periodo}:`;
    pintarCifra($('r-ahorro-cifra'), ahorro);
    $('r-ahorro-linea').innerHTML = `de <b>${euros(ingresos)}</b> de ingresos previstos` +
        (inversiones > 0.005 ? ` · y <b>${euros(inversiones)}</b> de inversión prevista` : '');
    $('r-aportes-periodo').classList.add('oculto');
    const pildora = $('r-ahorro-pildora');
    pildora.textContent = 'Previsto: aún no ha pasado';
    pildora.className = 'r-pildora r-pildora-neutra';
}

// --- EVOLUCIÓN DEL AHORRO ---

// Tramos por semanas (lunes a domingo) entre dos fechas
function tramosSemanas(desde, hasta, conMes) {
    const tramos = [];
    let inicio = desde;
    while (inicio <= hasta) {
        let fin = sumarDias(inicio, 7 - diaSemana(inicio));
        if (fin > hasta) fin = hasta;
        const d1 = Number(inicio.substring(8, 10)), d2 = Number(fin.substring(8, 10));
        let etiqueta = d1 === d2 ? `${d1}` : `${d1}–${d2}`;
        if (conMes) etiqueta = `${d1} ${cortoMes(inicio.substring(0, 7)).toLowerCase()}`;
        tramos.push({ desde: inicio, hasta: fin, etiqueta });
        inicio = sumarDias(fin, 1);
    }
    return tramos;
}

// Un tramo por periodo (mes o ciclo de nómina) entre dos claves
function tramosMeses(mesDesde, mesHasta, inicial, recorte = null) {
    const tramos = [];
    for (let mes = mesDesde; mes <= mesHasta; mes = periodoDesplazado(mes, 1)) {
        const rango = rangoPeriodo(mes);
        if (!rango) continue;
        let desde = rango.inicio, hasta = rango.fin;
        if (recorte) { desde = desde < recorte.desde ? recorte.desde : desde; hasta = hasta > recorte.hasta ? recorte.hasta : hasta; }
        const corto = cortoMes(mes);
        tramos.push({ desde, hasta, etiqueta: inicial ? corto.charAt(0) : corto });
    }
    return tramos;
}

function tramosAnios(anioDesde, anioHasta, recorte = null) {
    const tramos = [];
    for (let anio = anioDesde; anio <= anioHasta; anio++) {
        let desde = `${anio}-01-01`, hasta = `${anio}-12-31`;
        if (recorte) { desde = desde < recorte.desde ? recorte.desde : desde; hasta = hasta > recorte.hasta ? recorte.hasta : hasta; }
        tramos.push({ desde, hasta, etiqueta: String(anio) });
    }
    return tramos;
}

function tramosEvolucion() {
    const mes = periodoActual();
    if (periodoEvo === '1m') {
        const { inicio, fin } = rangoPeriodo(mes);
        return tramosSemanas(inicio, fin, nomina());
    }
    if (periodoEvo === '3m') return tramosMeses(periodoDesplazado(mes, -2), mes, false);
    if (periodoEvo === '6m') return tramosMeses(periodoDesplazado(mes, -5), mes, false);
    if (periodoEvo === '12m') return tramosMeses(periodoDesplazado(mes, -11), mes, true);
    if (periodoEvo === 'rango' && rangoEvo) {
        const { desde, hasta } = rangoEvo;
        if (diasEntre(desde, hasta) <= 45) return tramosSemanas(desde, hasta, true);
        const primero = periodoDeFecha(desde), ultimo = periodoDeFecha(hasta);
        let meses = 1;
        for (let m = primero; m < ultimo && meses <= 25; m = periodoDesplazado(m, 1)) meses++;
        if (meses <= 24) return tramosMeses(primero, ultimo, meses > 8, rangoEvo);
        return tramosAnios(Number(desde.substring(0, 4)), Number(hasta.substring(0, 4)), rangoEvo);
    }
    // Todo: por años naturales, desde el primer movimiento hasta hoy. No depende del periodo: en ciclos de
    // nómina, a final de año el ciclo en curso ya se llama como el año siguiente y no debe añadir otro año.
    const hoy = obtenerFechaHoy();
    const anioHoy = Number(hoy.substring(0, 4));
    const fechas = obtenerMovimientos().map(m => m.fecha).filter(Boolean).sort();
    const primero = fechas.length ? Number(fechas[0].substring(0, 4)) : anioHoy;
    return tramosAnios(Math.min(primero, anioHoy), anioHoy, { desde: '0000-01-01', hasta: hoy });
}

function textoTotalEvo(total) {
    const texto = modoDiscreto() ? euros(total) : `${total > 0.005 ? '+' : ''}${euros(total)}`;
    const ciclos = nomina();
    if (periodoEvo === '1m') return `${texto} en ${ciclos ? 'el ciclo de ' : ''}${nombreMes(periodoActual())}`;
    if (periodoEvo === '3m') return `${texto} en 3 ${ciclos ? 'ciclos' : 'meses'}`;
    if (periodoEvo === '6m') return `${texto} en 6 ${ciclos ? 'ciclos' : 'meses'}`;
    if (periodoEvo === '12m') return `${texto} en ${ciclos ? '12 ciclos' : '1 año'}`;
    if (periodoEvo === 'rango' && rangoEvo) return `${texto} en el periodo`;
    return `${texto} en total`;
}

// Número dentro de la barra: sin signo si es positivo, con "−" si es negativo. Abreviado si hay muchas barras.
function numeroBarra(valor, abreviar) {
    if (modoDiscreto()) return '••';
    const absoluto = Math.abs(valor);
    let texto;
    if (abreviar && absoluto >= 1000) texto = `${formatoNumero(absoluto / 1000, absoluto >= 10000 ? 0 : 1).replace(',0', '')}k`;
    else texto = formatoNumero(Math.round(absoluto), 0);
    return `${valor < -0.5 ? '−' : ''}${texto}`;
}

const ALTO_GRAFICO = 170;
const ALTO_MINIMO = 24; // para que el número quepa siempre dentro de la barra

const CHIPS_EVO = { '1m': ['1 mes', '1 ciclo'], '3m': ['3 meses', '3 ciclos'], '6m': ['6 meses', '6 ciclos'], '12m': ['1 año', '12 ciclos'] };

function pintarEvolucion() {
    document.querySelectorAll('[data-evo]').forEach(b => {
        const textos = CHIPS_EVO[b.getAttribute('data-evo')];
        if (textos) b.textContent = textos[nomina() ? 1 : 0];
        const activo = b.getAttribute('data-evo') === periodoEvo;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    $('r-evo-calendario').classList.toggle('activo', periodoEvo === 'rango');

    const contenedor = $('r-evo-grafico');
    if (!obtenerMovimientos().length) {
        $('r-evo-total').textContent = '';
        contenedor.innerHTML = estadoVacio('Cuando apuntes tus ingresos y gastos verás aquí cómo evoluciona tu ahorro.', 'Añadir movimiento', 'movimiento');
        return;
    }

    const tramos = tramosEvolucion().map(t => ({ ...t, valor: totales(movimientosEntre(t.desde, t.hasta)).ahorro }));
    const total = tramos.reduce((s, t) => s + t.valor, 0);
    $('r-evo-total').textContent = textoTotalEvo(total);

    // Zona de arriba (positivos) y de abajo (negativos) del cero, proporcionales a los valores
    const maxPositivo = Math.max(0, ...tramos.map(t => t.valor));
    const maxNegativo = Math.max(0, ...tramos.map(t => -t.valor));
    let altoArriba, altoAbajo;
    if (maxPositivo <= 0.5 && maxNegativo <= 0.5) { altoArriba = ALTO_MINIMO + 8; altoAbajo = 0; }
    else {
        altoArriba = maxPositivo > 0.5 ? ALTO_GRAFICO * maxPositivo / (maxPositivo + maxNegativo) : 0;
        altoAbajo = maxNegativo > 0.5 ? ALTO_GRAFICO - altoArriba : 0;
        if (maxPositivo > 0.5 && altoArriba < ALTO_MINIMO + 4) { altoArriba = ALTO_MINIMO + 4; altoAbajo = ALTO_GRAFICO - altoArriba; }
        if (maxNegativo > 0.5 && altoAbajo < ALTO_MINIMO + 4) { altoAbajo = ALTO_MINIMO + 4; altoArriba = maxPositivo > 0.5 ? ALTO_GRAFICO - altoAbajo : 0; }
    }
    const abreviar = tramos.length > 6;
    const columnas = tramos.map((t, i) => {
        const ultima = i === tramos.length - 1;
        const positivo = t.valor > 0.5;
        const negativo = t.valor < -0.5;
        const alto = positivo ? Math.max(ALTO_MINIMO, altoArriba * t.valor / maxPositivo)
            : negativo ? Math.max(ALTO_MINIMO, altoAbajo * -t.valor / maxNegativo) : 0;
        const barra = `<span class="r-evo-barra" style="height:${alto.toFixed(1)}px">${numeroBarra(t.valor, abreviar)}</span>`;
        const titulo = `${t.etiqueta}: ${modoDiscreto() ? euros(t.valor) : (positivo ? '+' : '') + euros(t.valor)}`;
        return `
            <div class="r-evo-col${ultima ? ' ultima' : ''}${negativo ? ' negativa' : ''}${!positivo && !negativo ? ' cero' : ''}" title="${escaparHTML(titulo)}">
                <div class="r-evo-arriba" style="height:${altoArriba.toFixed(1)}px">${positivo ? barra : !negativo ? `<span class="r-evo-cero">${numeroBarra(0, false)}</span>` : ''}</div>
                <div class="r-evo-abajo" style="height:${altoAbajo.toFixed(1)}px">${negativo ? barra : ''}</div>
                <span class="r-evo-etiqueta">${escaparHTML(t.etiqueta)}</span>
            </div>`;
    }).join('');
    contenedor.innerHTML = `
        <div class="r-evo-grafico${tramos.length > 8 ? ' estrecho' : ''}" style="--linea-cero:${altoArriba.toFixed(1)}px">
            <span class="r-evo-linea" aria-hidden="true"></span>
            ${columnas}
        </div>`;
}

function conectarEvolucion() {
    document.querySelectorAll('[data-evo]').forEach(b => b.addEventListener('click', () => {
        periodoEvo = b.getAttribute('data-evo');
        $('r-evo-rango').classList.add('oculto');
        $('r-evo-calendario').setAttribute('aria-expanded', 'false');
        pintarEvolucion();
    }));
    $('r-evo-calendario').addEventListener('click', () => {
        const abrir = $('r-evo-rango').classList.contains('oculto');
        $('r-evo-rango').classList.toggle('oculto', !abrir);
        $('r-evo-calendario').setAttribute('aria-expanded', String(abrir));
        if (abrir) {
            const hoy = obtenerFechaHoy();
            $('r-evo-hasta').max = hoy;
            $('r-evo-desde').max = hoy;
            $('r-evo-desde').value = rangoEvo ? rangoEvo.desde : `${sumarMeses(obtenerMesActual(), -2)}-01`;
            $('r-evo-hasta').value = rangoEvo ? rangoEvo.hasta : hoy;
        }
    });
    $('r-evo-aplicar').addEventListener('click', () => {
        let desde = $('r-evo-desde').value, hasta = $('r-evo-hasta').value;
        if (!desde || !hasta) return ayudas.mostrarToast('Elige las dos fechas');
        if (desde > hasta) [desde, hasta] = [hasta, desde];
        rangoEvo = { desde, hasta };
        periodoEvo = 'rango';
        $('r-evo-rango').classList.add('oculto');
        $('r-evo-calendario').setAttribute('aria-expanded', 'false');
        pintarEvolucion();
    });
}

// --- CUENTAS ---


// Tarjetas de colores en una fila que se desliza (patrimonio.js); tocar una abre Editar cuenta
function pintarCuentas() {
    $('lista-cuentas').innerHTML = htmlTarjetasCuentas();
}

function pintarPatrimonio() {
    $('r-patrimonio').innerHTML = htmlPatrimonio();
}

function abrirPatrimonio() {
    $('patrimonio-detalle').innerHTML = htmlEvolucionPatrimonio();
    ayudas.abrirModal(modalPatrimonio);
}

// --- OBJETIVOS ---

function anillo(porcentajeHecho) {
    const radio = 19;
    const circunferencia = 2 * Math.PI * radio;
    const hecho = Math.max(0, Math.min(100, porcentajeHecho));
    return `<svg class="r-anillo" viewBox="0 0 48 48" aria-hidden="true">
        <circle class="r-anillo-fondo" cx="24" cy="24" r="${radio}"/>
        <circle class="r-anillo-valor" cx="24" cy="24" r="${radio}" stroke-dasharray="${circunferencia.toFixed(2)}" stroke-dashoffset="${(circunferencia * (1 - hecho / 100)).toFixed(2)}"/>
    </svg>`;
}

function textoProgreso(o) {
    const meta = numero(o.meta);
    const ahorrado = ahorradoDe(o);
    const hecho = meta > 0 ? (ahorrado / meta) * 100 : 0;
    return { meta, ahorrado, hecho, texto: `${euros(ahorrado)} de ${euros(meta)} · ${porcentaje(hecho)}` };
}

function pintarObjetivos() {
    const contenedor = $('lista-objetivos');
    if (!objetivos.length) {
        contenedor.innerHTML = `<div class="r-tarjeta">${estadoVacio('Crea un objetivo (fondo de emergencia, un viaje, la entrada de un piso…) y ve apartando dinero para él.', 'Crear objetivo', 'objetivo')}</div>`;
        return;
    }
    contenedor.innerHTML = objetivos.map(o => {
        const { hecho, texto } = textoProgreso(o);
        const cuenta = cuentaPorId(o.cuentaId);
        return `
            <div class="r-tarjeta r-objetivo" data-objetivo="${escaparHTML(o.id)}" role="button" tabindex="0" aria-label="Ver aportaciones a ${escaparHTML(o.nombre)}">
                ${anillo(hecho)}
                <div class="r-objetivo-texto">
                    <b>${escaparHTML(o.nombre)}</b>
                    <small>${texto}</small>
                    ${cuenta ? `<small class="r-objetivo-cuenta">en ${escaparHTML(cuenta.nombre)}</small>` : ''}
                </div>
                <button type="button" class="r-btn r-btn-oscuro r-btn-aportar" data-aportar="${escaparHTML(o.id)}">+ Aportar</button>
            </div>`;
    }).join('');
}

// --- PRÓXIMOS MOVIMIENTOS FIJOS ---

function proximaFecha(r) {
    const mes = sumarMeses(r.ultimoMes, 1);
    return `${mes}-${String(Math.min(r.dia, diasDelMes(mes))).padStart(2, '0')}`;
}

function pintarFijos() {
    const contenedor = $('r-fijos');
    const hoy = obtenerFechaHoy();
    const proximos = obtenerRecurrentes().filter(r => r.activo && r.ultimoMes && r.dia)
        .map(r => ({ r, fecha: proximaFecha(r) }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .slice(0, 3);
    if (!proximos.length) {
        contenedor.innerHTML = estadoVacio('No tienes movimientos fijos. Al apuntar un gasto o ingreso (alquiler, nómina, suscripciones…), marca "Repetir cada mes".', 'Añadir movimiento fijo', 'fijo');
        return;
    }
    contenedor.innerHTML = `<div class="r-lista-simple">${proximos.map(({ r, fecha }) => {
        const d = r.datos || {};
        const dias = Math.max(0, diasEntre(hoy, fecha));
        const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
        let nombre, importe, clase = '';
        if (r.ambito === 'objetivo') {
            const objetivo = objetivoPorId(d.objetivoId);
            nombre = `Aportación a ${objetivo ? objetivo.nombre : d.nombre || 'un objetivo'}`;
            importe = euros(numero(d.importe));
        } else if (r.ambito === 'inversion') {
            nombre = d.nombre || 'Inversión';
            importe = `−${euros(numero(d.importe))}`;
        } else if (d.tipo === 'ingreso') {
            nombre = d.concepto || d.categoria || 'Ingreso';
            importe = `+${euros(numero(d.cantidad))}`;
            clase = ' r-ingreso';
        } else {
            nombre = d.concepto || d.categoria || 'Gasto';
            importe = `−${euros(numero(d.cantidad))}`;
        }
        return `
            <div class="r-fila">
                <span class="r-fila-nombre"><b>${escaparHTML(nombre)}</b><small>${cuando}</small></span>
                <b class="r-fila-importe${clase}">${importe}</b>
            </div>`;
    }).join('')}</div>`;
}

// --- EN QUÉ SE HA IDO ---
// Una barra con un tramo por grupo (en su color) y lo que sobra, sobre los ingresos (o sobre lo gastado si
// se ha gastado más). Debajo, cada grupo con su límite del periodo (con varios meses, el límite por los meses).

function pintarDonde() {
    const movimientos = movimientosQueCuentan(obtenerMovimientos());
    const { ingresos } = totales(movimientosDeMeses(seleccion));
    const porGrupo = gastoPorGrupo(movimientos, seleccion);
    const grupos = obtenerGrupos().filter(g => (porGrupo[g.id] || 0) > 0.005);
    const salidas = grupos.reduce((s, g) => s + porGrupo[g.id], 0);
    const contenedor = $('r-donde');
    const deCuentas = filasGruposDeCuentas(movimientos);
    if (!(salidas > 0)) {
        contenedor.innerHTML = estadoVacio('No hay gastos en este periodo.', 'Añadir gasto', 'movimiento') + deCuentas;
        return;
    }
    const sobra = ingresos > salidas ? ingresos - salidas : 0;
    const base = salidas + sobra;
    const tramos = grupos.map(g => ({ id: g.id, nombre: g.nombre, valor: porGrupo[g.id], color: g.color }));
    const textoBarra = [...tramos, ...(sobra > 0 ? [{ nombre: 'Te sobra', valor: sobra }] : [])]
        .map(t => `${t.nombre} ${porcentaje((t.valor / base) * 100)}`).join(', ');
    contenedor.innerHTML = `
        <div class="r-ido-barra" role="img" aria-label="${escaparHTML(textoBarra)}">
            ${tramos.map(t => `<i data-tramo="r:${escaparHTML(t.id)}" style="flex-grow:${t.valor};background:${t.color}"></i>`).join('')}
            ${sobra > 0 ? `<i class="r-ido-sobra" data-tramo="r:sobra" style="flex-grow:${sobra}"></i>` : ''}
        </div>
        ${sobra > 0 ? `<p class="r-ido-leyenda"><i class="r-ido-sobra" aria-hidden="true"></i>Te sobra ${euros(sobra)}</p>` : ''}
        <ul class="r-ido-lista">
            ${grupos.map(g => {
                const gastado = porGrupo[g.id];
                const limite = limiteDePeriodo(g, seleccion, movimientos);
                const pasado = limite && gastado > limite + 0.005;
                const progreso = limite ? Math.min(100, (gastado / limite) * 100) : 0;
                return `<li><button type="button" class="r-ido-fila" data-ver-grupo="${escaparHTML(g.id)}">
                    <span class="r-ido-cabecera">
                        <i class="r-ido-punto" style="background:${g.color}" aria-hidden="true"></i>
                        <span class="r-ido-nombre">${escaparHTML(g.nombre)}</span>
                        <span class="r-ido-importe"><b data-cifra="r:grupo:${escaparHTML(g.id)}" data-valor="${gastado}">${euros(gastado)}</b>${limite ? ` <small>de ${euros(limite)}</small>` : ''}</span>
                    </span>
                    ${limite ? `<span class="r-ido-progreso"><span class="r-ido-pista" aria-hidden="true"><i class="${pasado ? 'pasado' : ''}" data-barra="r:grupo:${escaparHTML(g.id)}" style="width:${progreso}%;${pasado ? '' : `background:${g.color}`}"></i></span>
                        <small class="${pasado ? 'r-ido-pasa' : ''}">${pasado ? `Te pasas ${euros(gastado - limite)}` : `Quedan ${euros(limite - gastado)}`}</small></span>` : ''}
                </button></li>`;
            }).join('')}
            ${obtenerCombinadas().filter(c => c.enResumen).map(c => {
                const gastado = c.grupos.reduce((suma, id) => suma + (porGrupo[id] || 0), 0);
                return gastado > 0.005 || c.limite > 0 ? htmlCombinadaResumen(c, { movimientos, meses: seleccion, porGrupo, euros }) : '';
            }).join('')}
        </ul>${deCuentas}`;
}

// Grupos de las cuentas con saldo independiente: aparte, debajo (fuera de la barra), con lo gastado en el periodo,
// el saldo de la cuenta (que no depende del periodo) y su límite
function filasGruposDeCuentas(movimientos) {
    const grupos = gruposDeCuentas();
    if (!grupos.length) return '';
    const porGrupo = gastoPorGrupo(movimientos, seleccion, true);
    return `<ul class="r-ido-lista r-ido-cuentas" aria-label="Cuentas con saldo independiente">${grupos.map(g => {
        const gastado = porGrupo[g.id] || 0;
        const limite = limiteDePeriodo(g, seleccion, movimientos);
        const pasado = limite && gastado > limite + 0.005;
        const progreso = limite ? Math.min(100, (gastado / limite) * 100) : 0;
        return `<li><button type="button" class="r-ido-fila" data-ver-grupo="${escaparHTML(g.id)}">
            <span class="r-ido-cabecera">
                <span class="r-ido-cartera" style="--color-grupo:${g.color}" aria-hidden="true">${ICONO_CARTERA}</span>
                <span class="r-ido-nombre">${escaparHTML(g.nombre)}<small class="r-ido-saldo">Saldo: ${euros(saldoCuenta(g.cuenta))}</small></span>
                <span class="r-ido-importe"><b data-cifra="r:grupo:${escaparHTML(g.id)}" data-valor="${gastado}">${euros(gastado)}</b>${limite ? ` <small>de ${euros(limite)}</small>` : ''}</span>
            </span>
            ${limite ? `<span class="r-ido-progreso"><span class="r-ido-pista" aria-hidden="true"><i class="${pasado ? 'pasado' : ''}" style="width:${progreso}%;${pasado ? '' : `background:${g.color}`}"></i></span>
                <small class="${pasado ? 'r-ido-pasa' : ''}">${pasado ? `Te pasas ${euros(gastado - limite)}` : `Quedan ${euros(limite - gastado)}`}</small></span>` : ''}
        </button></li>`;
    }).join('')}</ul>`;
}

// --- PINTAR TODO ---

export function renderizarResumen() {
    // Si cambia el mes (o el ciclo) mientras la app está abierta, no se puede quedar elegido uno más allá de lo previsto
    const actual = periodoActual();
    const maximo = periodoMaximo();
    seleccion = seleccion.filter(m => m <= maximo && existePeriodo(m));
    if (!seleccion.length) seleccion = [actual];
    rangosSeleccion = seleccion.map(rangoPeriodo);
    pintarCabecera();
    pintarAhorro();
    pintarTeDeben();
    pintarEvolucion();
    pintarPatrimonio();
    pintarCuentas();
    pintarObjetivos();
    pintarFijos();
    pintarDonde();
    if (!modalAportaciones.classList.contains('oculto')) pintarHistorial();
    // Lo que no se ve: tocar el patrimonio abre su evolución
    if (cuentas.length) avisarPista('patrimonio', 1500); // si el Resumen no se ve, espera a que se abra (guia.js)
    // Lo previsto no cuenta en los saldos: se explica la primera vez que se mira un periodo futuro
    if (seleccion.some(esPeriodoFuturo) && !$('seccion-resumen').classList.contains('oculto')) avisarPista('previsto', 1500);
}

// --- ELIMINAR CUENTAS Y OBJETIVOS (con deshacer) ---

function eliminarElemento(tipo, id) {
    const lista = tipo === 'cuenta' ? cuentas : objetivos;
    const indice = lista.findIndex(x => x.id === id);
    if (indice < 0) return;
    // Una cuenta independiente se lleva su grupo; al deshacer vuelve igual (color, límite y sitio)
    const volverGrupo = tipo === 'cuenta' ? copiaGrupoDeCuenta(id) : () => {};
    const [quitado] = lista.splice(indice, 1);
    guardarTodo();
    if (tipo === 'cuenta') cambiosDeCuentas();
    renderizarResumen();
    ayudas.mostrarToast(tipo === 'cuenta' ? 'Cuenta eliminada' : 'Objetivo eliminado', {
        deshacer: () => {
            lista.splice(indice, 0, quitado);
            guardarTodo();
            if (tipo === 'cuenta') { volverGrupo(); cambiosDeCuentas(); }
            renderizarResumen();
        }
    });
}

// --- VENTANAS DE CUENTA Y OBJETIVO ---

// tipo: al crearla desde el formulario ("Crear una cuenta"), sale puesta solo la opción que hace falta
// Configuración inicial (configuracion-inicial.js): la misma ventana de "Añadir" cuenta
export function abrirCuentaNueva() {
    abrirCuenta();
}

// Aspecto de la cuenta en la ventana: color, tipo e "Incluir en patrimonio" (con su vista previa arriba)
const aspecto = { color: COLORES_CUENTA[0].color, tipo: 'corriente', patrimonioTocado: false, invertido: 0, nueva: false };

function pintarAspectoCuenta() {
    $('cuenta-colores').querySelectorAll('[data-color]').forEach(b => {
        const activo = b.getAttribute('data-color') === aspecto.color;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    $('cuenta-tipos').querySelectorAll('[data-tipo]').forEach(b => {
        const activo = b.getAttribute('data-tipo') === aspecto.tipo;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    pintarPreviaCuenta();
}

function pintarPreviaCuenta() {
    const previa = $('cuenta-previa');
    previa.style.setProperty('--cta-color', aspecto.color);
    $('cuenta-previa-icono').innerHTML = iconoTipo(aspecto.tipo);
    $('cuenta-previa-nombre').textContent = $('cuenta-nombre').value.trim() || 'Nueva cuenta';
    $('cuenta-previa-tipo').textContent = nombreTipo(aspecto.tipo);
    const saldo = leerImporte($('cuenta-saldo').value || 0);
    $('cuenta-previa-total').textContent = euros((isFinite(saldo) ? saldo : 0) + aspecto.invertido);
    $('cuenta-previa-pie').textContent = $('cuenta-en-patrimonio').checked ? '' : 'No cuenta en el patrimonio';
}

function elegirTipoCuenta(tipo) {
    const antes = aspecto.tipo;
    aspecto.tipo = tipo;
    // Independiente es lo mismo que "Saldo independiente" (con su grupo)
    if (tipo === 'independiente') pintarUsoDinero('independiente');
    else if (antes === 'independiente') pintarUsoDinero('general');
    if (!aspecto.patrimonioTocado) $('cuenta-en-patrimonio').checked = tipo !== 'independiente';
    // En una cuenta nueva, dónde aparece al añadir va con su tipo
    if (aspecto.nueva) {
        $('cuenta-para-gastos').checked = tipo !== 'inversion';
        $('cuenta-para-inversiones').checked = tipo === 'inversion';
    }
    pintarAspectoCuenta();
}

function prepararAspectoCuenta() {
    $('cuenta-colores').innerHTML = COLORES_CUENTA.map(c => `<button type="button" class="cuenta-color" data-color="${c.color}" style="--muestra: ${c.color}" aria-label="${c.nombre}" title="${c.nombre}" aria-pressed="false"></button>`).join('');
    $('cuenta-tipos').innerHTML = TIPOS_CUENTA.map(t => `<button type="button" class="cuenta-tipo" data-tipo="${t.id}" aria-pressed="false">${t.nombre}</button>`).join('');
    $('cuenta-colores').addEventListener('click', e => {
        const b = e.target.closest('[data-color]');
        if (b) { aspecto.color = b.getAttribute('data-color'); pintarAspectoCuenta(); }
    });
    $('cuenta-tipos').addEventListener('click', e => {
        const b = e.target.closest('[data-tipo]');
        if (b) elegirTipoCuenta(b.getAttribute('data-tipo'));
    });
    $('cuenta-en-patrimonio').addEventListener('change', () => { aspecto.patrimonioTocado = true; pintarPreviaCuenta(); });
    $('cuenta-nombre').addEventListener('input', pintarPreviaCuenta);
    $('cuenta-saldo').addEventListener('input', pintarPreviaCuenta);
}

function abrirCuenta(id = null, tipo = null) {
    editandoCuenta = id;
    const cuenta = cuentaPorId(id);
    $('cuenta-nombre').value = cuenta ? cuenta.nombre : '';
    $('cuenta-saldo').value = cuenta ? saldoActual(cuenta) : '';
    // Las nuevas toman el primer color que no use ninguna otra
    const libre = COLORES_CUENTA.find(c => !cuentas.some(x => colorCuenta(x) === c.color)) || COLORES_CUENTA[cuentas.length % COLORES_CUENTA.length];
    aspecto.nueva = !cuenta;
    aspecto.color = cuenta ? colorCuenta(cuenta) : libre.color;
    aspecto.tipo = cuenta ? tipoCuenta(cuenta) : tipo === 'inversion' ? 'inversion' : 'corriente';
    aspecto.patrimonioTocado = false;
    aspecto.invertido = cuenta ? datosCuenta(cuenta).invertido : 0;
    $('cuenta-en-patrimonio').checked = cuenta ? enPatrimonio(cuenta) : true;
    $('titulo-modal-cuenta').textContent = cuenta ? 'Editar cuenta' : 'Nueva cuenta';
    $('btn-eliminar-cuenta').classList.toggle('oculto', !cuenta);
    const usos = tipo ? { gastos: tipo !== 'inversion', inversiones: tipo === 'inversion' } : usosCuenta(cuenta || {});
    $('cuenta-para-gastos').checked = usos.gastos;
    $('cuenta-para-inversiones').checked = usos.inversiones;
    $('cuenta-tarjeta-gastos').checked = !cuenta || cuenta.tarjetaGastos !== false;
    pintarUsoDinero(esCuentaIndependiente(cuenta) ? 'independiente' : 'general');
    pintarAspectoCuenta();
    pintarMovimientosCuenta(cuenta);
    ayudas.abrirModal(modalCuenta);
}

function guardarCuenta(evento) {
    evento.preventDefault();
    const nombre = $('cuenta-nombre').value.trim();
    const saldo = leerImporte($('cuenta-saldo').value);
    if (!nombre || !isFinite(saldo)) return;
    const paraGastos = $('cuenta-para-gastos').checked;
    const paraInversiones = $('cuenta-para-inversiones').checked;
    if (!paraGastos && !paraInversiones) return;
    // Si se cambia el saldo (o es una cuenta nueva), lo escrito es el nuevo saldo inicial, con fecha de hoy
    const existente = cuentaPorId(editandoCuenta);
    const independiente = usoDinero() === 'independiente';
    const eraIndependiente = esCuentaIndependiente(existente);
    // Volver a dinero general quita su grupo: sus movimientos vuelven a los grupos de su categoría
    if (eraIndependiente && !independiente) {
        const grupo = grupoDeCuenta(existente.id);
        const aviso = `¿Pasar "${nombre}" a dinero general?\n\nSe eliminará el grupo "${grupo ? grupo.nombre : existente.nombre}" y sus gastos volverán a los grupos de su categoría. Sus gastos e ingresos contarán en tus grupos, tu ahorro y tus límites.`;
        if (!confirm(aviso)) return;
    }
    let nuevaCreada = null;
    const conUso = c => {
        if (independiente) c.uso = 'independiente'; else delete c.uso;
        c.color = aspecto.color;
        c.tipo = independiente ? 'independiente' : aspecto.tipo === 'independiente' ? 'corriente' : aspecto.tipo;
        c.enPatrimonio = $('cuenta-en-patrimonio').checked;
        // Solo las de saldo independiente tienen tarjeta propia en Gastos
        if (independiente && !$('cuenta-tarjeta-gastos').checked) c.tarjetaGastos = false; else delete c.tarjetaGastos;
    };
    const teniaTarjeta = !!(existente && grupoDeCuenta(existente.id));
    if (existente) {
        existente.nombre = nombre;
        existente.paraGastos = paraGastos;
        existente.paraInversiones = paraInversiones;
        conUso(existente);
        if (Math.abs(redondear(saldo) - saldoActual(existente)) >= 0.005 || !tieneSaldoInicial(existente)) fijarSaldo(existente, saldo);
    } else {
        const nueva = { id: nuevoId(), nombre, paraGastos, paraInversiones };
        conUso(nueva);
        fijarSaldo(nueva, saldo);
        cuentas.push(nueva);
        nuevaCreada = nueva.id;
    }
    guardarTodo();
    cambiosDeCuentas();
    ayudas.cerrarModal(modalCuenta);
    renderizarResumen();
    const grupoNuevo = independiente && !eraIndependiente && $('cuenta-tarjeta-gastos').checked;
    const recuperada = independiente && eraIndependiente && !teniaTarjeta && !!grupoDeCuenta(existente.id);
    ayudas.mostrarToast(grupoNuevo ? `Cuenta guardada · grupo "${nombre}" creado` : recuperada ? 'Cuenta guardada · tarjeta de nuevo en Gastos'
        : eraIndependiente && !independiente ? 'Cuenta guardada · grupo eliminado' : 'Cuenta guardada');
    if (nuevaCreada) document.dispatchEvent(new CustomEvent('app:cuenta-creada', { detail: { id: nuevaCreada } }));
}

// Uso del dinero: general (por defecto) o saldo independiente (con su propio grupo)
function pintarUsoDinero(valor) {
    document.querySelectorAll('#cuenta-uso [data-valor]').forEach(b => {
        const activo = b.getAttribute('data-valor') === valor;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    $('cuenta-uso-ayuda').classList.toggle('oculto', valor !== 'independiente');
    $('cuenta-tarjeta-bloque').classList.toggle('oculto', valor !== 'independiente');
}

// Quitar la tarjeta de una cuenta independiente en Gastos (se vuelve a poner desde Editar cuenta). No toca la cuenta ni sus
// movimientos; al deshacer vuelve igual (color, límite y sitio).
export function quitarTarjetaCuenta(id) {
    const cuenta = cuentaPorId(id);
    if (!cuenta) return;
    const volverGrupo = copiaGrupoDeCuenta(id);
    cuenta.tarjetaGastos = false;
    guardarTodo();
    cambiosDeCuentas();
    renderizarResumen();
    ayudas.mostrarToast('Tarjeta eliminada · vuelve a ponerla desde Editar cuenta', {
        deshacer: () => {
            delete cuenta.tarjetaGastos;
            volverGrupo();
            guardarTodo();
            cambiosDeCuentas();
            renderizarResumen();
        }
    });
}

const usoDinero = () => (document.querySelector('#cuenta-uso [data-valor="independiente"]').classList.contains('activo') ? 'independiente' : 'general');

// Tras cambiar el uso, el nombre o la lista de cuentas: sus grupos al día y todo se vuelve a calcular
// (una recarga de una cuenta independiente no cuenta como nómina para los ciclos)
function cambiosDeCuentas() {
    sincronizarGruposDeCuentas();
    invalidarPeriodos();
    if (ayudas.alCambiarCuentas) ayudas.alCambiarCuentas();
}

// Al menos una de las dos opciones: si se apaga la última, se vuelve a encender la otra
function cambiarUsoCuenta(e) {
    const g = $('cuenta-para-gastos'), i = $('cuenta-para-inversiones');
    if (!g.checked && !i.checked) {
        (e.target === g ? i : g).checked = true;
        ayudas.mostrarToast('La cuenta tiene que aparecer en algún sitio', { arriba: true });
    }
}

// Últimos movimientos de la cuenta: gastos, ingresos, inversiones y traspasos (los más recientes primero)
let movimientosCuentaPintados = [];

function pintarMovimientosCuenta(cuenta) {
    const bloque = $('cuenta-movimientos-bloque');
    bloque.classList.toggle('oculto', !cuenta);
    if (!cuenta) return;
    const lista = [];
    obtenerMovimientos().forEach((m, indice) => {
        if (m && m.cuentaId === cuenta.id) lista.push({ fecha: m.fecha || '', indice, m });
    });
    traspasosDeCuenta(cuenta.id).forEach(t => lista.push({ fecha: t.fecha, traspaso: t }));
    lista.sort((x, y) => (y.fecha > x.fecha ? 1 : y.fecha < x.fecha ? -1 : 0));
    movimientosCuentaPintados = lista.slice(0, 15);
    if (!movimientosCuentaPintados.length) {
        $('cuenta-movimientos').innerHTML = '<p class="texto-ayuda">Aún no hay movimientos en esta cuenta.</p>';
        return;
    }
    $('cuenta-movimientos').innerHTML = movimientosCuentaPintados.map((x, i) => {
        const cuando = x.fecha ? etiquetaDia(x.fecha, true) : '';
        let icono, titulo, detalle, importe;
        if (x.traspaso) {
            const t = x.traspaso, sale = t.desde === cuenta.id;
            icono = '⇄';
            titulo = sale ? `a ${nombreCuenta(t.a)}` : `desde ${nombreCuenta(t.desde)}`;
            detalle = ['Traspaso', t.nota].filter(Boolean).join(' · ');
            importe = sale ? -t.importe : t.importe;
        } else {
            const m = x.m, ingreso = m.tipo === 'ingreso';
            icono = ingreso ? '+' : m.tipo === 'inversion' ? '↗' : '−';
            titulo = m.concepto || m.categoria || (m.tipo === 'inversion' ? 'Inversión' : ingreso ? 'Ingreso' : 'Gasto');
            detalle = [m.tipo === 'inversion' ? 'Inversión' : m.categoria !== titulo ? m.categoria : '', m.divididoId ? 'tu parte' : ''].filter(Boolean).join(' · ');
            importe = (ingreso ? 1 : -1) * numero(m.cantidad);
        }
        return `<button type="button" class="cuenta-mov${x.traspaso ? ' es-traspaso' : ''}" data-mov-cuenta="${i}">
            <span class="cuenta-mov-icono" aria-hidden="true">${icono}</span>
            <span class="r-fila-nombre"><b>${escaparHTML(titulo)}</b><small>${escaparHTML([cuando, detalle].filter(Boolean).join(' · '))}</small></span>
            <b class="cuenta-mov-importe${importe > 0 ? ' positivo' : ''}">${importe > 0 ? '+' : ''}${euros(importe)}</b>
        </button>`;
    }).join('');
}

function tocarMovimientoCuenta(e) {
    const boton = e.target.closest('[data-mov-cuenta]');
    const x = boton && movimientosCuentaPintados[Number(boton.getAttribute('data-mov-cuenta'))];
    if (!x) return;
    ayudas.cerrarModal(modalCuenta);
    if (x.traspaso) abrirTraspaso({ editandoId: x.traspaso.id });
    else ayudas.abrirFormularioGasto({ indice: x.indice });
}

// Cuenta donde se guarda el objetivo: botones con las cuentas (por defecto, la principal)
let cuentaObjetivoElegida = '';

function pintarCuentaObjetivo() {
    $('objetivo-cuenta-bloque').classList.toggle('oculto', !cuentas.length);
    $('objetivo-cuenta').innerHTML = cuentas.map(c => {
        const activa = c.id === cuentaObjetivoElegida;
        return `<button type="button" class="cuenta-tipo${activa ? ' activo' : ''}" data-cuenta-objetivo="${escaparHTML(c.id)}" aria-pressed="${activa}">${escaparHTML(c.nombre)}</button>`;
    }).join('');
    pintarAvisoObjetivo();
}

// Aviso si lo apartado en la cuenta elegida pasaría de su saldo
function pintarAvisoObjetivo() {
    const existente = objetivoPorId(editandoObjetivo);
    const escrito = leerImporte($('objetivo-ahorrado').value || 0) || 0;
    let cambio = escrito;
    if (existente && existente.cuentaId === cuentaObjetivoElegida) cambio -= Math.max(0, ahorradoDe(existente));
    // Si cambia de cuenta, su dinero pasa con él (traspaso): la cuenta nueva sube lo mismo que lo apartado
    const mueve = existente && existente.cuentaId && existente.cuentaId !== cuentaObjetivoElegida && cuentaPorId(existente.cuentaId);
    const texto = cuentaObjetivoElegida ? textoExceso([[cuentaObjetivoElegida, { objetivos: cambio, saldo: mueve ? Math.max(0, ahorradoDe(existente)) : 0 }]]) : '';
    $('objetivo-aviso').textContent = texto;
    $('objetivo-aviso').classList.toggle('oculto', !texto);
}

function abrirObjetivo(id = null) {
    editandoObjetivo = id;
    const objetivo = objetivoPorId(id);
    $('objetivo-nombre').value = objetivo ? objetivo.nombre : '';
    $('objetivo-meta').value = objetivo ? objetivo.meta : '';
    $('objetivo-ahorrado').value = objetivo ? ahorradoDe(objetivo) : '';
    const principal = cuentaPrincipal();
    cuentaObjetivoElegida = objetivo ? (cuentaPorId(objetivo.cuentaId) ? objetivo.cuentaId : '') : principal ? principal.id : '';
    pintarCuentaObjetivo();
    $('objetivo-fecha').value = objetivo && objetivo.fechaLimite ? objetivo.fechaLimite : '';
    $('titulo-modal-objetivo').textContent = objetivo ? 'Editar objetivo' : 'Nuevo objetivo';
    ayudas.abrirModal(modalObjetivo);
}

function guardarObjetivo(evento) {
    evento.preventDefault();
    const nombre = $('objetivo-nombre').value.trim();
    const meta = leerImporte($('objetivo-meta').value);
    const ahorrado = leerImporte($('objetivo-ahorrado').value || 0) || 0;
    if (!nombre || !(meta > 0)) return;
    const existente = objetivoPorId(editandoObjetivo);
    // "Ya ahorrado" es lo que hay ahora: lo gastado con el objetivo se suma para guardar lo aportado
    const gastado = existente ? redondear(numero(existente.ahorrado) - ahorradoDe(existente)) : 0;
    const datos = { nombre, meta, ahorrado: redondear(ahorrado + gastado), fechaLimite: $('objetivo-fecha').value || '', cuentaId: cuentaObjetivoElegida };
    // Cambiar de cuenta mueve su dinero: un traspaso de la cuenta de antes a la nueva (si las dos existen)
    let traspaso = null;
    if (existente && existente.cuentaId !== datos.cuentaId && cuentaPorId(existente.cuentaId) && cuentaPorId(datos.cuentaId)) {
        const dinero = Math.max(0, ahorradoDe(existente));
        if (dinero > 0.005) {
            const desde = cuentaPorId(existente.cuentaId), a = cuentaPorId(datos.cuentaId);
            if (!confirm(`¿Mover «${nombre}» a ${a.nombre}?\n\nSus ${euros(dinero)} pasarán de ${desde.nombre} a ${a.nombre} con un traspaso.`)) return;
            traspaso = anadirTraspaso({ desde: desde.id, a: a.id, importe: dinero, fecha: obtenerFechaHoy(), nota: `Objetivo ${nombre}` });
        }
    }
    if (existente) Object.assign(existente, datos); else objetivos.push({ id: nuevoId(), ...datos });
    guardarTodo();
    ayudas.cerrarModal(modalObjetivo);
    renderizarResumen();
    const cuenta = cuentaPorId(datos.cuentaId);
    const avisoExceso = textoExceso([[datos.cuentaId, {}]]);
    ayudas.mostrarToast(avisoExceso || (traspaso ? `Objetivo movido a ${cuenta.nombre}` : 'Objetivo guardado'));
    if (!existente && cuenta) avisarPista('objetivo', 1500);
}

// --- PANEL DE APORTAR / RETIRAR / EDITAR ---

let formAp = null; // { objetivoId, tipo, editandoId }

function opcionesCuentas(seleccionada) {
    const objetivo = formAp ? objetivoPorId(formAp.objetivoId) : null;
    const opciones = cuentas.map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}${objetivo && c.id === objetivo.cuentaId ? ' (la del objetivo)' : ''} · ${euros(saldoActual(c))}</option>`);
    opciones.push(`<option value="">${cuentas.length ? 'Ninguna (no cambia ningún saldo)' : 'Sin cuentas (añádelas en Resumen)'}</option>`);
    $('ap-cuenta').innerHTML = opciones.join('');
    $('ap-cuenta').value = cuentaPorId(seleccionada) ? seleccionada : cuentas.length && seleccionada === undefined ? cuentas[0].id : '';
}

function abrirAportar(objetivoId, opciones = {}) {
    const objetivo = objetivoPorId(objetivoId);
    if (!objetivo) return;
    const editando = opciones.editandoId ? aportaciones.find(a => a.id === opciones.editandoId) : null;
    formAp = { objetivoId, tipo: editando ? editando.tipo || 'aportacion' : opciones.tipo || 'aportacion', editandoId: editando ? editando.id : null };
    ponerImporte($('ap-cantidad'), editando ? String(redondear(numero(editando.importe))).replace('.', ',') : '');
    opcionesCuentas(editando ? editando.cuentaId : cuentaPorId(objetivo.cuentaId) ? objetivo.cuentaId : undefined);
    $('ap-fecha').value = editando ? editando.fecha : obtenerFechaHoy();
    $('ap-repetir').checked = false;
    pintarAportar();
    ayudas.abrirModal(modalAportar);
}

function cantidadAp() {
    return redondear(numeroImporte($('ap-cantidad').value));
}

function pintarAportar() {
    if (!formAp) return;
    const objetivo = objetivoPorId(formAp.objetivoId);
    if (!objetivo) return;
    const editando = formAp.editandoId ? aportaciones.find(a => a.id === formAp.editandoId) : null;
    const retirada = formAp.tipo === 'retirada';
    const cantidad = cantidadAp();

    $('ap-titulo').textContent = editando ? (retirada ? 'Editar retirada' : 'Editar aportación') : `${retirada ? 'Retirar de' : 'Aportar a'} ${objetivo.nombre}`;
    $('ap-etiqueta-cuenta').textContent = retirada ? 'A la cuenta' : 'Desde';
    $('ap-grupo-repetir').classList.toggle('oculto', !!editando || retirada);
    $('ap-cambiar-tipo').classList.toggle('oculto', !!editando);
    $('ap-cambiar-tipo').textContent = retirada ? 'Aportar dinero a este objetivo' : 'Retirar dinero de este objetivo';
    $('ap-eliminar').classList.toggle('oculto', !editando);
    $('ap-eliminar').textContent = retirada ? 'Eliminar retirada' : 'Eliminar aportación';

    // Lo que habrá en el objetivo después (al editar, sin contar la aportación que se está cambiando)
    let base = ahorradoDe(objetivo);
    if (editando && editando.objetivoId === objetivo.id) base -= signoAportacion(editando);
    pintarDetalleAportar(objetivo, editando, retirada, cantidad);
    const despues = redondear(base + (retirada ? -cantidad : cantidad));
    const meta = numero(objetivo.meta);
    $('ap-previa-texto').innerHTML = `${retirada ? 'Después de retirar' : 'Después de aportar'}: <b>${euros(Math.max(0, despues))}</b> de ${euros(meta)}`;
    $('ap-previa-barra').style.width = `${meta > 0 ? Math.max(0, Math.min(100, (despues / meta) * 100)) : 0}%`;

    const error = retirada && despues < -0.005 ? `No puedes retirar más de lo que hay en el objetivo (${euros(Math.max(0, base))}).` : '';
    $('ap-error').textContent = error;
    $('ap-error').classList.toggle('oculto', !error);
    $('ap-guardar').disabled = !(cantidad > 0) || !!error || !$('ap-fecha').value;
    $('ap-guardar').textContent = editando ? 'Guardar cambios'
        : cantidad > 0 ? `${retirada ? 'Retirar' : 'Aportar'} ${euros(cantidad)}` : retirada ? 'Retirar' : 'Aportar';
}

function guardarAportacion(evento) {
    evento.preventDefault();
    if (!formAp || $('ap-guardar').disabled) return;
    const objetivo = objetivoPorId(formAp.objetivoId);
    if (!objetivo) return;
    const anteriorAp = formAp.editandoId ? aportaciones.find(a => a.id === formAp.editandoId) : null;
    const datos = {
        objetivoId: objetivo.id, cuentaId: $('ap-cuenta').value,
        // La cuenta del objetivo al apuntarla (si luego se cambia el objetivo de cuenta, su dinero pasa con un traspaso)
        cuentaObjetivo: anteriorAp && typeof anteriorAp.cuentaObjetivo === 'string' ? anteriorAp.cuentaObjetivo : objetivo.cuentaId || '',
        importe: cantidadAp(), fecha: $('ap-fecha').value, tipo: formAp.tipo === 'retirada' ? 'retirada' : 'aportacion'
    };

    if (formAp.editandoId) {
        const anterior = aportaciones.find(a => a.id === formAp.editandoId);
        if (!anterior) return ayudas.cerrarModal(modalAportar);
        const cambia = anterior.importe !== datos.importe || anterior.cuentaId !== datos.cuentaId || anterior.fecha !== datos.fecha;
        const hayRecurrente = anterior.recurrenteId && obtenerRecurrentes().some(r => r.id === anterior.recurrenteId);
        if (cambia && hayRecurrente) return preguntarAlcance(alcance => editarAportacion(anterior, datos, alcance));
        return editarAportacion(anterior, datos, 'solo');
    }

    const nueva = { id: nuevoId(), ...datos };
    const repetir = $('ap-repetir').checked && datos.tipo === 'aportacion';
    if (repetir) {
        nueva.recurrenteId = crearRecurrente({
            ambito: 'objetivo', fecha: datos.fecha,
            datos: { objetivoId: datos.objetivoId, cuentaId: datos.cuentaId, importe: datos.importe, tipo: datos.tipo, nombre: objetivo.nombre }
        });
    }
    aplicarAportacion(nueva, 1);
    aportaciones.push(nueva);
    guardarTodo();
    formAp = null;
    ayudas.cerrarModal(modalAportar);
    renderizarResumen();
    const texto = datos.tipo === 'retirada' ? `${euros(datos.importe)} retirados de ${objetivo.nombre}` : `${euros(datos.importe)} añadidos a ${objetivo.nombre}${repetir ? ' · cada mes' : ''}`;
    ayudas.mostrarToast(texto, {
        deshacer: () => {
            const indice = aportaciones.indexOf(nueva);
            if (indice < 0) return;
            aplicarAportacion(nueva, -1);
            aportaciones.splice(indice, 1);
            if (nueva.recurrenteId) eliminarRecurrente(nueva.recurrenteId);
            guardarTodo();
            renderizarResumen();
        }
    });
}

// Qué pasa con el dinero (según la cuenta elegida y la del objetivo) y aviso si lo apartado pasaría del saldo
function pintarDetalleAportar(objetivo, editando, retirada, cantidad) {
    const destinoId = editando && typeof editando.cuentaObjetivo === 'string' ? editando.cuentaObjetivo : objetivo.cuentaId;
    const destino = cuentaPorId(destinoId);
    const otra = cuentaPorId($('ap-cuenta').value);
    let texto = '';
    if (destino && otra && otra.id === destino.id) texto = retirada ? `Vuelve a lo disponible de ${destino.nombre}. Su saldo no cambia.` : `Se aparta en ${destino.nombre}: baja lo disponible y su saldo no cambia.`;
    else if (destino && otra) texto = retirada ? `Traspaso de ${destino.nombre} a ${otra.nombre}.` : `Traspaso de ${otra.nombre} a ${destino.nombre}, donde está el objetivo.`;
    else if (destino) texto = retirada ? `Sale de ${destino.nombre}.` : `Entra en ${destino.nombre} como dinero nuevo.`;
    else if (otra) texto = retirada ? `Llega a ${otra.nombre}.` : `Sale de ${otra.nombre}.`;
    $('ap-detalle').textContent = texto;
    // Solo al apuntar una nueva (al editar ya cuenta la de antes)
    let aviso = '';
    if (!editando && cantidad > 0 && !retirada) {
        const cambios = [];
        if (destino) cambios.push([destino.id, { objetivos: cantidad, saldo: otra && otra.id === destino.id ? 0 : cantidad }]);
        if (otra && (!destino || otra.id !== destino.id)) cambios.push([otra.id, { saldo: -cantidad }]);
        aviso = textoExceso(cambios);
    }
    $('ap-aviso').textContent = aviso;
    $('ap-aviso').classList.toggle('oculto', !aviso);
}

// alcance: 'solo' (esta) o 'siguientes' (esta y las que vienen de la misma repetición después de ella)
function editarAportacion(anterior, datos, alcance) {
    aplicarAportacion(anterior, -1);
    const fechaAntes = anterior.fecha;
    Object.assign(anterior, datos);
    aplicarAportacion(anterior, 1);

    if (alcance === 'siguientes' && anterior.recurrenteId) {
        aportaciones.forEach(a => {
            if (a === anterior || a.recurrenteId !== anterior.recurrenteId || (a.fecha || '') <= fechaAntes) return;
            aplicarAportacion(a, -1);
            a.importe = datos.importe;
            a.cuentaId = datos.cuentaId;
            aplicarAportacion(a, 1);
        });
        const cambios = { datos: { importe: datos.importe, cuentaId: datos.cuentaId } };
        if (datos.fecha !== fechaAntes) cambios.dia = Number(datos.fecha.substring(8, 10));
        actualizarRecurrente(anterior.recurrenteId, cambios);
    }
    guardarTodo();
    formAp = null;
    ayudas.cerrarModal(modalAportar);
    renderizarResumen();
    ayudas.mostrarToast(alcance === 'siguientes' ? 'Aportaciones actualizadas' : anterior.tipo === 'retirada' ? 'Retirada actualizada' : 'Aportación actualizada');
}

function eliminarAportacion(id) {
    const a = aportaciones.find(x => x.id === id);
    if (!a) return false;
    const objetivo = objetivoPorId(a.objetivoId);
    const cuenta = cuentaPorId(a.cuentaId);
    const retirada = a.tipo === 'retirada';
    const destino = retirada ? (objetivo ? objetivo.nombre : 'el objetivo') : cuenta ? cuenta.nombre : null;
    const pregunta = `¿Eliminar esta ${retirada ? 'retirada' : 'aportación'} de ${euros(numero(a.importe))}?`
        + (destino ? ` El dinero volverá a ${destino}.` : objetivo ? ` Se descontará de ${objetivo.nombre}.` : '');
    if (!confirm(pregunta)) return false;
    const indice = aportaciones.indexOf(a);
    aplicarAportacion(a, -1);
    aportaciones.splice(indice, 1);
    guardarTodo();
    renderizarResumen();
    ayudas.mostrarToast(retirada ? 'Retirada eliminada' : 'Aportación eliminada', {
        deshacer: () => {
            aportaciones.splice(Math.min(indice, aportaciones.length), 0, a);
            aplicarAportacion(a, 1);
            guardarTodo();
            renderizarResumen();
        }
    });
    return true;
}

// --- "SOLO ESTA" O "ESTA Y LAS SIGUIENTES" ---

let alElegirAlcance = null;

function preguntarAlcance(callback) {
    alElegirAlcance = callback;
    ayudas.abrirModal(modalAlcance);
}

function elegirAlcance(alcance) {
    const callback = alElegirAlcance;
    alElegirAlcance = null;
    ayudas.cerrarModal(modalAlcance);
    if (callback && alcance) callback(alcance);
}

// --- HISTORIAL DE APORTACIONES ---

let historial = null; // { objetivoId } o { meses }
let filasHistorial = [];

function abrirHistorial(filtro) {
    historial = filtro;
    pintarHistorial();
    ayudas.abrirModal(modalAportaciones);
}

function pintarHistorial() {
    if (!historial) return;
    const objetivo = historial.objetivoId ? objetivoPorId(historial.objetivoId) : null;
    if (historial.objetivoId && !objetivo) { historial = null; ayudas.cerrarModal(modalAportaciones); return; }

    let lista;
    if (objetivo) {
        lista = aportaciones.filter(a => a.objetivoId === objetivo.id);
        $('hist-titulo').textContent = `Aportaciones a ${objetivo.nombre}`;
        const { meta, ahorrado, texto } = textoProgreso(objetivo);
        $('hist-subtitulo').textContent = texto;
        $('hist-barra').style.width = `${meta > 0 ? Math.max(0, Math.min(100, (ahorrado / meta) * 100)) : 0}%`;
    } else {
        const elegidos = new Set(historial.meses);
        lista = aportaciones.filter(a => elegidos.has(periodoDeFecha(a.fecha)) && objetivoPorId(a.objetivoId));
        $('hist-titulo').textContent = `Aportaciones ${historial.meses.length > 1 && seguidos(historial.meses) ? '' : 'de '}${periodoEnTexto(historial.meses)}`;
        $('hist-subtitulo').textContent = 'Toca una para corregirla';
    }
    $('hist-objetivo').classList.toggle('oculto', !objetivo);

    filasHistorial = ordenarAportaciones(lista);
    const contenedor = $('hist-lista');
    if (!filasHistorial.length) {
        contenedor.innerHTML = objetivo
            ? estadoVacio('Aún no has aportado nada a este objetivo. Cada aportación saldrá aquí y podrás corregirla.', 'Hacer la primera aportación', 'aportar')
            : '<div class="r-vacio"><p>No hubo aportaciones en este periodo.</p></div>';
        return;
    }
    const variosObjetivos = new Set(filasHistorial.map(a => a.objetivoId)).size > 1;
    contenedor.innerHTML = filasHistorial.map((a, i) => {
        const retirada = a.tipo === 'retirada';
        const cuenta = cuentaPorId(a.cuentaId);
        const origen = a.cuentaId ? (cuenta ? cuenta.nombre : 'Cuenta eliminada') : 'Sin cuenta';
        const detalles = [retirada ? `A ${origen}` : origen];
        if (variosObjetivos) detalles.push(objetivoPorId(a.objetivoId).nombre);
        const repetida = a.recurrenteId ? `<span class="r-repetida" title="Se repite cada mes">${ICONO.repetir}</span>` : '';
        return `
            <div class="mov" data-indice="${i}">
                <div class="mov-acciones"><button type="button" class="mov-accion mov-accion-eliminar" data-accion="eliminar" data-indice="${i}" tabindex="-1">${ICONO.eliminar}<span>Eliminar</span></button></div>
                <button type="button" class="mov-fila r-hist-fila">
                    <span class="r-hist-icono${retirada ? ' retirada' : ''}">${retirada ? ICONO.retirar : ICONO.bandera}</span>
                    <span class="mov-texto"><b>${fechaCorta(a.fecha)}${repetida}</b><small>${detalles.map(escaparHTML).join(' · ')}</small></span>
                    <b class="mov-importe">${retirada ? '−' : ''}${euros(numero(a.importe))}</b>
                </button>
            </div>`;
    }).join('');
    conectarFilasDeslizables(contenedor, {
        alTocar: i => { const a = filasHistorial[i]; if (a) abrirAportar(a.objetivoId, { editandoId: a.id }); },
        alAccion: (accion, i) => { const a = filasHistorial[i]; if (a && accion === 'eliminar') eliminarAportacion(a.id); }
    });
}

// --- CONEXIONES ---

function accionVacio(accion) {
    if (accion === 'cuenta') abrirCuenta();
    else if (accion === 'objetivo') abrirObjetivo();
    else if (accion === 'movimiento') ayudas.abrirFormularioGasto();
    else if (accion === 'fijo') {
        ayudas.abrirFormularioGasto({ repetir: true });
    } else if (accion === 'aportar' && historial && historial.objetivoId) abrirAportar(historial.objetivoId);
}

export function iniciarResumen(funcionesAyuda) {
    ayudas = funcionesAyuda;
    conectarCabecera();
    conectarEvolucion();
    // Al cambiar entre mes natural y ciclos de nómina: el periodo equivalente (gastos.js decide cuál)
    alCambiarPeriodos(antes => {
        seleccion = equivalentesDePeriodos(seleccion, antes, rangosSeleccion);
        if (!seleccion.length) seleccion = [periodoActual()];
        panel.abierto = false;
        renderizarResumen();
    });

    // Cuentas y objetivos
    $('btn-traspasar-cuentas').addEventListener('click', () => abrirTraspaso());
    document.addEventListener('app:crear-cuenta', e => abrirCuenta(null, e.detail && e.detail.tipo));
    $('cuenta-para-gastos').addEventListener('change', cambiarUsoCuenta);
    $('cuenta-para-inversiones').addEventListener('change', cambiarUsoCuenta);
    $('cuenta-uso').addEventListener('click', e => {
        const b = e.target.closest('[data-valor]');
        if (!b) return;
        const valor = b.getAttribute('data-valor');
        pintarUsoDinero(valor);
        // El tipo va a la par: Independiente con "Saldo independiente"
        if (valor === 'independiente' && aspecto.tipo !== 'independiente') elegirTipoCuenta('independiente');
        else if (valor === 'general' && aspecto.tipo === 'independiente') elegirTipoCuenta('corriente');
    });
    prepararAspectoCuenta();
    // Fila de cuentas: tocar una tarjeta abre Editar cuenta; la última, Añadir cuenta
    $('lista-cuentas').addEventListener('click', e => {
        const tarjeta = e.target.closest('[data-cuenta]');
        if (tarjeta) return abrirCuenta(tarjeta.getAttribute('data-cuenta'));
        if (e.target.closest('#btn-nueva-cuenta')) abrirCuenta();
    });
    // Patrimonio: tocarlo abre su evolución mes a mes
    $('r-patrimonio').addEventListener('click', abrirPatrimonio);
    $('r-patrimonio').addEventListener('keydown', e => {
        if (e.target === $('r-patrimonio') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrirPatrimonio(); }
    });
    $('patrimonio-detalle').addEventListener('click', e => {
        const b = e.target.closest('[data-pat-mes]');
        if (b) elegirMesEvolucion(Number(b.getAttribute('data-pat-mes')));
    });
    $('btn-cerrar-patrimonio').addEventListener('click', () => ayudas.cerrarModal(modalPatrimonio));
    $('cuenta-movimientos').addEventListener('click', tocarMovimientoCuenta);
    // Vuelve tras editar uno de sus movimientos o traspasos: saldo y lista al día, en el mismo sitio
    modalCuenta.addEventListener('ventana:vuelve', () => {
        const cuenta = cuentaPorId(editandoCuenta);
        if (!cuenta) return ayudas.cerrarModal(modalCuenta);
        $('cuenta-saldo').value = saldoActual(cuenta);
        pintarMovimientosCuenta(cuenta);
    });
    $('btn-nuevo-objetivo').addEventListener('click', () => abrirObjetivo());
    $('objetivo-cuenta').addEventListener('click', e => {
        const b = e.target.closest('[data-cuenta-objetivo]');
        if (b) { cuentaObjetivoElegida = b.getAttribute('data-cuenta-objetivo'); pintarCuentaObjetivo(); }
    });
    $('objetivo-ahorrado').addEventListener('input', pintarAvisoObjetivo);
    // Objetivos de antes puestos en la cuenta principal por duda: se avisa una vez, al abrir
    try {
        const informe = JSON.parse(sessionStorage.getItem('informeObjetivos') || 'null');
        sessionStorage.removeItem('informeObjetivos');
        if (informe && informe.nombres && informe.nombres.length) {
            setTimeout(() => ayudas.mostrarToast(`${informe.nombres.length === 1 ? 'Tu objetivo' : 'Tus objetivos'} ${enumerar(informe.nombres.map(n => `«${n}»`))} ${informe.nombres.length === 1 ? 'está' : 'están'} ahora en ${informe.cuenta}. Puedes cambiarlo en cada objetivo.`), 1200);
        }
    } catch (error) { /* sin acceso */ }
    $('formulario-cuenta').addEventListener('submit', guardarCuenta);
    $('formulario-objetivo').addEventListener('submit', guardarObjetivo);
    $('btn-cerrar-cuenta').addEventListener('click', () => ayudas.cerrarModal(modalCuenta));
    $('btn-cerrar-objetivo').addEventListener('click', () => ayudas.cerrarModal(modalObjetivo));
    $('btn-eliminar-cuenta').addEventListener('click', () => {
        const id = editandoCuenta;
        ayudas.cerrarModal(modalCuenta);
        eliminarElemento('cuenta', id);
    });
    $('lista-objetivos').addEventListener('click', e => {
        const aportar = e.target.closest('[data-aportar]');
        if (aportar) return abrirAportar(aportar.getAttribute('data-aportar'));
        const tarjeta = e.target.closest('[data-objetivo]');
        if (tarjeta) abrirHistorial({ objetivoId: tarjeta.getAttribute('data-objetivo') });
    });
    $('lista-objetivos').addEventListener('keydown', e => {
        const tarjeta = e.target.closest('[data-objetivo]');
        if (tarjeta && e.target === tarjeta && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            abrirHistorial({ objetivoId: tarjeta.getAttribute('data-objetivo') });
        }
    });
    $('r-aportes-periodo').addEventListener('click', () => abrirHistorial({ meses: [...seleccion] }));
    // En qué se ha ido: a Gastos (lista) en el mismo periodo, filtrado por el grupo tocado
    $('r-ver-gastos').addEventListener('click', () => ayudas.verGastos({ meses: [...seleccion] }));
    $('r-donde').addEventListener('click', e => {
        const fila = e.target.closest('[data-ver-grupo]');
        if (fila) ayudas.verGastos({ meses: [...seleccion], grupo: fila.getAttribute('data-ver-grupo') });
    });
    // Botones de los estados vacíos
    [$('seccion-resumen'), modalAportaciones].forEach(zona => zona.addEventListener('click', e => {
        const boton = e.target.closest('[data-vacio]');
        if (boton) accionVacio(boton.getAttribute('data-vacio'));
    }));

    // Panel de aportar
    $('formulario-aportar').addEventListener('submit', guardarAportacion);
    $('btn-cerrar-aportar').addEventListener('click', () => { formAp = null; ayudas.cerrarModal(modalAportar); });
    campoImporte($('ap-cantidad'), pintarAportar, { cerrarConIntro: false });
    ['input', 'change'].forEach(tipo => {
        $('ap-fecha').addEventListener(tipo, pintarAportar);
    });
    $('ap-cuenta').addEventListener('change', pintarAportar);
    document.querySelectorAll('[data-rapido]').forEach(b => b.addEventListener('click', () => {
        ponerImporte($('ap-cantidad'), b.getAttribute('data-rapido'));
        pintarAportar();
    }));
    $('ap-cambiar-tipo').addEventListener('click', () => {
        if (!formAp || formAp.editandoId) return;
        formAp.tipo = formAp.tipo === 'retirada' ? 'aportacion' : 'retirada';
        pintarAportar();
    });
    $('ap-eliminar').addEventListener('click', () => {
        if (!formAp || !formAp.editandoId) return;
        if (eliminarAportacion(formAp.editandoId)) { formAp = null; ayudas.cerrarModal(modalAportar); }
    });

    // Historial
    $('btn-cerrar-aportaciones').addEventListener('click', () => { historial = null; ayudas.cerrarModal(modalAportaciones); });
    $('hist-aportar').addEventListener('click', () => { if (historial && historial.objetivoId) abrirAportar(historial.objetivoId); });
    $('hist-editar-objetivo').addEventListener('click', () => { if (historial && historial.objetivoId) abrirObjetivo(historial.objetivoId); });
    $('hist-eliminar-objetivo').addEventListener('click', () => {
        if (!historial || !historial.objetivoId) return;
        const id = historial.objetivoId;
        historial = null;
        ayudas.cerrarModal(modalAportaciones);
        eliminarElemento('objetivo', id);
    });

    // Solo esta / esta y las siguientes
    $('alcance-solo').addEventListener('click', () => elegirAlcance('solo'));
    $('alcance-siguientes').addEventListener('click', () => elegirAlcance('siguientes'));
    $('btn-cerrar-alcance').addEventListener('click', () => elegirAlcance(null));

    // Tocar fuera de la ventana la cierra
    [modalCuenta, modalObjetivo, modalAportar, modalAportaciones, modalAlcance, modalPatrimonio].forEach(modal => modal.addEventListener('click', e => {
        if (e.target !== modal) return;
        const cerrar = modal.querySelector('.btn-cerrar');
        if (cerrar) cerrar.click(); else ayudas.cerrarModal(modal);
    }));
    renderizarResumen();
}
