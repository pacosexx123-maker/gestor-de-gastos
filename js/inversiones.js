import {
    obtenerFechaHoy, cargarInversionesDesdeMemoria, guardarInversionesEnMemoria,
    calcularTotalInversion, calcularResumenPorActivo, calcularPosiciones, claveActivo, tieneDetalleTitulos, esVenta,
    formatoNumero, formatoEuros, formatoPorcentaje, formatoDecimalVariable, escaparHTML as escaparTexto, leerImporte,
    sumarMeses, formatoFechaES, avisarPista
} from './utils.js?v=97';
import { agruparPorMes, ordenarPorFecha, Hoja, ref, nombreHojaMes, COLORES_GRAFICO, COLOR_OTROS } from './excel.js?v=97';
import { iniciarCarteras, carteraDeActivo, abrirModalCarteras, abrirEdicionCartera, obtenerCarteras, ponerActivoEnCartera, cambiarClaveEnCarteras } from './carteras.js?v=97';
import { pintarTarjetaPrincipal, pintarReparto, pintarEvolucion, pintarAportaciones, pintarColores, textoCambio, atributoColor } from './inversiones-vista.js?v=97';
import {
    iniciarValoraciones, abrirValorActual, valorActual, precioActual, cambiarClaveValoracion,
    rentabilidad, formatoRentabilidad, claseRentabilidad
} from './valoraciones.js?v=97';
import { leerDato, guardarDato } from './datos.js?v=97';
import { crearRecurrente, obtenerRecurrentes, actualizarRecurrente } from './recurrentes.js?v=97';
import { COLORES_GRUPO } from './grupos.js?v=97';
import { atajosFecha, chipsDesdeSelect } from './selectores.js?v=97';
import { conectarFilasDeslizables } from './filas-deslizables.js?v=97';
import { etiquetaDia, enRangoDeMeses, formatoEurosVisible, formatoImporte, modoDiscreto, IMPORTE_OCULTO } from './utils.js?v=97';
import {
    movimientoVinculado, prepararVinculo, quitarVinculo, sincronizarDesdeOperacion, cuentas as cuentasVinculo, cuentaPorId as cuentaVinculoPorId, cuentaPrincipal, totalOperacion
} from './vinculos-inversion.js?v=97';
import { iniciarCuentasInversion, pintarAvisoSinCuenta, opcionesCuenta, elegirCuenta, cuentasParaInversion, cuentaDeActivo } from './cuentas-inversion.js?v=97';
import { cuentaDeOperacion } from './patrimonio.js?v=97';

const ICONO_DESPLEGAR = '<svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>';
const SERIES_DISPONIBLES = 8;
const ICONO_ELIMINAR = '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';

const modalInversion = document.getElementById('modal-inversion');
const formularioInversion = document.getElementById('formulario-inversion');
const inputNombre = document.getElementById('inv-nombre');
const inputIsin = document.getElementById('inv-isin');
const selectTipo = document.getElementById('inv-tipo');
const inputCantidad = document.getElementById('inv-cantidad');
const inputPrecio = document.getElementById('inv-precio');
const inputFecha = document.getElementById('inv-fecha');
const pintarFecha = atajosFecha(inputFecha, document.getElementById('atajos-fecha-inversion'));
const displayTotalFormulario = document.getElementById('inv-total-formulario');
const listaInversionesTabla = document.getElementById('lista-inversiones');
const listaActivos = document.getElementById('lista-activos');
const datalistIsin = document.getElementById('lista-isin-activos');
const inputComision = document.getElementById('inv-comision');
const inputImporteFinal = document.getElementById('inv-importe-final');
const displayDesglose = document.getElementById('inv-desglose-formulario');
const errorComision = document.getElementById('inv-error-comision');
const resumenOperaciones = document.getElementById('resumen-operaciones');
const filtroNombre = document.getElementById('filtro-inv-nombre');
const filtroTipo = document.getElementById('filtro-inv-tipo');
const filtroOperacion = document.getElementById('filtro-inv-operacion');
// Botones en lugar de desplegables (los <select> ocultos guardan el valor)
const pintarTipoInversion = chipsDesdeSelect(selectTipo, document.getElementById('chips-inv-tipo'));
const pintoresFiltrosOperaciones = [
    chipsDesdeSelect(filtroOperacion, document.getElementById('chips-filtro-inv-operacion')),
    chipsDesdeSelect(filtroTipo, document.getElementById('chips-filtro-inv-tipo'))
];

function pintarFiltrosOperaciones() {
    pintoresFiltrosOperaciones.forEach(pintar => pintar());
    const activos = [filtroOperacion, filtroTipo].filter(select => select.value).length;
    const contador = document.getElementById('num-filtros-inv');
    contador.textContent = activos;
    contador.classList.toggle('oculto', activos === 0);
    document.getElementById('btn-quitar-filtros-inv').classList.toggle('oculto', activos === 0);
}
const inputImporteSolo = document.getElementById('inv-importe-solo');
const bloqueDetalle = document.getElementById('bloque-detalle-importe');
const bloqueSoloImporte = document.getElementById('bloque-solo-importe');
const checkPeriodica = document.getElementById('inv-recurrente');
const selectCuenta = document.getElementById('inv-cuenta');
let cuentaTocada = false; // si ya se ha elegido la cuenta a mano, escribir el activo no la cambia

let inversiones = cargarInversionesDesdeMemoria();
let historicoValor = leerDato('historicoValor'); // [{ fecha, invertido, valor }]: un punto por día en que se ve la cartera valorada
let indiceEditando = null;
let operacion = 'compra'; // 'compra' o 'venta'
let totalesCartera = { invertido: 0, valor: 0, realizado: 0 }; // para la pantalla de Resumen
let modoImporte = 'detalle'; // 'detalle' (títulos y precio) o 'total' (solo lo pagado)
let ultimoEditado = 'comision'; // 'comision' o 'final': el que escribió el usuario manda sobre el otro
let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, formatoFechaES, alCambiar (vienen de main.js)
let pendienteFormulario = null; // { importe, fecha, repartir, alGuardar } si se abre desde el dinero pendiente (pendiente-inversion.js)

export function escaparHTML(texto) {
    return escaparTexto(texto);
}

// Participaciones y precios pueden tener muchos decimales (p. ej. valor liquidativo de un fondo)
export function formatoDecimal(numero, maxDecimales) {
    return formatoDecimalVariable(numero, maxDecimales);
}

export function normalizarIsin(isin) {
    return String(isin || '').replace(/\s/g, '').toUpperCase();
}

export function obtenerInversiones() {
    return inversiones;
}

// Lo invertido ahora y lo que vale (los activos sin valorar cuentan por lo invertido)
export function obtenerTotalesCartera() {
    return totalesCartera;
}

export function obtenerHistoricoValor() {
    return historicoValor;
}

export function reemplazarHistoricoValor(lista) {
    historicoValor = Array.isArray(lista) ? lista : [];
    guardarDato('historicoValor', historicoValor);
}

// Quita inversiones por su posición (p. ej. aportaciones periódicas sustituidas por la orden real importada)
export function eliminarInversiones(indices) {
    const quitar = new Set(indices);
    inversiones = inversiones.filter((_, indice) => !quitar.has(indice));
    guardarInversionesEnMemoria(inversiones);
}

export function reemplazarInversiones(lista) {
    inversiones = lista;
    guardarInversionesEnMemoria(inversiones);
    renderizarInversiones();
}

export function anadirInversiones(lista) {
    inversiones.push(...lista);
    guardarInversionesEnMemoria(inversiones);
    renderizarInversiones();
}

// Busca un activo ya registrado (la aportación más reciente) por ISIN o por nombre
export function buscarActivo({ isin, nombre }) {
    const isinBuscado = normalizarIsin(isin);
    const nombreBuscado = String(nombre || '').trim().toLowerCase();
    const candidatos = ordenarPorFecha(inversiones).reverse();
    if (isinBuscado) return candidatos.find(inv => normalizarIsin(inv.isin) === isinBuscado) || null;
    if (nombreBuscado) return candidatos.find(inv => (inv.nombre || '').trim().toLowerCase() === nombreBuscado) || null;
    return null;
}

function fijarOperacion(nueva) {
    operacion = nueva;
    const venta = operacion === 'venta';
    document.querySelectorAll('#operacion-inversion button').forEach(btn => {
        const activo = btn.getAttribute('data-valor') === operacion;
        btn.classList.toggle('activo', activo);
        btn.setAttribute('aria-pressed', activo);
    });
    document.getElementById('etiqueta-precio-inversion').textContent = venta ? 'Precio de venta por título (€)' : 'Precio por título (€)';
    document.getElementById('etiqueta-final-inversion').textContent = venta ? 'Importe final recibido (€)' : 'Importe final pagado (€)';
    document.getElementById('etiqueta-solo-importe').textContent = venta ? 'Importe recibido (€) · vende toda la posición' : 'Importe total pagado (€)';
    document.getElementById('texto-total-formulario').textContent = venta ? 'Total recibido' : 'Total pagado';
    errorComision.textContent = venta ? 'El importe recibido no puede ser mayor que títulos × precio.' : 'El importe final no puede ser menor que títulos × precio.';
    document.getElementById('grupo-inv-recurrente').classList.toggle('oculto', venta || indiceEditando !== null || !!pendienteFormulario);
    pintarSalida();
    recalcularImportes();
}

function fijarModoImporte(modo) {
    modoImporte = modo;
    const soloTotal = modo === 'total';
    bloqueSoloImporte.classList.toggle('oculto', !soloTotal);
    bloqueDetalle.classList.toggle('oculto', soloTotal);
    inputImporteSolo.required = soloTotal;
    inputCantidad.required = !soloTotal;
    inputPrecio.required = !soloTotal;
    document.querySelectorAll('#modo-importe-inversion button').forEach(btn => {
        const activo = btn.getAttribute('data-valor') === modo;
        btn.classList.toggle('activo', activo);
        btn.setAttribute('aria-pressed', activo);
    });
    recalcularImportes();
}

function redondear(numero) {
    return Math.round(numero * 100) / 100;
}

// Comisión e importe final se calculan uno a partir del otro:
//   compra: importe final = títulos × precio + comisión   <->   comisión = importe final − títulos × precio
//   venta:  importe final = títulos × precio − comisión   <->   comisión = títulos × precio − importe final
function recalcularImportes(origen) {
    if (modoImporte === 'total') {
        const total = leerImporte(inputImporteSolo.value) || 0;
        errorComision.classList.add('oculto');
        displayTotalFormulario.textContent = formatoNumero(total);
        displayDesglose.textContent = 'Sin detalle de títulos ni precio';
        return { valor: 0, comision: 0, comisionNegativa: false };
    }
    if (origen === 'comision' || origen === 'final') ultimoEditado = origen;
    const cantidad = leerImporte(inputCantidad.value);
    const precio = leerImporte(inputPrecio.value);
    const hayValor = cantidad > 0 && precio > 0;
    const valor = hayValor ? cantidad * precio : 0;
    const signo = operacion === 'venta' ? -1 : 1;

    let comision;
    if (ultimoEditado === 'final' && inputImporteFinal.value !== '') {
        comision = signo * (leerImporte(inputImporteFinal.value) - valor);
        if (origen !== 'comision') inputComision.value = hayValor ? String(redondear(comision)) : '';
    } else {
        comision = leerImporte(inputComision.value || 0) || 0;
        if (origen !== 'final') inputImporteFinal.value = hayValor ? (valor + signo * comision).toFixed(2) : '';
    }

    const comisionNegativa = hayValor && comision < -0.005;
    errorComision.classList.toggle('oculto', !comisionNegativa);
    displayTotalFormulario.textContent = formatoNumero(valor + signo * comision);
    displayDesglose.textContent = `${formatoEurosVisible(valor)} en títulos ${operacion === 'venta' ? '−' : '+'} ${formatoEurosVisible(redondear(comision))} de comisión`; // formulario: siempre visible
    return { valor, comision: redondear(comision), comisionNegativa };
}

export function abrirFormularioInversion(opciones = {}) {
    formularioInversion.reset();
    cerrarListaNombre();
    mostrarDestino('');
    const indice = opciones.indice !== undefined ? opciones.indice : null;
    indiceEditando = indice;
    ultimoEditado = 'comision';
    pendienteFormulario = indice === null && opciones.pendiente ? opciones.pendiente : null;
    const origen = indice !== null ? inversiones[indice] : opciones.plantilla || null;

    if (origen) {
        const inv = origen;
        inputNombre.value = inv.nombre || '';
        inputIsin.value = inv.isin || '';
        selectTipo.value = inv.tipo || 'Fondo';
        inputCantidad.value = inv.cantidad || '';
        inputPrecio.value = inv.precio || '';
        inputComision.value = parseFloat(inv.comision || 0) > 0 ? inv.comision : '';
        if (!tieneDetalleTitulos(inv)) {
            inputCantidad.value = '';
            inputPrecio.value = '';
            inputImporteSolo.value = calcularTotalInversion(inv) || '';
        }
        // Al duplicar, la fecha es la de hoy
        inputFecha.value = indice !== null && inv.fecha ? inv.fecha : obtenerFechaHoy();
    } else {
        inputFecha.value = pendienteFormulario && pendienteFormulario.fecha ? pendienteFormulario.fecha : obtenerFechaHoy();
        if (pendienteFormulario) inputImporteSolo.value = pendienteFormulario.importe ? String(pendienteFormulario.importe) : '';
    }
    document.getElementById('titulo-form-inversion').textContent = indice !== null ? 'Editar operación' : opciones.plantilla ? 'Duplicar operación' : pendienteFormulario ? 'Nueva inversión' : 'Nueva operación';
    document.getElementById('btn-guardar-inversion').textContent = indice !== null ? 'Actualizar' : 'Guardar';
    // Importar del bróker solo al añadir una operación nueva (no al editar ni al duplicar)
    document.getElementById('bloque-importar-ordenes').classList.toggle('oculto', !!origen || !!pendienteFormulario);

    prepararCuenta(indice, origen);
    prepararSalida(indice !== null ? origen : null);
    fijarModoImporte((origen && !tieneDetalleTitulos(origen)) || pendienteFormulario ? 'total' : 'detalle');
    fijarOperacion(origen && esVenta(origen) ? 'venta' : 'compra');
    pintarFecha();
    pintarTipoInversion();
    ayudas.abrirModal(modalInversion);
}

function cerrarFormularioInversion() {
    indiceEditando = null;
    pendienteFormulario = null;
    ayudas.cerrarModal(modalInversion);
}

export function renderizarInversiones() {
    pintarAvisoSinCuenta();
    const posiciones = calcularPosiciones(inversiones);
    const resumen = posiciones.filter(p => !p.cerrada).sort((a, b) => b.total - a.total);
    const totalInvertido = resumen.reduce((acumulado, activo) => acumulado + activo.total, 0);
    const realizado = posiciones.reduce((suma, p) => suma + p.realizado, 0);
    const hayVentas = inversiones.some(esVenta);

    const grupos = construirGruposDistribucion(resumen, totalInvertido);

    // Lo que vale ahora (los activos sin valorar cuentan por lo invertido)
    let valorTotal = 0, sinValorar = 0;
    grupos.forEach(g => {
        if (g.valor === null) { valorTotal += g.total; sinValorar++; } else valorTotal += g.valor;
    });
    const rTotal = grupos.length > 0 && sinValorar < grupos.length ? rentabilidad(totalInvertido, valorTotal) : null;
    const compras = inversiones.filter(inv => !esVenta(inv)).length;
    const ventas = inversiones.length - compras;
    registrarHistorico(totalInvertido, rTotal ? valorTotal : null);
    totalesCartera = { invertido: totalInvertido, valor: rTotal ? valorTotal : totalInvertido, realizado };
    const puntos = serieEvolucion(totalInvertido, rTotal ? valorTotal : null);
    pintarTarjetaPrincipal({
        invertido: totalInvertido, valor: valorTotal, valorado: !!rTotal, realizado, hayVentas, compras, ventas, sinValorar, puntos
    });
    document.getElementById('inv-num-activos').textContent = resumen.length ? `${resumen.length} ${resumen.length === 1 ? 'activo' : 'activos'}` : '';

    renderizarDistribucion(resumen, totalInvertido, grupos);

    // Sugerencias de nombres e ISIN en el formulario
    prepararActivosFormulario(resumen, grupos);
    datalistIsin.innerHTML = resumen.filter(a => a.isin).map(a => `<option value="${escaparHTML(a.isin)}">${escaparHTML(a.nombre)}</option>`).join('');

    renderizarOperaciones();
    pintarEvolucion(document.getElementById('grafico-evolucion-cartera'), puntos, obtenerFechaHoy());
    pintarColores(document.getElementById('seccion-inversiones'));
    pintarAportaciones(inversiones.filter(inv => !esVenta(inv)).map(inv => ({ fecha: inv.fecha, nombre: inv.nombre, importe: calcularTotalInversion(inv) })), obtenerFechaHoy());
    // La ficha de un activo, abierta o debajo del formulario de una de sus operaciones
    if (ficha && !modalActivo.classList.contains('oculto')) pintarOperacionesFicha();
    if (ayudas.alCambiar) ayudas.alCambiar();
}

// --- EVOLUCIÓN DE LA CARTERA ---

// Guarda un punto al día con lo aportado y lo que vale la cartera (solo si hay algo valorado)
function registrarHistorico(invertido, valor) {
    if (valor === null) return;
    const hoy = obtenerFechaHoy();
    const punto = { fecha: hoy, invertido: Math.round(invertido * 100) / 100, valor: Math.round(valor * 100) / 100 };
    const ultimo = historicoValor[historicoValor.length - 1];
    if (ultimo && ultimo.fecha === hoy) {
        if (ultimo.invertido === punto.invertido && ultimo.valor === punto.valor) return;
        historicoValor[historicoValor.length - 1] = punto;
    } else {
        historicoValor.push(punto);
    }
    guardarDato('historicoValor', historicoValor);
}

// Lo aportado (coste de lo que se tiene) en cada fecha con operaciones y lo que valía cada día guardado, hasta hoy
// (las operaciones con fecha futura no se dibujan) y el punto de hoy
function serieEvolucion(invertidoHoy, valorHoy) {
    const hoy = obtenerFechaHoy();
    if (!inversiones.length) return [];
    const fechas = [...new Set([...inversiones.map(inv => inv.fecha).filter(Boolean), ...historicoValor.map(p => p.fecha)])]
        .filter(f => f < hoy).sort();
    const puntos = fechas.map(fecha => {
        const hasta = inversiones.filter(inv => (inv.fecha || '') <= fecha);
        const invertido = calcularPosiciones(hasta).reduce((suma, p) => suma + p.total, 0);
        const guardado = historicoValor.find(p => p.fecha === fecha);
        return { fecha, invertido, valor: guardado ? guardado.valor : null };
    });
    const hoyInvertido = calcularPosiciones(inversiones.filter(inv => (inv.fecha || '') <= hoy)).reduce((suma, p) => suma + p.total, 0);
    puntos.push({ fecha: hoy, invertido: hoyInvertido, valor: valorHoy !== null && Math.abs(hoyInvertido - invertidoHoy) < 0.005 ? valorHoy : null });
    return puntos;
}

// --- REPARTO Y LISTA DE ACTIVOS (las carteras cuentan como un solo elemento) ---

const carterasAbiertas = new Set();

function construirGruposDistribucion(resumen, total) {
    const grupos = [];
    const porCartera = new Map();
    resumen.forEach(activo => {
        const cartera = carteraDeActivo(activo.clave);
        if (!cartera) return grupos.push({ ...activo, esCartera: false });
        if (!porCartera.has(cartera.id)) {
            const grupo = { esCartera: true, id: cartera.id, clave: `cartera:${cartera.id}`, nombre: cartera.nombre, total: 0, hijos: [] };
            porCartera.set(cartera.id, grupo);
            grupos.push(grupo);
        }
        const grupo = porCartera.get(cartera.id);
        grupo.total += activo.total;
        grupo.hijos.push(activo);
    });

    // El color sigue a cada activo/cartera (por orden de su primera aportación), no a su posición
    const primeraFecha = {};
    inversiones.forEach(inv => {
        const clave = claveActivo(inv);
        if (!primeraFecha[clave] || (inv.fecha || '') < primeraFecha[clave]) primeraFecha[clave] = inv.fecha || '';
    });
    const fechaGrupo = g => g.esCartera
        ? g.hijos.map(h => primeraFecha[h.clave] || '').sort()[0] || ''
        : primeraFecha[g.clave] || '';
    [...grupos].sort((a, b) => fechaGrupo(a).localeCompare(fechaGrupo(b)) || a.clave.localeCompare(b.clave))
        .forEach((g, indice) => { g.color = indice < SERIES_DISPONIBLES ? `var(--serie-${indice + 1})` : 'var(--serie-otros)'; });
    // El color elegido en la ficha del activo manda (en una cartera, el de cada activo solo en su fila)
    grupos.forEach(g => {
        if (!g.esCartera) g.color = colorPropio(g.clave) || g.color;
        else g.hijos.forEach(h => { h.colorPropio = colorPropio(h.clave); });
    });

    grupos.forEach(g => {
        g.porcentaje = total > 0 ? (g.total / total) * 100 : 0;
        if (!g.esCartera) {
            g.valor = valorActual(g.clave, g.participaciones, g.total);
        } else {
            g.hijos.forEach(h => { h.valor = valorActual(h.clave, h.participaciones, h.total); });
            // Una cartera se valora entera o, si no, sumando sus activos (todos deben estar valorados)
            const valorCartera = valorActual(g.clave, 0, g.total);
            g.valor = valorCartera !== null ? valorCartera
                : g.hijos.every(h => h.valor !== null) ? g.hijos.reduce((suma, h) => suma + h.valor, 0) : null;
        }
    });
    return grupos.sort((a, b) => b.total - a.total);
}

// Mapa clave -> datos del activo para la ventana del valor actual
let activosValorables = {};

// La cuenta de unos activos: su nombre, "Sin cuenta" o "Varias cuentas"
function textoCuenta(claves) {
    const elegidas = new Set(claves);
    const cuentas = cuentasParaInversion();
    const ids = new Set(inversiones.filter(op => elegidas.has(claveActivo(op))).map(op => cuentaDeOperacion(op, cuentas)));
    if (ids.size > 1) return 'Varias cuentas';
    const cuenta = cuentas.find(c => c.id === [...ids][0]);
    return cuenta ? cuenta.nombre : 'Sin cuenta';
}

// Lo que vale y cuánto sube o baja; al tocarlo se pone o actualiza el valor actual
function botonValor(clave, coste, valor) {
    const r = rentabilidad(coste, valor);
    if (!r) return `<button type="button" class="inv-fila-valor sin-valor" data-clave="${escaparHTML(clave)}" title="Añadir el valor actual">
            <b>${formatoEuros(coste)}</b><small>+ Valor actual</small></button>`;
    return `<button type="button" class="inv-fila-valor rentabilidad-${claseRentabilidad(r)}" data-clave="${escaparHTML(clave)}" title="${formatoRentabilidad(r, true)} · tocar para actualizar el valor">
            <b>${formatoEuros(r.valor)}</b><small>${escaparHTML(textoCambio(r))}</small></button>`;
}


function filaActivo(activo, color, esHijo = false) {
    activosValorables[activo.clave] = { clave: activo.clave, nombre: activo.nombre, coste: activo.total, participaciones: activo.participaciones, esCartera: false };
    // Las órdenes importadas sin nombre usan el ISIN como nombre: se muestra "Sin nombre" para completarlo
    const sinNombre = !activo.nombre || activo.nombre === activo.isin;
    return `
        <div class="inv-fila ${esHijo ? 'inv-fila-hija' : ''}" ${esHijo ? '' : `data-fila-clave="${escaparHTML(activo.clave)}"`}>
            <button type="button" class="inv-fila-abrir" data-activo="${escaparHTML(activo.clave)}" title="Ver y editar">
                <span class="inv-fila-color" ${atributoColor(color)} aria-hidden="true"></span>
                <span class="inv-fila-texto">
                    <span class="inv-fila-nombre">
                        <b class="inv-fila-nombre-texto ${sinNombre ? 'sin-nombre' : ''}">${sinNombre ? 'Sin nombre' : escaparHTML(activo.nombre)}</b>
                    </span>
                    <small>${escaparHTML(textoCuenta([activo.clave]))} · aportado ${formatoEuros(activo.total)}</small>
                </span>
            </button>
            ${botonValor(activo.clave, activo.total, activo.valor)}
        </div>`;
}

function filaCartera(grupo) {
    activosValorables[grupo.clave] = { clave: grupo.clave, nombre: grupo.nombre, coste: grupo.total, participaciones: 0, esCartera: true };
    const abierta = carterasAbiertas.has(grupo.id);
    const hijos = [...grupo.hijos].sort((a, b) => b.total - a.total).map(h => filaActivo(h, h.colorPropio || grupo.color, true)).join('');
    const n = grupo.hijos.length;
    return `
        <div class="inv-fila-grupo fila-cartera ${abierta ? 'abierta' : ''}" data-cartera="${grupo.id}">
            <div class="inv-fila" data-fila-clave="${escaparHTML(grupo.clave)}" data-editar-cartera="${grupo.id}">
                <span class="inv-fila-color" ${atributoColor(grupo.color)} aria-hidden="true"></span>
                <div class="inv-fila-texto">
                    <div class="inv-fila-nombre">
                        <button type="button" class="btn-desplegar-cartera" data-cartera="${grupo.id}" aria-expanded="${abierta}" title="Ver los activos de la cartera">
                            <b class="inv-fila-nombre-texto">${escaparHTML(grupo.nombre)}</b>${ICONO_DESPLEGAR}
                        </button>
                    </div>
                    <small>Cartera de ${n} ${n === 1 ? 'activo' : 'activos'} · ${escaparHTML(textoCuenta(grupo.hijos.map(h => h.clave)))} · aportado ${formatoEuros(grupo.total)}</small>
                </div>
                ${botonValor(grupo.clave, grupo.total, grupo.valor)}
            </div>
            <div class="cartera-hijos ${abierta ? '' : 'oculto'}">${hijos}</div>
        </div>`;
}

// Al tocar un bloque del reparto: su fila en la lista, a la vista y destacada un momento
function irAActivo(clave) {
    const fila = [...listaActivos.querySelectorAll('[data-fila-clave]')].find(f => f.getAttribute('data-fila-clave') === clave);
    if (!fila) return;
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    fila.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'center' });
    fila.classList.remove('destacada');
    void fila.offsetWidth;
    fila.classList.add('destacada');
    setTimeout(() => fila.classList.remove('destacada'), 1800);
}

// --- DESPLEGABLE DE MIS ACTIVOS EN EL NOMBRE (formulario de la operación) ---
// La flecha del campo abre la lista de los activos que se tienen, por cartera, con su color, nombre e ISIN. Al
// escribir se filtra; al elegir uno se rellenan nombre, ISIN, tipo y cuenta (y la operación se suma a ese activo,
// también en su cartera). Es una lista de la app, dentro de la ventana (no la del navegador), y se ajusta a lo que
// queda visible encima del teclado.

const listaNombre = document.getElementById('inv-nombre-lista');
const botonListaNombre = document.getElementById('btn-lista-activos');
const destinoActivo = document.getElementById('inv-activo-destino');
let activosFormulario = []; // [{ clave, nombre, isin, cartera, color }] de los activos abiertos

function prepararActivosFormulario(resumen, grupos) {
    const colores = {};
    grupos.forEach(g => {
        if (!g.esCartera) colores[g.clave] = g.color;
        else g.hijos.forEach(h => { colores[h.clave] = h.colorPropio || g.color; });
    });
    activosFormulario = resumen.map(a => {
        const cartera = carteraDeActivo(a.clave);
        const sinNombre = !a.nombre || a.nombre === a.isin;
        return { clave: a.clave, nombre: sinNombre ? '' : a.nombre, isin: a.isin || '', cartera: cartera ? cartera.nombre : '', color: colores[a.clave] };
    }).sort((a, b) => (!a.cartera - !b.cartera) || a.cartera.localeCompare(b.cartera) || (a.nombre || a.isin).localeCompare(b.nombre || b.isin)); // «Sin cartera» al final
}

const listaAbierta = () => !listaNombre.classList.contains('oculto');

function cerrarListaNombre() {
    listaNombre.classList.add('oculto');
    inputNombre.setAttribute('aria-expanded', 'false');
    botonListaNombre.setAttribute('aria-expanded', 'false');
}

function abrirListaNombre(filtrar) {
    const texto = filtrar ? inputNombre.value.trim() : '';
    const buscado = texto.toLowerCase();
    const visibles = activosFormulario.filter(a => !buscado || a.nombre.toLowerCase().includes(buscado) || a.isin.toLowerCase().includes(buscado));
    const exacto = activosFormulario.some(a => a.nombre.toLowerCase() === buscado || a.isin.toLowerCase() === buscado);
    if (!visibles.length && (!texto || exacto)) { cerrarListaNombre(); return; }
    const hayCarteras = activosFormulario.some(a => a.cartera);
    let grupo = null, html = '';
    visibles.forEach(a => {
        if (hayCarteras && a.cartera !== grupo) {
            grupo = a.cartera;
            html += `<div class="lista-activos-grupo" role="presentation">${escaparHTML(a.cartera || 'Sin cartera')}</div>`;
        }
        html += `<button type="button" class="lista-activos-opcion" role="option" aria-selected="false" data-clave="${escaparHTML(a.clave)}">
            <span class="inv-fila-color" ${atributoColor(a.color)} aria-hidden="true"></span>
            <span class="lista-activos-texto"><b class="${a.nombre ? '' : 'sin-nombre'}">${escaparHTML(a.nombre || 'Sin nombre')}</b>${a.isin ? `<small class="texto-isin">${escaparHTML(a.isin)}</small>` : ''}</span>
        </button>`;
    });
    if (texto && !exacto) html += `<button type="button" class="lista-activos-opcion lista-activos-crear" role="option" aria-selected="false" data-crear="1">
            <span class="lista-activos-mas" aria-hidden="true">+</span><span class="lista-activos-texto"><b>Crear «${escaparHTML(texto)}» como activo nuevo</b></span>
        </button>`;
    listaNombre.innerHTML = html;
    pintarColores(listaNombre);
    listaNombre.classList.remove('oculto');
    inputNombre.setAttribute('aria-expanded', 'true');
    botonListaNombre.setAttribute('aria-expanded', 'true');
    ajustarListaNombre();
}

// Que la lista quepa en lo que se ve (con el teclado abierto, encima de él)
function ajustarListaNombre() {
    if (!listaAbierta()) return;
    const vv = window.visualViewport;
    const alto = vv ? vv.height + vv.offsetTop : window.innerHeight;
    const campo = inputNombre.getBoundingClientRect();
    if (campo.bottom + 160 > alto) inputNombre.scrollIntoView({ block: 'start' });
    const debajo = alto - inputNombre.getBoundingClientRect().bottom - 16;
    listaNombre.style.maxHeight = `${Math.max(150, Math.min(320, debajo))}px`;
}

function mostrarDestino(texto) {
    destinoActivo.textContent = texto || '';
    destinoActivo.classList.toggle('oculto', !texto);
}

function elegirActivoDeLista(clave) {
    const ops = inversiones.filter(op => claveActivo(op) === clave);
    const ultima = ordenarPorFecha(ops).reverse()[0];
    if (!ultima) return;
    const activo = activosFormulario.find(a => a.clave === clave) || {};
    inputNombre.value = ultima.nombre || ultima.isin || '';
    inputIsin.value = ultima.isin || '';
    selectTipo.value = ultima.tipo || 'Fondo';
    pintarTipoInversion();
    const cuenta = cuentaDeActivo(clave);
    if (cuenta) { elegirCuenta(selectCuenta, cuenta); cuentaTocada = true; }
    cerrarListaNombre();
    mostrarDestino(`Se suma a este activo${activo.cartera ? ` · cartera ${activo.cartera}` : ''}`);
}

function crearActivoDeLista() {
    // Es otro activo: el ISIN que se hubiera rellenado de uno existente no vale
    if (buscarActivo({ isin: inputIsin.value })) inputIsin.value = '';
    cerrarListaNombre();
    mostrarDestino('Activo nuevo');
}

function iniciarListaNombre() {
    botonListaNombre.addEventListener('click', () => { if (listaAbierta()) cerrarListaNombre(); else abrirListaNombre(false); });
    inputNombre.addEventListener('input', () => {
        mostrarDestino('');
        if (inputNombre.value.trim()) abrirListaNombre(true); else cerrarListaNombre();
    });
    inputNombre.addEventListener('keydown', e => { if (e.key === 'Escape' && listaAbierta()) { e.stopPropagation(); cerrarListaNombre(); } });
    listaNombre.addEventListener('click', e => {
        const op = e.target.closest('.lista-activos-opcion');
        if (!op) return;
        if (op.hasAttribute('data-crear')) crearActivoDeLista(); else elegirActivoDeLista(op.getAttribute('data-clave'));
    });
    // Tocar fuera del campo y de la lista la cierra
    document.addEventListener('pointerdown', e => {
        if (listaAbierta() && !e.target.closest('.campo-activo, #inv-nombre-lista')) cerrarListaNombre();
    });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', ajustarListaNombre);
}

// --- FICHA DE UN ACTIVO ---
// Al tocar (o mantener pulsada) su fila: nombre, ISIN, color, tipo, cuenta y cartera; debajo, sus operaciones y
// Eliminar. Todo se guarda en sus operaciones (el color, en 'color' de cada una), así va en la copia de seguridad.

const modalActivo = document.getElementById('modal-activo');
const inputNombreActivo = document.getElementById('activo-nombre');
const inputIsinActivo = document.getElementById('activo-isin');
const errorIsinActivo = document.getElementById('activo-error-isin');
const selectTipoActivo = document.getElementById('activo-tipo');
const selectCuentaActivo = document.getElementById('activo-cuenta');
const selectCarteraActivo = document.getElementById('activo-cartera');
const pintarTipoActivo = chipsDesdeSelect(selectTipoActivo, document.getElementById('chips-activo-tipo'));
const pintarCuentaActivo = chipsDesdeSelect(selectCuentaActivo, document.getElementById('chips-activo-cuenta'));
const pintarCarteraActivo = chipsDesdeSelect(selectCarteraActivo, document.getElementById('chips-activo-cartera'));
let ficha = null; // { clave, color, cuenta, cartera, isin } mientras está abierta (los valores al abrirla)

// El color elegido para un activo: el de su operación más reciente que lo tenga
function colorPropio(clave) {
    let elegido = null, fecha = '';
    inversiones.forEach(op => {
        if (claveActivo(op) === clave && /^#[0-9a-f]{6}$/i.test(op.color || '') && (op.fecha || '') >= fecha) { elegido = op.color; fecha = op.fecha || ''; }
    });
    return elegido;
}

// ISIN: 2 letras de país, 9 letras o números y un dígito de control (algoritmo de Luhn sobre las letras pasadas a números)
export function isinValido(isin) {
    if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(isin)) return false;
    const digitos = isin.split('').map(c => (/[A-Z]/.test(c) ? String(c.charCodeAt(0) - 55) : c)).join('');
    let suma = 0;
    for (let i = digitos.length - 1, doble = false; i >= 0; i--, doble = !doble) {
        let d = Number(digitos[i]);
        if (doble) { d *= 2; if (d > 9) d -= 9; }
        suma += d;
    }
    return suma % 10 === 0;
}

const operacionesDe = clave => inversiones.map((inv, indice) => ({ inv, indice })).filter(({ inv }) => claveActivo(inv) === clave);

function pintarColoresFicha() {
    document.getElementById('activo-colores').innerHTML = COLORES_GRUPO.map((c, i) => {
        const activo = c === ficha.color;
        return `<button type="button" class="grupo-color-opcion${activo ? ' activo' : ''}" data-activo-color="${c}" style="--color:${c}" role="radio" aria-checked="${activo}" aria-label="Color ${i + 1}"></button>`;
    }).join('');
}

// Lo que cambia con las operaciones (también al volver de editar una): el resumen y la lista de operaciones
function pintarOperacionesFicha() {
    const ops = operacionesDe(ficha.clave);
    if (!ops.length) { ficha = null; ayudas.cerrarModal(modalActivo); return; }
    const posicion = calcularPosiciones(inversiones).find(p => p.clave === ficha.clave);
    document.getElementById('activo-resumen').textContent = posicion && !posicion.cerrada
        ? `Aportado ${formatoEurosVisible(posicion.total)}` : 'Posición cerrada';
    document.getElementById('activo-num-operaciones').textContent = `${ops.length} ${ops.length === 1 ? 'operación' : 'operaciones'}`;
    const realizadoPorIndice = {};
    calcularPosiciones(inversiones, realizadoPorIndice);
    const lista = document.getElementById('activo-operaciones');
    lista.innerHTML = ops.sort((a, b) => (b.inv.fecha || '').localeCompare(a.inv.fecha || '') || b.indice - a.indice)
        .map(({ inv, indice }) => `<div class="activo-op-dia"><small class="activo-op-fecha">${escaparHTML(formatoFechaES(inv.fecha || ''))}</small>${filaOperacion(inv, indice, realizadoPorIndice[indice])}</div>`).join('');
    conectarFilasDeslizables(lista, {
        alTocar: indice => { ayudas.cerrarModal(modalActivo); abrirFormularioInversion({ indice }); },
        alAccion: (accion, indice) => { if (accion === 'eliminar') eliminarOperacion(indice); }
    });
}

export function abrirFichaActivo(clave) {
    const ops = operacionesDe(clave);
    if (!ops.length) return;
    const ultima = [...ops].sort((a, b) => (b.inv.fecha || '').localeCompare(a.inv.fecha || ''))[0].inv;
    const sinNombre = !ultima.nombre || ultima.nombre === ultima.isin;
    const cartera = carteraDeActivo(clave);
    ficha = { clave, color: colorPropio(clave), cuenta: cuentaDeActivo(clave), cartera: cartera ? cartera.id : '', isin: normalizarIsin(ultima.isin) };
    document.getElementById('activo-titulo').textContent = sinNombre ? 'Sin nombre' : ultima.nombre;
    inputNombreActivo.value = sinNombre ? '' : ultima.nombre;
    inputIsinActivo.value = ficha.isin;
    errorIsinActivo.classList.add('oculto');
    inputIsinActivo.removeAttribute('aria-invalid');
    selectTipoActivo.value = ['Fondo', 'Acción', 'ETF', 'Otro'].includes(ultima.tipo) ? ultima.tipo : 'Otro';
    pintarTipoActivo();
    const hayCuentas = cuentasParaInversion().length > 0;
    document.getElementById('grupo-activo-cuenta').classList.toggle('oculto', !hayCuentas);
    selectCuentaActivo.innerHTML = opcionesCuenta();
    elegirCuenta(selectCuentaActivo, ficha.cuenta);
    ficha.cuenta = selectCuentaActivo.value;
    pintarCuentaActivo();
    const carteras = obtenerCarteras();
    document.getElementById('grupo-activo-cartera').classList.toggle('oculto', !carteras.length);
    selectCarteraActivo.innerHTML = carteras.map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`).join('') + '<option value="">Ninguna</option>';
    selectCarteraActivo.value = ficha.cartera;
    pintarCarteraActivo();
    pintarColoresFicha();
    pintarOperacionesFicha();
    ayudas.abrirModal(modalActivo);
}

function errorIsin(texto) {
    errorIsinActivo.textContent = texto;
    errorIsinActivo.classList.remove('oculto');
    inputIsinActivo.setAttribute('aria-invalid', 'true');
    inputIsinActivo.focus();
}

function guardarFicha() {
    if (!ficha) return;
    const nombre = inputNombreActivo.value.trim();
    const isin = normalizarIsin(inputIsinActivo.value);
    if (isin && isin !== ficha.isin && !isinValido(isin)) {
        return errorIsin(isin.length !== 12
            ? `El ISIN tiene 12 caracteres (este tiene ${isin.length}). Ej. LU1598720172.`
            : 'Ese ISIN no es válido: revisa que esté bien copiado (2 letras de país, 9 letras o números y un dígito de control).');
    }
    const vieja = ficha.clave;
    const ops = operacionesDe(vieja).map(o => o.inv);
    const ultima = ops[ops.length - 1];
    const nombreFinal = nombre || (ultima.nombre !== ultima.isin ? ultima.nombre : '') || '';
    const nueva = claveActivo({ isin, nombre: nombreFinal });
    // Si con el cambio pasara a ser otro activo que ya tienes, se juntarían: no se permite
    if (nueva !== vieja && inversiones.some(op => claveActivo(op) === nueva)) {
        if (isin && isin !== ficha.isin) return errorIsin('Ya tienes otro activo con ese ISIN.');
        alert('Ya tienes otro activo con ese nombre. Ponle un nombre distinto o su ISIN.');
        return inputNombreActivo.focus();
    }
    const cuentaNueva = selectCuentaActivo.value;
    const cambiaCuenta = cuentasParaInversion().length > 0 && cuentaNueva !== ficha.cuenta;
    ops.forEach(op => {
        if (nombreFinal) op.nombre = nombreFinal;
        if (isin) op.isin = isin; else delete op.isin;
        op.tipo = selectTipoActivo.value;
        if (ficha.color) op.color = ficha.color; else delete op.color;
        if (cambiaCuenta) { if (cuentaNueva) op.cuentaId = cuentaNueva; else delete op.cuentaId; }
        if (movimientoVinculado(op)) sincronizarDesdeOperacion(op);
    });
    if (nueva !== vieja) {
        cambiarClaveValoracion(vieja, nueva);
        cambiarClaveEnCarteras(vieja, nueva);
    }
    // Las aportaciones periódicas siguen siendo de este activo
    obtenerRecurrentes().filter(r => r.ambito === 'inversion' && r.datos && claveActivo(r.datos) === vieja).forEach(r => {
        const datos = { nombre: nombreFinal || r.datos.nombre, tipo: selectTipoActivo.value };
        if (isin) datos.isin = isin;
        actualizarRecurrente(r.id, { datos });
        if (!isin) { delete r.datos.isin; actualizarRecurrente(r.id, {}); }
    });
    if (selectCarteraActivo.value !== ficha.cartera) ponerActivoEnCartera(nueva, selectCarteraActivo.value);
    guardarInversionesEnMemoria(inversiones);
    ficha = null;
    ayudas.cerrarModal(modalActivo);
    renderizarInversiones();
    avisarVinculos();
    ayudas.mostrarToast('Activo actualizado');
}

// Eliminar el activo: todas sus operaciones (con deshacer)
function eliminarActivo() {
    if (!ficha) return;
    const ops = operacionesDe(ficha.clave);
    const nombre = document.getElementById('activo-titulo').textContent;
    if (!confirm(`¿Eliminar "${nombre}" y ${ops.length === 1 ? 'su operación' : `sus ${ops.length} operaciones`}?`)) return;
    const vinculadas = ops.filter(({ inv }) => movimientoVinculado(inv));
    const borrar = vinculadas.length > 0 && confirm(`${vinculadas.length === 1 ? 'Una operación cuenta' : `${vinculadas.length} operaciones cuentan`} como salida en Gastos.

¿Eliminar también ${vinculadas.length === 1 ? 'ese movimiento' : 'esos movimientos'}?

Aceptar: se eliminan.
Cancelar: se quedan en Gastos, como dinero pendiente de asignar.`);
    const antes = inversiones.slice();
    const quitar = new Set(ops.map(o => o.indice));
    inversiones = inversiones.filter((_, i) => !quitar.has(i));
    const movimientos = borrar ? vinculadas.map(({ inv }) => quitarVinculo({ ...inv }, { borrarMovimiento: true })).filter(Boolean) : [];
    guardarInversionesEnMemoria(inversiones);
    ficha = null;
    ayudas.cerrarModal(modalActivo);
    renderizarInversiones();
    avisarVinculos();
    ayudas.mostrarToast(`${nombre} eliminado`, {
        deshacer: () => {
            inversiones = antes;
            guardarInversionesEnMemoria(inversiones);
            if (movimientos.length && ayudas.anadirMovimientos) ayudas.anadirMovimientos(movimientos);
            renderizarInversiones();
            avisarVinculos();
        }
    });
}

// Tocar o mantener pulsada la fila de un activo abre su ficha (la de una cartera, su edición); el valor, aparte
function conectarFilasActivos() {
    let temporizador = null, inicio = null, abiertaPorPulsacion = false;
    const destino = el => el.closest('.inv-fila-valor, .btn-desplegar-cartera') ? null : el.closest('.inv-fila-abrir, [data-editar-cartera]');
    const abrir = el => {
        if (el.hasAttribute('data-activo')) abrirFichaActivo(el.getAttribute('data-activo'));
        else abrirEdicionCartera(el.getAttribute('data-editar-cartera'));
    };
    const cancelar = () => { clearTimeout(temporizador); temporizador = null; };
    // Con el dedo llegan eventos táctiles y de puntero (según el navegador, unos u otros o los dos): cualquiera vale
    const empezar = (e, x, y) => {
        const el = destino(e.target);
        abiertaPorPulsacion = false;
        cancelar();
        if (!el) return;
        inicio = { x, y };
        temporizador = setTimeout(() => { temporizador = null; abiertaPorPulsacion = true; abrir(el); }, 500);
    };
    const mover = (x, y) => { if (temporizador && inicio && Math.hypot(x - inicio.x, y - inicio.y) > 10) cancelar(); };
    listaActivos.addEventListener('touchstart', e => { const t = e.touches[0]; if (t) empezar(e, t.clientX, t.clientY); }, { passive: true });
    listaActivos.addEventListener('pointerdown', e => { if (!temporizador) empezar(e, e.clientX, e.clientY); });
    listaActivos.addEventListener('touchmove', e => { const t = e.touches[0]; if (t) mover(t.clientX, t.clientY); }, { passive: true });
    listaActivos.addEventListener('pointermove', e => mover(e.clientX, e.clientY));
    ['touchend', 'touchcancel', 'pointerup', 'pointercancel'].forEach(tipo => listaActivos.addEventListener(tipo, cancelar));
    listaActivos.addEventListener('contextmenu', e => { if (destino(e.target)) e.preventDefault(); });
    listaActivos.addEventListener('click', e => {
        const el = destino(e.target);
        if (!el) return;
        if (abiertaPorPulsacion) { abiertaPorPulsacion = false; return; } // ya se abrió al mantenerla pulsada
        abrir(el);
    });
}

function iniciarFichaActivo() {
    conectarFilasActivos();
    document.getElementById('formulario-activo').addEventListener('submit', e => { e.preventDefault(); guardarFicha(); });
    document.getElementById('btn-eliminar-activo').addEventListener('click', eliminarActivo);
    document.getElementById('btn-cerrar-activo').addEventListener('click', () => { ficha = null; ayudas.cerrarModal(modalActivo); });
    modalActivo.addEventListener('click', e => { if (e.target === modalActivo) { ficha = null; ayudas.cerrarModal(modalActivo); } });
    document.getElementById('activo-colores').addEventListener('click', e => {
        const b = e.target.closest('[data-activo-color]');
        if (!b || !ficha) return;
        const c = b.getAttribute('data-activo-color');
        ficha.color = ficha.color === c ? null : c; // tocar el elegido lo quita (vuelve al color automático)
        pintarColoresFicha();
    });
    inputIsinActivo.addEventListener('input', () => {
        const posicion = inputIsinActivo.selectionStart;
        inputIsinActivo.value = normalizarIsin(inputIsinActivo.value);
        inputIsinActivo.setSelectionRange(posicion, posicion);
        errorIsinActivo.classList.add('oculto');
        inputIsinActivo.removeAttribute('aria-invalid');
    });
}

function renderizarDistribucion(resumen, total, grupos) {
    document.getElementById('btn-gestionar-carteras').classList.toggle('oculto', resumen.length === 0);
    const reparto = document.getElementById('inv-reparto');
    document.getElementById('inv-reparto-tarjeta').classList.toggle('vacia', resumen.length === 0);

    if (resumen.length === 0) {
        reparto.innerHTML = '<p class="estado-vacio">Aún no has añadido ninguna inversión. Pulsa + para empezar.</p>';
        listaActivos.innerHTML = '';
        listaActivos.closest('.inv-tarjeta').classList.add('oculto');
        return;
    }
    listaActivos.closest('.inv-tarjeta').classList.remove('oculto');
    // Que se pueden tocar los bloques no se ve a simple vista: una pista la primera vez (después de la del dinero
    // pendiente, si lo hay)
    if (pintarReparto(reparto, grupos, irAActivo) > 1 && document.getElementById('inv-pendiente').classList.contains('oculto')) avisarPista('reparto', 1500);

    activosValorables = {};
    listaActivos.innerHTML = grupos.map(g => g.esCartera ? filaCartera(g) : filaActivo(g, g.color)).join('');

    listaActivos.querySelectorAll('.inv-fila-valor').forEach(btn => {
        btn.addEventListener('click', () => abrirValorActual(activosValorables[btn.getAttribute('data-clave')]));
    });

    listaActivos.querySelectorAll('.btn-desplegar-cartera').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-cartera');
            if (carterasAbiertas.has(id)) carterasAbiertas.delete(id); else carterasAbiertas.add(id);
            const abierta = carterasAbiertas.has(id);
            const fila = btn.closest('.fila-cartera');
            fila.classList.toggle('abierta', abierta);
            fila.querySelector('.cartera-hijos').classList.toggle('oculto', !abierta);
            btn.setAttribute('aria-expanded', abierta);
        });
    });
}

function rentabilidadOperacion(inv) {
    const precio = precioActual(claveActivo(inv));
    if (precio === null || !tieneDetalleTitulos(inv) || esVenta(inv)) return '';
    const r = rentabilidad(calcularTotalInversion(inv), parseFloat(inv.cantidad) * precio);
    return r ? `<small class="rentabilidad-operacion rentabilidad-${claseRentabilidad(r)}">${formatoRentabilidad(r)}</small>` : '';
}

function coincideConFiltros(inv) {
    const texto = filtroNombre.value.trim().toLowerCase();
    const tipo = filtroTipo.value;
    const operacionFiltro = filtroOperacion.value;
    if (tipo && (inv.tipo || 'Otro') !== tipo) return false;
    if (operacionFiltro && (operacionFiltro === 'venta') !== esVenta(inv)) return false;
    if (!texto) return true;
    return String(inv.nombre || '').toLowerCase().includes(texto) || String(inv.isin || '').toLowerCase().includes(texto);
}

// Una operación: como los movimientos de gastos, se desliza a la izquierda para editarla o
// eliminarla, y tocarla la edita
function filaOperacion(inv, indice, realizadoVenta) {
    const conTitulos = tieneDetalleTitulos(inv);
    const comision = parseFloat(inv.comision || 0);
    const venta = esVenta(inv);
    const detalle = conTitulos
        ? `${formatoDecimal(inv.cantidad, 6)} × ${modoDiscreto() ? IMPORTE_OCULTO : formatoDecimal(inv.precio, 4)} €${comision > 0 ? ` ${venta ? '−' : '+'} ${formatoEuros(comision)} com.` : ''}`
        : venta ? 'Venta de toda la posición' : 'Solo importe';
    const rentabilidadTexto = venta && realizadoVenta !== undefined
        ? `<small class="rentabilidad-operacion rentabilidad-${realizadoVenta > 0.005 ? 'positiva' : realizadoVenta < -0.005 ? 'negativa' : 'neutra'}">${realizadoVenta >= 0 ? '+' : '−'}${formatoEuros(Math.abs(realizadoVenta))} realizado</small>`
        : rentabilidadOperacion(inv);
    return `
        <div class="mov" data-indice="${indice}">
            <div class="mov-acciones">
                <button type="button" class="mov-accion mov-accion-eliminar" data-accion="eliminar" data-indice="${indice}" tabindex="-1">${ICONO_ELIMINAR}<span>Eliminar</span></button>
            </div>
            <button type="button" class="mov-fila" title="Editar (desliza a la izquierda para eliminar)">
                <span class="mov-punto" style="background:${venta ? 'var(--ingreso)' : 'var(--inversion)'}"></span>
                <span class="mov-texto">
                    <b>${escaparHTML(inv.nombre || 'Sin nombre')}</b>
                    <small>
                        ${venta ? '<span class="pildora pildora-venta">Venta</span>' : ''}
                        <span class="pildora">${escaparHTML(inv.tipo || 'Otro')}</span>
                        ${inv.recurrenteId ? '<span class="pildora pildora-recurrente">Periódica</span>' : ''}
                        <span>${detalle}</span>
                    </small>
                    ${inv.isin ? `<small class="texto-isin">${escaparHTML(inv.isin)}</small>` : ''}
                </span>
                <span class="mov-importe-columna">
                    <span class="mov-importe ${venta ? 'monto-positivo' : ''}">${venta ? '+' : ''}${formatoEuros(calcularTotalInversion(inv))}</span>
                    ${rentabilidadTexto}
                </span>
            </button>
        </div>`;
}

function eliminarOperacion(indice) {
    const op = inversiones[indice];
    // Con movimiento vinculado en Gastos: se pregunta si quitarlo también (si no, su dinero vuelve a quedar pendiente)
    const vinculado = movimientoVinculado(op);
    const borrar = !!vinculado && confirm(`Esta operación cuenta como salida en Gastos (${formatoEurosVisible(parseFloat(vinculado.cantidad) || 0)} del ${formatoFechaES(vinculado.fecha)}).

¿Eliminar también ese movimiento?

Aceptar: se elimina.
Cancelar: se queda en Gastos, como dinero pendiente de asignar.`);
    const [quitada] = inversiones.splice(indice, 1);
    // Ya fuera de la lista: el movimiento solo se borra si ninguna otra operación lo usa
    const movimientoQuitado = borrar ? quitarVinculo({ ...quitada }, { borrarMovimiento: true }) : null;
    guardarInversionesEnMemoria(inversiones);
    renderizarInversiones();
    avisarVinculos();
    ayudas.mostrarToast(movimientoQuitado ? 'Operación y movimiento eliminados' : 'Operación eliminada', {
        deshacer: () => {
            inversiones.splice(Math.min(indice, inversiones.length), 0, quitada);
            guardarInversionesEnMemoria(inversiones);
            if (movimientoQuitado && ayudas.anadirMovimientos) ayudas.anadirMovimientos([movimientoQuitado]);
            renderizarInversiones();
            avisarVinculos();
        }
    });
}

// Gastos, Resumen y el dinero pendiente dependen de los vínculos
function avisarVinculos() {
    if (ayudas.alCambiarVinculos) ayudas.alCambiarVinculos();
}

// --- CUENTA DE LA OPERACIÓN (dónde está la inversión, para el patrimonio) ---
// Al editar o duplicar, la suya; en una nueva, la de la última operación con cuenta.

function prepararCuenta(indice, origen) {
    cuentaTocada = false;
    const hay = cuentasParaInversion().length > 0;
    document.getElementById('grupo-inv-cuenta').classList.toggle('oculto', !hay);
    selectCuenta.innerHTML = opcionesCuenta();
    let elegida = '';
    if (origen) elegida = cuentaDeOperacion(origen);
    else {
        const ultima = [...inversiones].reverse().find(op => cuentaDeOperacion(op));
        elegida = ultima ? cuentaDeOperacion(ultima) : '';
    }
    elegirCuenta(selectCuenta, elegida);
}

// Un activo que ya se tiene: su cuenta (si no se ha elegido otra a mano)
function cuentaDelActivoEscrito(existente) {
    if (cuentaTocada || indiceEditando !== null || !existente) return;
    const id = cuentaDeActivo(claveActivo(existente));
    if (id) elegirCuenta(selectCuenta, id);
}

// --- "CUENTA COMO SALIDA DE MI CICLO" ---
// Solo en compras y aportaciones que no vengan ya de dinero apartado en Gastos (desde "Asignar")

const checkSalida = document.getElementById('inv-salida');
const selectCuentaSalida = document.getElementById('inv-salida-cuenta');

function pintarSalida() {
    const origen = indiceEditando !== null ? inversiones[indiceEditando] : null;
    const deAsignar = !!(origen && origen.desdePendiente && origen.desdePendiente.length && !origen.movimientoId);
    const visible = operacion !== 'venta' && !pendienteFormulario && !deAsignar;
    document.getElementById('grupo-inv-salida').classList.toggle('oculto', !visible);
    document.getElementById('inv-salida-cuenta-grupo').classList.toggle('oculto', !visible || !checkSalida.checked);
}

function prepararSalida(origen) {
    const vinculado = origen ? movimientoVinculado(origen) : null;
    checkSalida.checked = !!vinculado;
    const lista = cuentasVinculo();
    const elegida = vinculado ? vinculado.cuentaId || '' : cuentaPrincipal();
    // Si ya salió de una cuenta que ahora no aparece en Inversiones, se sigue mostrando la suya
    const suya = elegida && cuentaVinculoPorId(elegida);
    if (suya && !lista.some(c => c.id === suya.id)) lista.unshift(suya);
    selectCuentaSalida.innerHTML = lista.map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`).join('') +
        '<option value="">Sin cuenta (no cambia ningún saldo)</option>';
    selectCuentaSalida.value = lista.some(c => c.id === elegida) ? elegida : '';
}

// Aplica el interruptor a la operación ya guardada en la lista. Devuelve false si se cancela.
function aplicarSalida(op, anterior) {
    const quiere = checkSalida.checked && operacion !== 'venta' && !pendienteFormulario;
    const tenia = anterior ? movimientoVinculado(anterior) : null;
    const cuentaId = selectCuentaSalida.value;
    if (tenia && !quiere) {
        if (!confirm(`Se eliminará de Gastos el movimiento de ${formatoEurosVisible(parseFloat(tenia.cantidad) || 0)} del ${formatoFechaES(tenia.fecha)} y dejará de restar de tu ciclo.\n\n¿Seguir?`)) return false;
        quitarVinculo(op, { borrarMovimiento: true });
        return true;
    }
    if (tenia && quiere) {
        sincronizarDesdeOperacion(op);
        if ((tenia.cuentaId || '') !== cuentaId) {
            if (cuentaId) tenia.cuentaId = cuentaId; else delete tenia.cuentaId;
            if (ayudas.guardarMovimientos) ayudas.guardarMovimientos();
        }
        return true;
    }
    if (!tenia && quiere) {
        const nuevos = prepararVinculo(op, { cuentaId });
        if (nuevos.length && ayudas.anadirMovimientos) ayudas.anadirMovimientos(nuevos);
    }
    return true;
}

// Lista de operaciones por días (más recientes primero), con buscador y filtros
function renderizarOperaciones() {
    const realizadoPorIndice = {};
    calcularPosiciones(inversiones, realizadoPorIndice);
    const ordenadas = inversiones
        .map((inv, indice) => ({ inv, indice }))
        .sort((a, b) => (b.inv.fecha || '').localeCompare(a.inv.fecha || '') || b.indice - a.indice);
    const visibles = ordenadas.filter(({ inv }) => coincideConFiltros(inv));

    const total = ordenadas.length;
    const textoTotal = `${total} ${total === 1 ? 'operación' : 'operaciones'}`;
    resumenOperaciones.textContent = visibles.length === total ? textoTotal : `${visibles.length} de ${textoTotal}`;
    pintarFiltrosOperaciones();

    if (visibles.length === 0) {
        listaInversionesTabla.innerHTML = `<p class="estado-vacio">${total === 0 ? 'No hay operaciones registradas' : 'Ninguna operación coincide con el filtro'}</p>`;
        return;
    }
    const dias = [];
    visibles.forEach(fila => {
        const fecha = fila.inv.fecha || obtenerFechaHoy();
        const ultimo = dias[dias.length - 1];
        if (ultimo && ultimo.fecha === fecha) ultimo.filas.push(fila); else dias.push({ fecha, filas: [fila] });
    });
    // Las operaciones suelen estar repartidas en varios meses: el día lleva el mes
    listaInversionesTabla.innerHTML = dias.map(({ fecha, filas }) => `
        <div class="mov-dia">
            <h4 class="mov-dia-titulo"><span>${etiquetaDia(fecha, true)}</span></h4>
            ${filas.map(({ inv, indice }) => filaOperacion(inv, indice, realizadoPorIndice[indice])).join('')}
        </div>`).join('');

    conectarFilasDeslizables(listaInversionesTabla, {
        alTocar: indice => abrirFormularioInversion({ indice }),
        alAccion: (accion, indice) => {
            if (accion === 'eliminar') eliminarOperacion(indice);
        }
    });
}

// --- EXCEL ---
// Hoja "Total": cifras clave, posiciones con rentabilidad, aportaciones por mes, evolución y ventas, con gráficas.
// Hoja "Operaciones": todas, con filtros. Y una hoja por mes.

function filaCabeceraExcel(hoja, titulos, numericasDesde) {
    return hoja.anadir(titulos.map((t, i) => ({ v: t, estilo: 'cabecera', derecha: i >= numericasDesde })));
}

function cifrasClaveExcel(hoja, cifras) {
    const filaEtiquetas = hoja.anadir([]);
    const filaValores = hoja.anadir([]);
    cifras.forEach((cifra, i) => {
        const col = i * 2;
        hoja.filas[filaEtiquetas - 1][col] = { v: cifra.etiqueta, estilo: 'kpiEtiqueta' };
        hoja.filas[filaEtiquetas - 1][col + 1] = { v: '', estilo: 'kpiEtiqueta' };
        hoja.filas[filaValores - 1][col] = { ...cifra.valor, estilo: 'kpiValor' };
        hoja.filas[filaValores - 1][col + 1] = { v: '', estilo: 'kpiEtiqueta' };
        hoja.combinadas.push(`${ref(col, filaEtiquetas)}:${ref(col + 1, filaEtiquetas)}`, `${ref(col, filaValores)}:${ref(col + 1, filaValores)}`);
    });
}

const colorIndice = i => (i < COLORES_GRAFICO.length ? COLORES_GRAFICO[i] : COLOR_OTROS);

// Lista de operaciones con filtros y totales (con fórmulas)
function listaOperaciones(hoja, lista, realizadoPorOperacion) {
    const cabecera = filaCabeceraExcel(hoja, ['Fecha', 'Operación', 'Activo', 'ISIN', 'Tipo', 'Títulos', 'Precio', 'Comisión', 'Importe', 'Beneficio realizado'], 5);
    lista.map(inv => ({ inv, indice: inversiones.indexOf(inv) }))
        .sort((a, b) => (a.inv.fecha || '').localeCompare(b.inv.fecha || ''))
        .forEach(({ inv, indice }) => {
            const realizado = realizadoPorOperacion[indice];
            hoja.anadir([
                { v: inv.fecha, tipo: 'fecha' },
                { v: esVenta(inv) ? 'Venta' : 'Compra' },
                { v: inv.nombre || 'Sin nombre' },
                { v: inv.isin || '' },
                { v: inv.tipo || 'Otro' },
                tieneDetalleTitulos(inv) ? { v: parseFloat(inv.cantidad), tipo: 'numero' } : null,
                tieneDetalleTitulos(inv) ? { v: parseFloat(inv.precio), tipo: 'dinero' } : null,
                parseFloat(inv.comision) > 0 ? { v: parseFloat(inv.comision), tipo: 'dinero' } : null,
                { v: parseFloat(calcularTotalInversion(inv).toFixed(2)), tipo: 'dinero' },
                realizado !== undefined ? { v: parseFloat(realizado.toFixed(2)), tipo: 'dineroSigno' } : null
            ]);
        });
    const ultima = Math.max(hoja.filaActual, cabecera + 1);
    const rango = c => `${ref(c, cabecera + 1)}:${ref(c, ultima)}`;
    const aportado = lista.filter(i => !esVenta(i)).reduce((s, i) => s + calcularTotalInversion(i), 0);
    const vendido = lista.filter(esVenta).reduce((s, i) => s + calcularTotalInversion(i), 0);
    const comisiones = lista.reduce((s, i) => s + (parseFloat(i.comision) || 0), 0);
    const realizado = lista.reduce((s, i) => s + (realizadoPorOperacion[inversiones.indexOf(i)] || 0), 0);
    hoja.filtro = `A${cabecera}:J${ultima}`;
    hoja.anadir([]);
    const total = (texto, celda) => hoja.anadir([null, null, null, null, null, null, null, { v: texto, estilo: 'total' }, celda]);
    total('Total aportado', { f: `SUMIF(${rango(1)},"Compra",${rango(8)})`, v: aportado, tipo: 'dinero', estilo: 'total' });
    if (vendido > 0) total('Total vendido', { f: `SUMIF(${rango(1)},"Venta",${rango(8)})`, v: vendido, tipo: 'dinero', estilo: 'total' });
    total('Comisiones', { f: `SUM(${rango(7)})`, v: comisiones, tipo: 'dinero', estilo: 'total' });
    if (vendido > 0) total('Beneficio realizado', { f: `SUM(${rango(9)})`, v: realizado, tipo: 'dineroSigno', estilo: 'total' });
}

// Aportaciones y ventas mes a mes, con su gráfica
function bloqueAportaciones(hoja, lista, ancla) {
    const meses = [];
    const fechas = lista.map(i => (i.fecha || '').substring(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)).sort();
    if (fechas.length) for (let m = fechas[0]; m <= fechas[fechas.length - 1]; m = sumarMeses(m, 1)) meses.push(m);
    if (!meses.length) return;

    const aportado = lista.filter(i => !esVenta(i)).reduce((s, i) => s + calcularTotalInversion(i), 0);
    const vendido = lista.filter(esVenta).reduce((s, i) => s + calcularTotalInversion(i), 0);
    hoja.anadir([]);
    hoja.anadir([{ v: 'Aportaciones por mes', estilo: 'seccion' }]);
    const cab = filaCabeceraExcel(hoja, ['Mes', 'Aportado', 'Vendido', 'Neto'], 1);
    const datos = meses.map(m => {
        const delMes = lista.filter(i => (i.fecha || '').startsWith(m));
        return { mes: m, aportado: delMes.filter(i => !esVenta(i)).reduce((s, i) => s + calcularTotalInversion(i), 0), vendido: delMes.filter(esVenta).reduce((s, i) => s + calcularTotalInversion(i), 0) };
    });
    datos.forEach(d => {
        const f = hoja.filaActual + 1;
        hoja.anadir([{ v: nombreHojaMes(d.mes) }, { v: d.aportado, tipo: 'dinero' }, { v: d.vendido, tipo: 'dinero' }, { f: `B${f}-C${f}`, v: d.aportado - d.vendido, tipo: 'dineroSigno' }]);
    });
    const pm = cab + 1, um = hoja.filaActual;
    hoja.anadir([{ v: 'Total', estilo: 'total' }, { f: `SUM(B${pm}:B${um})`, v: aportado, tipo: 'dinero', estilo: 'total' }, { f: `SUM(C${pm}:C${um})`, v: vendido, tipo: 'dinero', estilo: 'total' }, { f: `SUM(D${pm}:D${um})`, v: aportado - vendido, tipo: 'dineroSigno', estilo: 'total' }]);
    const series = [{ nombre: 'Aportado', rango: `B${pm}:B${um}`, valores: datos.map(d => d.aportado), color: COLORES_GRAFICO[0] }];
    if (vendido > 0) series.push({ nombre: 'Vendido', rango: `C${pm}:C${um}`, valores: datos.map(d => d.vendido), color: COLORES_GRAFICO[2] });
    hoja.graficos.push({ tipo: 'columnas', titulo: 'Aportaciones por mes', ancla, sinLeyenda: series.length === 1,
        categorias: { rango: `A${pm}:A${um}`, valores: datos.map(d => nombreHojaMes(d.mes)) }, series });
}

// Hoja "Total" cuando se exporta solo una parte del historial: las cifras de ese periodo.
// Las posiciones y su valor actual dependen de toda la cartera, así que aquí no aparecen.
function hojaPeriodoInversiones(lista, realizadoPorOperacion) {
    const hoja = new Hoja('Total');
    hoja.anchos = [30, 15, 14, 14, 14, 14, 14, 14, 3];
    const aportado = lista.filter(i => !esVenta(i)).reduce((s, i) => s + calcularTotalInversion(i), 0);
    const vendido = lista.filter(esVenta).reduce((s, i) => s + calcularTotalInversion(i), 0);
    const realizadoDe = i => realizadoPorOperacion[inversiones.indexOf(i)] || 0;
    const mesesConDatos = lista.map(i => (i.fecha || '').substring(0, 7)).sort();
    const primero = nombreHojaMes(mesesConDatos[0]);
    const ultimo = nombreHojaMes(mesesConDatos[mesesConDatos.length - 1]);

    hoja.anadir([{ v: 'Inversiones del periodo', estilo: 'titulo' }]);
    hoja.anadir([{ v: `Generado el ${formatoFechaES(obtenerFechaHoy())} con Gestor de Gastos · ${primero === ultimo ? primero : `De ${primero} a ${ultimo}`} · ${lista.length} ${lista.length === 1 ? 'operación' : 'operaciones'}`, estilo: 'nota' }]);
    hoja.anadir([{ v: 'Las posiciones y su valor actual solo se incluyen al exportar todo el historial.', estilo: 'nota' }]);
    hoja.anadir([]);
    cifrasClaveExcel(hoja, [
        { etiqueta: 'Aportado', valor: { v: aportado, tipo: 'dinero' } },
        { etiqueta: 'Vendido', valor: { v: vendido, tipo: 'dinero' } },
        { etiqueta: 'Neto', valor: { v: aportado - vendido, tipo: 'dineroSigno' } },
        { etiqueta: 'Beneficio realizado', valor: { v: lista.reduce((s, i) => s + realizadoDe(i), 0), tipo: 'dineroSigno' } }
    ]);

    bloqueAportaciones(hoja, lista, { col: 9, fila: 3, ancho: 8, alto: 16 });

    const ventas = {};
    lista.filter(esVenta).forEach(i => {
        const nombre = i.nombre || 'Sin nombre';
        ventas[nombre] = ventas[nombre] || { operaciones: 0, recibido: 0, beneficio: 0 };
        ventas[nombre].operaciones++;
        ventas[nombre].recibido += calcularTotalInversion(i);
        ventas[nombre].beneficio += realizadoDe(i);
    });
    if (Object.keys(ventas).length) {
        hoja.anadir([]);
        hoja.anadir([{ v: 'Ventas y beneficio realizado', estilo: 'seccion' }]);
        filaCabeceraExcel(hoja, ['Activo', 'Ventas', 'Recibido', 'Beneficio'], 1);
        Object.entries(ventas).forEach(([nombre, v]) => hoja.anadir([{ v: nombre }, { v: v.operaciones, tipo: 'numero' }, { v: v.recibido, tipo: 'dinero' }, { v: v.beneficio, tipo: 'dineroSigno' }]));
    }
    return hoja;
}

function hojaTotalInversiones(posiciones, realizadoPorOperacion) {
    const hoja = new Hoja('Total');
    hoja.anchos = [30, 15, 10, 16, 12, 14, 14, 15, 13, 10, 3];
    const abiertas = posiciones.filter(p => !p.cerrada).sort((a, b) => b.total - a.total);
    const filas = abiertas.map(p => {
        const valor = valorActual(p.clave, p.participaciones, p.total);
        const cartera = carteraDeActivo(p.clave);
        return { ...p, valor: valor === null ? p.total : valor, valorado: valor !== null, cartera: cartera ? cartera.nombre : '' };
    });
    const invertido = filas.reduce((s, p) => s + p.total, 0);
    const valor = filas.reduce((s, p) => s + p.valor, 0);
    const realizado = posiciones.reduce((s, p) => s + p.realizado, 0);
    const aportado = inversiones.filter(i => !esVenta(i)).reduce((s, i) => s + calcularTotalInversion(i), 0);
    const vendido = inversiones.filter(esVenta).reduce((s, i) => s + calcularTotalInversion(i), 0);

    hoja.anadir([{ v: 'Inversiones', estilo: 'titulo' }]);
    hoja.anadir([{ v: `Generado el ${formatoFechaES(obtenerFechaHoy())} con Gestor de Gastos · El valor actual es el que has indicado en la app`, estilo: 'nota' }]);
    hoja.anadir([]);
    const filaTotal = 3 + 2 + 1 + 2 + 1 + 2 + filas.length + 1; // cifras (2 filas x2), huecos, sección y cabecera
    cifrasClaveExcel(hoja, [
        { etiqueta: 'Invertido ahora', valor: { f: `F${filaTotal}`, v: invertido, tipo: 'dinero' } },
        { etiqueta: 'Valor actual', valor: { f: `G${filaTotal}`, v: valor, tipo: 'dinero' } },
        { etiqueta: 'Rentabilidad', valor: { f: `H${filaTotal}`, v: valor - invertido, tipo: 'dineroSigno' } },
        { etiqueta: 'Rentabilidad %', valor: { f: `IF(F${filaTotal}>0,H${filaTotal}/F${filaTotal},"")`, v: invertido > 0 ? (valor - invertido) / invertido : '', tipo: 'porcentajeSigno' } }
    ]);
    hoja.anadir([]);
    cifrasClaveExcel(hoja, [
        { etiqueta: 'Total aportado', valor: { v: aportado, tipo: 'dinero' } },
        { etiqueta: 'Total vendido', valor: { v: vendido, tipo: 'dinero' } },
        { etiqueta: 'Beneficio realizado', valor: { v: realizado, tipo: 'dineroSigno' } },
        { etiqueta: 'Activos', valor: { v: filas.length, tipo: 'numero' } }
    ]);
    hoja.anadir([]);

    hoja.anadir([{ v: 'Posiciones abiertas', estilo: 'seccion' }]);
    const cabecera = filaCabeceraExcel(hoja, ['Activo', 'ISIN', 'Tipo', 'Cartera', 'Títulos', 'Invertido', 'Valor actual', 'Rentabilidad', 'Rentab. %', 'Peso'], 4);
    filas.forEach(p => {
        const f = hoja.filaActual + 1;
        hoja.anadir([
            { v: p.valorado ? p.nombre : `${p.nombre} (sin valorar)` },
            { v: p.isin }, { v: p.tipo }, { v: p.cartera },
            p.participaciones > 0 ? { v: parseFloat(p.participaciones.toFixed(6)), tipo: 'numero' } : null,
            { v: parseFloat(p.total.toFixed(2)), tipo: 'dinero' },
            { v: parseFloat(p.valor.toFixed(2)), tipo: 'dinero' },
            { f: `G${f}-F${f}`, v: p.valor - p.total, tipo: 'dineroSigno' },
            { f: `IF(F${f}>0,H${f}/F${f},"")`, v: p.total > 0 ? (p.valor - p.total) / p.total : '', tipo: 'porcentajeSigno' },
            { f: `F${f}/$F$${filaTotal}`, v: invertido > 0 ? p.total / invertido : 0, tipo: 'porcentaje' }
        ]);
    });
    const primera = cabecera + 1, ultima = Math.max(hoja.filaActual, primera);
    hoja.anadir([{ v: 'Total', estilo: 'total' }, { v: '', estilo: 'total' }, { v: '', estilo: 'total' }, { v: '', estilo: 'total' }, { v: '', estilo: 'total' },
        { f: `SUM(F${primera}:F${ultima})`, v: invertido, tipo: 'dinero', estilo: 'total' },
        { f: `SUM(G${primera}:G${ultima})`, v: valor, tipo: 'dinero', estilo: 'total' },
        { f: `G${filaTotal}-F${filaTotal}`, v: valor - invertido, tipo: 'dineroSigno', estilo: 'total' },
        { f: `IF(F${filaTotal}>0,H${filaTotal}/F${filaTotal},"")`, v: invertido > 0 ? (valor - invertido) / invertido : '', tipo: 'porcentajeSigno', estilo: 'total' },
        { v: filas.length ? 1 : 0, tipo: 'porcentaje', estilo: 'total' }]);
    if (filas.some(p => !p.valorado)) hoja.anadir([{ v: 'Los activos sin valor actual cuentan por lo invertido.', estilo: 'nota' }]);

    if (filas.length) {
        const categorias = { rango: `A${primera}:A${ultima}`, valores: filas.map(p => p.valorado ? p.nombre : `${p.nombre} (sin valorar)`) };
        hoja.graficos.push({
            tipo: 'anillo', titulo: 'Distribución de lo invertido', ancla: { col: 11, fila: 3, ancho: 8, alto: 17 }, categorias,
            series: [{ nombre: 'Invertido', rango: `F${primera}:F${ultima}`, valores: filas.map(p => p.total), colores: filas.map((_, i) => colorIndice(i)) }]
        });
        hoja.graficos.push({
            tipo: 'columnas', titulo: 'Invertido y valor actual por activo', ancla: { col: 11, fila: 21, ancho: 8, alto: 16 }, categorias,
            series: [
                { nombre: 'Invertido', rango: `F${primera}:F${ultima}`, valores: filas.map(p => p.total), color: COLOR_OTROS },
                { nombre: 'Valor actual', rango: `G${primera}:G${ultima}`, valores: filas.map(p => p.valor), color: COLORES_GRAFICO[0] }
            ]
        });
    }

    bloqueAportaciones(hoja, inversiones, { col: 11, fila: 38, ancho: 8, alto: 16 });

    // Evolución de la cartera (puntos guardados cada día que se vio la cartera valorada)
    if (historicoValor.length >= 2) {
        hoja.anadir([]);
        hoja.anadir([{ v: 'Evolución de la cartera', estilo: 'seccion' }]);
        const cab = filaCabeceraExcel(hoja, ['Fecha', 'Aportado', 'Valor', 'Diferencia'], 1);
        historicoValor.forEach(p => {
            const f = hoja.filaActual + 1;
            hoja.anadir([{ v: formatoFechaES(p.fecha) }, { v: p.invertido, tipo: 'dinero' }, { v: p.valor, tipo: 'dinero' }, { f: `C${f}-B${f}`, v: p.valor - p.invertido, tipo: 'dineroSigno' }]);
        });
        const pe = cab + 1, ue = hoja.filaActual;
        hoja.graficos.push({
            tipo: 'lineas', titulo: 'Evolución: aportado y valor', ancla: { col: 11, fila: 55, ancho: 8, alto: 16 },
            categorias: { rango: `A${pe}:A${ue}`, valores: historicoValor.map(p => formatoFechaES(p.fecha)) },
            series: [
                { nombre: 'Aportado', rango: `B${pe}:B${ue}`, valores: historicoValor.map(p => p.invertido), color: COLOR_OTROS, discontinua: true },
                { nombre: 'Valor', rango: `C${pe}:C${ue}`, valores: historicoValor.map(p => p.valor), color: COLORES_GRAFICO[0], puntos: true }
            ]
        });
    }

    // Activos con ventas
    const conVentas = posiciones.filter(p => p.ventas > 0);
    if (conVentas.length) {
        hoja.anadir([]);
        hoja.anadir([{ v: 'Ventas y beneficio realizado', estilo: 'seccion' }]);
        filaCabeceraExcel(hoja, ['Activo', 'Estado', 'Aportado', 'Recibido', 'Beneficio'], 2);
        conVentas.forEach(p => hoja.anadir([{ v: p.nombre }, { v: p.cerrada ? 'Cerrada' : 'Abierta' }, { v: p.aportado, tipo: 'dinero' }, { v: p.ventas, tipo: 'dinero' }, { v: p.realizado, tipo: 'dineroSigno' }]));
    }
    return hoja;
}

function hojaMesInversiones(mes, lista, realizadoPorOperacion) {
    const hoja = new Hoja(nombreHojaMes(mes));
    hoja.anchos = [12, 10, 28, 15, 10, 11, 12, 12, 13, 15, 3];
    const aportado = lista.filter(i => !esVenta(i)).reduce((s, i) => s + calcularTotalInversion(i), 0);
    const vendido = lista.filter(esVenta).reduce((s, i) => s + calcularTotalInversion(i), 0);
    hoja.anadir([{ v: nombreHojaMes(mes), estilo: 'titulo' }]);
    hoja.anadir([{ v: `${lista.length} ${lista.length === 1 ? 'operación' : 'operaciones'}`, estilo: 'nota' }]);
    hoja.anadir([]);
    cifrasClaveExcel(hoja, [
        { etiqueta: 'Aportado', valor: { v: aportado, tipo: 'dinero' } },
        { etiqueta: 'Vendido', valor: { v: vendido, tipo: 'dinero' } },
        { etiqueta: 'Neto', valor: { v: aportado - vendido, tipo: 'dineroSigno' } }
    ]);

    // Aportado por activo este mes
    const porActivo = {};
    lista.filter(i => !esVenta(i)).forEach(i => { const n = i.nombre || 'Sin nombre'; porActivo[n] = (porActivo[n] || 0) + calcularTotalInversion(i); });
    const activos = Object.entries(porActivo).sort((a, b) => b[1] - a[1]);
    if (activos.length) {
        hoja.anadir([]);
        hoja.anadir([{ v: 'Aportado por activo', estilo: 'seccion' }]);
        const cab = filaCabeceraExcel(hoja, ['Activo', '', 'Aportado', '% del mes'], 2);
        activos.forEach(([nombre, valor]) => {
            const f = hoja.filaActual + 1;
            hoja.anadir([{ v: nombre }, null, { v: valor, tipo: 'dinero' }, { f: `C${f}/SUM($C$${cab + 1}:$C$${cab + activos.length})`, v: valor / aportado, tipo: 'porcentaje' }]);
        });
        if (activos.length > 1) {
            hoja.graficos.push({
                tipo: 'anillo', titulo: 'Aportado por activo', ancla: { col: 11, fila: 3, ancho: 7, alto: 15 },
                categorias: { rango: `A${cab + 1}:A${hoja.filaActual}`, valores: activos.map(a => a[0]) },
                series: [{ nombre: 'Aportado', rango: `C${cab + 1}:C${hoja.filaActual}`, valores: activos.map(a => a[1]), colores: activos.map((_, i) => colorIndice(i)) }]
            });
        }
    }
    hoja.anadir([]);
    hoja.anadir([{ v: 'Operaciones', estilo: 'seccion' }]);
    listaOperaciones(hoja, lista, realizadoPorOperacion);
    return hoja;
}

// Hojas del Excel de inversiones. rango: { desde, hasta } en AAAA-MM; sin rango, todo el historial
export function hojasExcelInversiones(rango = null) {
    const lista = inversiones.filter(i => enRangoDeMeses(i.fecha, rango));
    if (lista.length === 0) return null;
    // El beneficio de cada venta depende de las compras anteriores: se calcula siempre con todo el historial
    const realizadoPorOperacion = {};
    const posiciones = calcularPosiciones(inversiones, realizadoPorOperacion);

    const total = lista.length < inversiones.length
        ? hojaPeriodoInversiones(lista, realizadoPorOperacion)
        : hojaTotalInversiones(posiciones, realizadoPorOperacion);
    const operaciones = new Hoja('Operaciones');
    operaciones.anchos = [12, 10, 30, 15, 10, 11, 12, 12, 13, 15];
    operaciones.congelarFilas = 1;
    listaOperaciones(operaciones, lista, realizadoPorOperacion);

    const porMes = agruparPorMes(lista).filter(g => g.mes !== 'sin-fecha').map(g => hojaMesInversiones(g.mes, g.elementos, realizadoPorOperacion));
    return [total, operaciones, ...porMes];
}

export function iniciarInversiones(funcionesAyuda) {
    ayudas = funcionesAyuda;

    inputCantidad.addEventListener('input', () => recalcularImportes());
    inputPrecio.addEventListener('input', () => recalcularImportes());
    inputComision.addEventListener('input', () => recalcularImportes('comision'));
    inputImporteFinal.addEventListener('input', () => recalcularImportes('final'));
    inputImporteSolo.addEventListener('input', () => recalcularImportes());
    document.querySelectorAll('#modo-importe-inversion button').forEach(btn => {
        btn.addEventListener('click', () => fijarModoImporte(btn.getAttribute('data-valor')));
    });
    document.querySelectorAll('#operacion-inversion button').forEach(btn => {
        btn.addEventListener('click', () => fijarOperacion(btn.getAttribute('data-valor')));
    });

    // Operaciones: desplegable (abierto al empezar) con buscador y filtros
    const contenedorOperaciones = document.getElementById('contenedor-operaciones');
    const flechaOperaciones = document.getElementById('icono-flecha-operaciones');
    document.getElementById('cabecera-operaciones').addEventListener('click', () => {
        const abierto = contenedorOperaciones.classList.toggle('abierto');
        flechaOperaciones.style.transform = abierto ? 'rotate(180deg)' : 'rotate(0deg)';
    });
    filtroNombre.addEventListener('input', renderizarOperaciones);

    // Los colores de la tarjeta principal, los bloques y la lista cambian con la paleta y el tema
    const recolorear = () => pintarColores(document.getElementById('seccion-inversiones'));
    new MutationObserver(recolorear).observe(document.documentElement, { attributes: true, attributeFilter: ['data-paleta', 'data-theme'] });
    const oscuro = window.matchMedia('(prefers-color-scheme: dark)');
    if (oscuro.addEventListener) oscuro.addEventListener('change', recolorear);

    iniciarValoraciones({
        abrirModal: ayudas.abrirModal,
        cerrarModal: ayudas.cerrarModal,
        mostrarToast: ayudas.mostrarToast,
        formatoFechaES: ayudas.formatoFechaES,
        alCambiar: renderizarInversiones
    });

    iniciarCarteras({
        abrirModal: ayudas.abrirModal,
        cerrarModal: ayudas.cerrarModal,
        mostrarToast: ayudas.mostrarToast,
        escaparHTML,
        obtenerResumenActivos: () => calcularResumenPorActivo(inversiones),
        alCambiar: renderizarInversiones
    });
    document.getElementById('btn-gestionar-carteras').addEventListener('click', abrirModalCarteras);
    filtroTipo.addEventListener('change', renderizarOperaciones);
    filtroOperacion.addEventListener('change', renderizarOperaciones);
    document.getElementById('btn-filtros-inv').addEventListener('click', () => {
        const boton = document.getElementById('btn-filtros-inv');
        const abierto = document.getElementById('panel-filtros-inv').classList.toggle('oculto') === false;
        boton.classList.toggle('activo', abierto);
        boton.setAttribute('aria-expanded', String(abierto));
    });
    document.getElementById('btn-quitar-filtros-inv').addEventListener('click', () => {
        filtroOperacion.value = '';
        filtroTipo.value = '';
        renderizarOperaciones();
    });

    // Activo ya registrado: al escribir su nombre se rellena el ISIN (y al revés), además del tipo
    inputNombre.addEventListener('input', () => {
        const existente = buscarActivo({ nombre: inputNombre.value });
        if (!existente) return;
        if (existente.isin) inputIsin.value = existente.isin;
        selectTipo.value = existente.tipo || 'Fondo';
        pintarTipoInversion();
        cuentaDelActivoEscrito(existente);
    });

    inputIsin.addEventListener('input', () => {
        const posicion = inputIsin.selectionStart;
        inputIsin.value = normalizarIsin(inputIsin.value);
        inputIsin.setSelectionRange(posicion, posicion);
        const existente = buscarActivo({ isin: inputIsin.value });
        if (!existente) return;
        inputNombre.value = existente.nombre || '';
        selectTipo.value = existente.tipo || 'Fondo';
        pintarTipoInversion();
        cuentaDelActivoEscrito(existente);
    });

    formularioInversion.addEventListener('submit', (evento) => {
        evento.preventDefault();
        const { comision, comisionNegativa } = recalcularImportes();
        if (comisionNegativa) return inputImporteFinal.focus();
        const datosInversion = {
            nombre: inputNombre.value.trim(),
            isin: normalizarIsin(inputIsin.value),
            tipo: selectTipo.value,
            cantidad: leerImporte(inputCantidad.value),
            precio: leerImporte(inputPrecio.value),
            comision: Math.max(0, comision),
            fecha: inputFecha.value
        };
        if (operacion === 'venta') datosInversion.operacion = 'venta';
        if (selectCuenta.value) datosInversion.cuentaId = selectCuenta.value;
        if (modoImporte === 'total') {
            const importe = leerImporte(inputImporteSolo.value);
            if (!(importe > 0)) return inputImporteSolo.focus();
            Object.assign(datosInversion, { cantidad: 0, precio: 0, comision: 0, importe: redondear(importe) });
        }

        // Una venta tiene que ser de un activo que se tiene
        if (operacion === 'venta') {
            const clave = claveActivo(datosInversion);
            const otras = inversiones.filter((_, i) => i !== indiceEditando);
            const posicion = calcularPosiciones(otras.filter(inv => (inv.fecha || '') <= datosInversion.fecha)).find(p => p.clave === clave);
            if (!posicion || posicion.cerrada) return alert('No tienes ese activo en esa fecha. Revisa el nombre o el ISIN.');
            if (modoImporte !== 'total' && datosInversion.cantidad > posicion.participaciones + 1e-9) {
                if (posicion.participaciones > 0) return alert(`Solo tienes ${formatoDecimal(posicion.participaciones, 6)} títulos de ese activo en esa fecha.`);
                return alert('Ese activo se añadió solo con importe: véndelo con "Solo importe" (toda la posición).');
            }
        }

        if (indiceEditando !== null) {
            const anterior = inversiones[indiceEditando];
            if (anterior.recurrenteId) datosInversion.recurrenteId = anterior.recurrenteId;
            if (anterior.desdePendiente) datosInversion.desdePendiente = anterior.desdePendiente; // sigue siendo el dinero de ese movimiento
            if (anterior.movimientoId) datosInversion.movimientoId = anterior.movimientoId;
            if (anterior.color && claveActivo(anterior) === claveActivo(datosInversion)) datosInversion.color = anterior.color; // el de su ficha
            inversiones[indiceEditando] = datosInversion;
            if (aplicarSalida(datosInversion, anterior) === false) {
                inversiones[indiceEditando] = anterior;
                checkSalida.checked = true;
                pintarSalida();
                return;
            }
            ayudas.mostrarToast('Operación actualizada');
        } else {
            // Aportación periódica: se repetirá cada mes con el mismo importe
            if (operacion === 'compra' && checkPeriodica.checked) {
                const { fecha, ...resto } = datosInversion;
                const plantilla = { ...resto, cantidad: 0, precio: 0, comision: 0, importe: redondear(calcularTotalInversion(datosInversion)) };
                datosInversion.recurrenteId = crearRecurrente({ ambito: 'inversion', datos: plantilla, fecha });
            }
            // Desde el dinero pendiente: la compra se queda con ese dinero (lo más antiguo primero)
            const pendiente = operacion === 'compra' ? pendienteFormulario : null;
            if (pendiente) {
                const trozos = pendiente.repartir(calcularTotalInversion(datosInversion));
                if (trozos.length) datosInversion.desdePendiente = trozos;
            }
            inversiones.push(datosInversion);
            aplicarSalida(datosInversion, null);
            ayudas.mostrarToast(operacion === 'venta' ? 'Venta añadida'
                : pendiente ? `${formatoEurosVisible(calcularTotalInversion(datosInversion)).replace(',00 €', ' €')} añadidos a ${datosInversion.nombre}`
                : datosInversion.recurrenteId ? 'Inversión añadida · se repetirá cada mes' : 'Inversión añadida');
        }

        const alGuardar = pendienteFormulario && pendienteFormulario.alGuardar;
        guardarInversionesEnMemoria(inversiones);
        renderizarInversiones();
        cerrarFormularioInversion();
        if (alGuardar) alGuardar();
        avisarVinculos();
    });

    checkSalida.addEventListener('change', pintarSalida);
    selectCuenta.addEventListener('change', () => { cuentaTocada = true; });
    iniciarCuentasInversion({
        abrirModal: ayudas.abrirModal, cerrarModal: ayudas.cerrarModal, mostrarToast: ayudas.mostrarToast,
        obtenerInversiones: () => inversiones,
        alCambiar: () => { renderizarInversiones(); if (ayudas.alCambiar) ayudas.alCambiar(); }
    });
    document.getElementById('btn-cerrar-inversion').addEventListener('click', cerrarFormularioInversion);
    modalInversion.addEventListener('click', (e) => { if (e.target === modalInversion) cerrarFormularioInversion(); });

    iniciarFichaActivo();
    iniciarListaNombre();
    renderizarInversiones();
}
