// Gastos e ingresos: tarjetas del mes (con comparación con el mes anterior), apartados
// (gastos que van aparte, como "Hogar"), gráficos, historial con filtros,
// formulario (con notas y repetición mensual), duplicar y deshacer.

import { leerDato, guardarDato } from './datos.js?v=52';
import {
    obtenerFechaHoy, obtenerMesActual, sumarMeses, nombreMesCorto, nombreMesLargo, formatoFechaES,
    formatoNumero, formatoEuros, formatoPorcentaje, escaparHTML, leerImporte, formatoImporte, modoDiscreto, IMPORTE_OCULTO
} from './utils.js?v=52';
import { agruparPorMes, ordenarPorFecha, Hoja, ref, nombreHojaMes, COLORES_GRAFICO, COLOR_OTROS } from './excel.js?v=52';
import { obtenerCategorias, obtenerApartados, apartadoPorId, asegurarCategoria, asegurarApartado, abrirConfiguracion } from './configuracion.js?v=52';
import { crearRecurrente } from './recurrentes.js?v=52';
import { buscarRegla, aprenderRegla, iniciarReglas } from './reglas.js?v=52';
import { dibujarTarta, conectarInteraccion, agruparOtros, dibujarEvolucionMensual, conectarEvolucion } from './graficos.js?v=52';
import { chipsDesdeSelect, atajosFecha } from './selectores.js?v=52';
import { conectarFilasDeslizables } from './filas-deslizables.js?v=52';
import { etiquetaDia, enRangoDeMeses } from './utils.js?v=52';
import { iconoCategoria } from './iconos-categoria.js?v=52';

const ICONO = {
    eliminar: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    duplicar: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    hogar: '<svg viewBox="0 0 24 24"><path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    apartado: '<svg viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
    flecha: '<svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
    repetir: '<svg viewBox="0 0 24 24"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>'
};
const COLORES_APARTADO = [
    ['var(--hogar)', 'var(--hogar-suave)'], ['var(--inversion)', 'var(--inversion-suave)'],
    ['var(--activos)', 'var(--activos-suave)'], ['var(--ultima)', 'var(--ultima-suave)']
];

const $ = id => document.getElementById(id);
const inputMes = $('selector-mes-activo');
const tituloMes = $('titulo-mes-actual');
const formulario = $('formulario');
const modalFormulario = $('contenedor-formulario');
const modalDetalle = $('modal-detalle');
const selectTipo = $('tipo-movimiento');
const selectApartado = $('mov-apartado');
const selectCategoria = $('categoria');
const inputConcepto = $('concepto');
const inputCantidad = $('cantidad');
const inputFecha = $('fecha');
const inputNota = $('mov-nota');
const checkRecurrente = $('mov-recurrente');

// Botones del formulario (los <select> siguen guardando el valor, ocultos)
const pintarTipo = chipsDesdeSelect(selectTipo, $('selector-tipo'));
const pintarCategorias = chipsDesdeSelect(selectCategoria, $('chips-categoria'), {
    // Punto de color en las categorías de gasto (el mismo que en el gráfico)
    color: valor => selectTipo.value !== 'ingreso' && valor !== '__nueva__' ? colorSerieCategoria(valor) : null
});
const pintarApartados = chipsDesdeSelect(selectApartado, $('chips-apartado'));
const pintarFecha = atajosFecha(inputFecha, $('atajos-fecha'));

let movimientos = leerDato('movimientos');
let presupuestos = leerDato('presupuestos');
let indiceEditando = null;
let categoriaTocada = false; // si el usuario elige la categoría o el apartado, el autocompletado ya no los cambia
let apartadoTocado = false;
let detalleAbierto = null; // { tipo: 'personal' | 'ingresos' | 'apartado', id }
const MODOS_ANALISIS = ['categorias', 'calendario', 'meses'];
let modoAnalisis = MODOS_ANALISIS.includes(localStorage.getItem('modoAnalisisGastos')) ? localStorage.getItem('modoAnalisisGastos') : 'categorias';
let ambitoAnalisis = localStorage.getItem('ambitoAnalisisGastos') || 'personal'; // 'personal', 'todo' o el id de un apartado
let diaFiltrado = null; // 'AAAA-MM-DD' elegido en el calendario de Análisis: filtra el historial
let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, alCambiar

// --- DATOS ---

const esIngreso = m => m.tipo === 'ingreso';
const importe = m => parseFloat(m.cantidad) || 0;
const mesDe = m => (m.fecha || '').substring(0, 7);
const sumar = lista => lista.reduce((suma, m) => suma + importe(m), 0);

function guardar() {
    guardarDato('movimientos', movimientos);
}

export function obtenerMovimientos() {
    return movimientos;
}

// Datos antiguos: la categoría "Hogar" y el ingreso "Bizum Hogar" pasan al apartado "Hogar"
export function migrarMovimientos(lista) {
    let usaHogar = false;
    const migrados = lista.map(m => {
        if (m.apartado) return m;
        if (m.categoria === 'Bizum Hogar') { usaHogar = true; return { ...m, categoria: 'Bizum', apartado: 'hogar' }; }
        if (m.categoria === 'Hogar' && !esIngreso(m)) { usaHogar = true; return { ...m, apartado: 'hogar' }; }
        return m;
    });
    if (usaHogar) asegurarApartado('hogar', 'Hogar');
    return migrados;
}

export function reemplazarMovimientos(lista, esCopiaAntigua) {
    movimientos = esCopiaAntigua ? migrarMovimientos(lista) : lista;
    guardar();
    renderizarGastos();
}

export function reemplazarPresupuestos(datos) {
    presupuestos = datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {};
    guardarDato('presupuestos', presupuestos);
}

export function obtenerPresupuestos() {
    return presupuestos;
}

export function anadirMovimientos(lista) {
    movimientos.push(...lista);
    guardar();
    renderizarGastos();
}

// Al renombrar o borrar una categoría en la configuración
export function renombrarCategoriaEnMovimientos(tipo, anterior, nueva) {
    movimientos.forEach(m => { if ((tipo === 'ingreso') === esIngreso(m) && m.categoria === anterior) m.categoria = nueva; });
    if (presupuestos[anterior] !== undefined && tipo === 'gasto') {
        presupuestos[nueva] = presupuestos[anterior];
        delete presupuestos[anterior];
        guardarDato('presupuestos', presupuestos);
    }
    guardar();
}

export function quitarApartadoDeMovimientos(id) {
    movimientos.forEach(m => { if (m.apartado === id) delete m.apartado; });
    guardar();
}

function personalesDelMes(mes) {
    return movimientos.filter(m => !m.apartado && mesDe(m) === mes);
}

function movimientosApartado(apartado, mes) {
    return movimientos.filter(m => m.apartado === apartado.id && (apartado.acumulado ? mesDe(m) <= mes : mesDe(m) === mes));
}

function gastoPorCategoria(mes) {
    const totales = {};
    personalesDelMes(mes).filter(m => !esIngreso(m)).forEach(m => {
        const categoria = m.categoria || 'Otros';
        totales[categoria] = (totales[categoria] || 0) + importe(m);
    });
    return totales;
}

// Para la pantalla de Resumen: ingresos y gastos de un mes, incluidos los apartados
// (en los apartados cuenta lo gastado ese mes menos lo devuelto ese mes)
export function resumenMes(mes) {
    const delMes = movimientos.filter(m => mesDe(m) === mes);
    const ingresos = sumar(delMes.filter(m => esIngreso(m) && !m.apartado));
    const gastosPersonales = sumar(delMes.filter(m => !esIngreso(m) && !m.apartado));
    const conApartado = delMes.filter(m => m.apartado);
    const gastosApartados = sumar(conApartado.filter(m => !esIngreso(m))) - sumar(conApartado.filter(esIngreso));
    return { ingresos, gastos: gastosPersonales + gastosApartados, gastosPersonales, gastosApartados };
}

// --- TARJETAS DEL MES ---

function comparacion(elemento, actual, anterior, mesAnterior, subirEsMalo) {
    if (!(anterior > 0)) { elemento.textContent = ''; elemento.className = 'comparacion'; return; }
    const variacion = ((actual - anterior) / anterior) * 100;
    const sube = variacion > 0.05;
    const baja = variacion < -0.05;
    elemento.textContent = `${sube ? '▲' : baja ? '▼' : '='} ${formatoPorcentaje(Math.abs(variacion))} vs ${nombreMesCorto(mesAnterior)}`;
    const malo = subirEsMalo ? sube : baja;
    const bueno = subirEsMalo ? baja : sube;
    elemento.className = `comparacion ${malo ? 'comparacion-mala' : bueno ? 'comparacion-buena' : ''}`;
}

function renderizarTarjetas(mes) {
    const mesAnterior = sumarMeses(mes, -1);
    const personales = personalesDelMes(mes);
    const anteriores = personalesDelMes(mesAnterior);
    const ingresos = sumar(personales.filter(esIngreso));
    const gastos = sumar(personales.filter(m => !esIngreso(m)));

    $('ingresos-totales').textContent = formatoImporte(ingresos);
    $('gasto-total').textContent = formatoImporte(gastos);
    comparacion($('comparacion-ingresos'), ingresos, sumar(anteriores.filter(esIngreso)), mesAnterior, false);
    comparacion($('comparacion-gastos'), gastos, sumar(anteriores.filter(m => !esIngreso(m))), mesAnterior, true);
    renderizarBalance(mes, ingresos, gastos, anteriores.length ? sumar(anteriores.filter(esIngreso)) - sumar(anteriores.filter(m => !esIngreso(m))) : null);

    // Una tarjeta por apartado
    const contenedor = $('totales-gastos');
    contenedor.querySelectorAll('.tarjeta-apartado').forEach(t => t.remove());
    obtenerApartados().forEach((apartado, indice) => {
        const lista = movimientosApartado(apartado, mes);
        const saldo = sumar(lista.filter(m => !esIngreso(m))) - sumar(lista.filter(esIngreso));
        const [color, suave] = COLORES_APARTADO[indice % COLORES_APARTADO.length];
        const tarjeta = document.createElement('div');
        tarjeta.className = 'tarjeta-total tarjeta-apartado clicable';
        tarjeta.style.setProperty('--color-tarjeta', color);
        tarjeta.style.setProperty('--color-tarjeta-suave', suave);
        tarjeta.title = `Ver desglose de ${apartado.nombre}`;
        tarjeta.innerHTML = `
            <div class="total-cabecera">
                <span class="total-icono">${apartado.id === 'hogar' ? ICONO.hogar : ICONO.apartado}</span>
                <h3>${escaparHTML(apartado.nombre)}</h3>
            </div>
            <p class="total-importe">${formatoEuros(saldo)}</p>
            <span class="total-pie">${apartado.acumulado ? 'Acumulado' : 'Del mes'} · Ver desglose ${ICONO.flecha}</span>`;
        tarjeta.addEventListener('click', () => abrirDetalle({ tipo: 'apartado', id: apartado.id }));
        contenedor.appendChild(tarjeta);
    });
}

// Cifra principal: ingresos − gasto personal, y una barra con el gasto de cada categoría
// sobre los ingresos (o sobre el gasto, si se ha gastado más de lo ingresado)
// balanceAnterior: el del mes anterior, o null si ese mes no tiene movimientos
function renderizarBalance(mes, ingresos, gastos, balanceAnterior) {
    const balance = ingresos - gastos;
    const texto = formatoNumero(balance);
    const coma = texto.lastIndexOf(',');
    const cifra = $('balance-cifra');
    cifra.innerHTML = modoDiscreto()
        ? `${IMPORTE_OCULTO}<span> €</span>`
        : `${escaparHTML(texto.substring(0, coma).replace('-', '−'))}<span>${escaparHTML(texto.substring(coma))} €</span>`;
    cifra.classList.toggle('negativo', balance < 0);

    // Comparación con el mes anterior: "▲ 120,00 € más que en octubre"
    const comparacionBalance = $('balance-comparacion');
    const diferencia = balanceAnterior === null ? 0 : balance - balanceAnterior;
    const mesAnterior = nombreMesLargo(sumarMeses(mes, -1)).split(' ')[0].toLowerCase();
    if (balanceAnterior === null) {
        comparacionBalance.textContent = '';
    } else if (Math.abs(diferencia) < 0.005) {
        comparacionBalance.textContent = `Igual que en ${mesAnterior}`;
    } else {
        comparacionBalance.textContent = `${diferencia > 0 ? '▲' : '▼'} ${formatoEuros(Math.abs(diferencia))} ${diferencia > 0 ? 'más' : 'menos'} que en ${mesAnterior}`;
    }
    comparacionBalance.className = `balance-comparacion ${balanceAnterior === null || Math.abs(diferencia) < 0.005 ? '' : diferencia > 0 ? 'comparacion-buena' : 'comparacion-mala'}`;

    const base = Math.max(ingresos, gastos);
    $('balance-barra').innerHTML = base > 0 ? Object.entries(gastoPorCategoria(mes))
        .sort((a, b) => b[1] - a[1])
        .map(([nombre, valor]) => `<i style="width:${(valor / base) * 100}%;background:${colorSerieCategoria(nombre)}" title="${escaparHTML(nombre)}"></i>`)
        .join('') : '';

    $('balance-texto').textContent = ingresos > 0
        ? `Has gastado el ${formatoPorcentaje((gastos / ingresos) * 100, 0)} de tus ingresos del mes`
        : gastos > 0 ? 'Aún no has apuntado ingresos este mes' : 'Aún no hay movimientos este mes';
}

// --- ANÁLISIS (gráficos) ---
// Se puede analizar lo personal, cada apartado (mes a mes, aunque sea acumulado) o todo junto.

const AMBITO_PERSONAL = 'personal';
const AMBITO_TODO = 'todo';

// El ámbito guardado, si sigue existiendo (un apartado borrado vuelve a "Personal")
function ambitoActual() {
    if (ambitoAnalisis === AMBITO_PERSONAL || ambitoAnalisis === AMBITO_TODO || apartadoPorId(ambitoAnalisis)) return ambitoAnalisis;
    return AMBITO_PERSONAL;
}

// Movimientos de un ámbito en un mes. En los apartados, solo los de ese mes (no el acumulado)
function movimientosDelAmbito(ambito, mes) {
    if (ambito === AMBITO_PERSONAL) return personalesDelMes(mes);
    if (ambito === AMBITO_TODO) return movimientos.filter(m => mesDe(m) === mes);
    return movimientosApartado({ ...apartadoPorId(ambito), acumulado: false }, mes);
}

const gastosDelAmbito = (ambito, mes) => movimientosDelAmbito(ambito, mes).filter(m => !esIngreso(m));

// "diciembre" este año; "diciembre de 2025" otros años
function mesEnTexto(mes) {
    const [anio] = mes.split('-');
    const nombre = nombreMesLargo(mes).split(' ')[0].toLowerCase();
    return anio === obtenerMesActual().substring(0, 4) ? nombre : `${nombre} de ${anio}`;
}

function textoSinGastos(ambito, mes) {
    if (ambito === AMBITO_PERSONAL) return `No hay gastos personales en ${mesEnTexto(mes)}`;
    if (ambito === AMBITO_TODO) return `No hay gastos en ${mesEnTexto(mes)}`;
    return `No hay gastos de ${escaparHTML(apartadoPorId(ambito).nombre)} en ${mesEnTexto(mes)}`;
}

// Color de un apartado: el mismo que su tarjeta
function colorApartado(id) {
    const indice = obtenerApartados().findIndex(a => a.id === id);
    return indice >= 0 ? COLORES_APARTADO[indice % COLORES_APARTADO.length][0] : 'var(--serie-otros)';
}

// Trozos del gráfico de categorías. En "Todo", cada apartado es un único trozo con su nombre y su color,
// para que sus categorías no se mezclen con las personales.
function elementosCategorias(ambito, mes) {
    const grupos = new Map();
    gastosDelAmbito(ambito, mes).forEach(m => {
        const apartado = ambito === AMBITO_TODO && m.apartado ? apartadoPorId(m.apartado) : null;
        const clave = apartado ? `apartado:${apartado.id}` : `categoria:${m.categoria || 'Otros'}`;
        if (!grupos.has(clave)) {
            grupos.set(clave, apartado
                ? { nombre: apartado.nombre, total: 0, color: colorApartado(apartado.id) }
                : { nombre: m.categoria || 'Otros', total: 0, color: colorSerieCategoria(m.categoria || 'Otros') });
        }
        grupos.get(clave).total += importe(m);
    });
    return [...grupos.values()];
}

// Nombres de la gráfica de 12 meses: en un apartado los ingresos son devoluciones (p. ej. Bizum del Hogar)
// y en vez de ahorro se muestra el saldo (lo gastado menos lo devuelto), como en su desglose
function textosEvolucion(ambito) {
    if (ambito === AMBITO_PERSONAL) return {};
    if (ambito === AMBITO_TODO) return { ingresos: 'Ingresos y devoluciones' };
    return { ingresos: 'Devoluciones', saldo: (ingresos, gastos) => `Saldo ${formatoEuros(gastos - ingresos)}` };
}

function pintarSelectorAmbito(ambito) {
    const opciones = [
        { valor: AMBITO_PERSONAL, nombre: 'Personal' },
        ...obtenerApartados().map(a => ({ valor: a.id, nombre: a.nombre })),
        { valor: AMBITO_TODO, nombre: 'Todo' }
    ];
    const selector = $('selector-ambito-analisis');
    selector.innerHTML = opciones.map(o => `<button type="button" data-ambito="${escaparHTML(o.valor)}" class="${o.valor === ambito ? 'activo' : ''}" aria-pressed="${o.valor === ambito}">${escaparHTML(o.nombre)}</button>`).join('');
    selector.querySelectorAll('button').forEach(boton => boton.addEventListener('click', () => {
        ambitoAnalisis = boton.getAttribute('data-ambito');
        try { localStorage.setItem('ambitoAnalisisGastos', ambitoAnalisis); } catch (error) { /* sin acceso */ }
        if (diaFiltrado) filtrarPorDia(null); // el día elegido era de otro ámbito
        renderizarAnalisis(inputMes.value);
    }));
    // Que el elegido quede a la vista si los chips se desplazan de lado
    const activo = selector.querySelector('button.activo');
    if (activo && selector.scrollWidth > selector.clientWidth) {
        selector.scrollLeft = Math.max(0, activo.offsetLeft - (selector.clientWidth - activo.offsetWidth) / 2);
    }
}

// Aviso en los apartados acumulados: el análisis es solo de ese mes
function notaAcumulado(ambito, mes) {
    const apartado = ambito !== AMBITO_PERSONAL && ambito !== AMBITO_TODO ? apartadoPorId(ambito) : null;
    if (!apartado || !apartado.acumulado) return '';
    const texto = modoAnalisis === 'meses'
        ? `Cada mes, solo lo de ese mes. La tarjeta de ${escaparHTML(apartado.nombre)} suma todo hasta ${mesEnTexto(mes)}.`
        : `Solo ${mesEnTexto(mes)}. La tarjeta de ${escaparHTML(apartado.nombre)} suma todo hasta ${mesEnTexto(mes)}.`;
    return `<p class="nota-analisis">${texto}</p>`;
}

function renderizarAnalisis(mes) {
    document.querySelectorAll('#selector-analisis button').forEach(btn => {
        const activo = btn.getAttribute('data-modo') === modoAnalisis;
        btn.classList.toggle('activo', activo);
        btn.setAttribute('aria-pressed', activo);
    });
    const ambito = ambitoActual();
    pintarSelectorAmbito(ambito);
    const contenedor = $('grafico-gastos');
    const nota = notaAcumulado(ambito, mes);

    if (modoAnalisis === 'calendario') {
        contenedor.innerHTML = dibujarCalendario(mes, ambito) + nota;
        contenedor.querySelectorAll('.cal-dia[data-fecha]').forEach(boton => boton.addEventListener('click', () => {
            const fecha = boton.getAttribute('data-fecha');
            filtrarPorDia(fecha === diaFiltrado ? null : fecha);
        }));
        return;
    }

    if (modoAnalisis === 'categorias') {
        const lista = elementosCategorias(ambito, mes);
        const total = lista.reduce((suma, e) => suma + e.total, 0);
        if (total <= 0) {
            contenedor.innerHTML = `<p class="estado-vacio">${textoSinGastos(ambito, mes)}.</p>` + nota;
            return;
        }
        // El color sigue a la categoría (su posición en la lista de categorías), no a su importe
        const elementos = agruparOtros(lista
            .map(e => ({ ...e, porcentaje: (e.total / total) * 100 }))
            .sort((a, b) => b.total - a.total));
        contenedor.innerHTML = dibujarTarta(elementos, total, escaparHTML, ['categoría', 'categorías']) + nota;
        conectarInteraccion(contenedor, elementos);
        return;
    }

    const meses = [];
    for (let i = 11; i >= 0; i--) {
        const m = sumarMeses(mes, -i);
        const delMes = movimientosDelAmbito(ambito, m);
        meses.push({ mes: m, etiqueta: nombreMesCorto(m), ingresos: sumar(delMes.filter(esIngreso)), gastos: sumar(delMes.filter(x => !esIngreso(x))) });
    }
    const textos = textosEvolucion(ambito);
    contenedor.innerHTML = dibujarEvolucionMensual(meses, textos) + nota;
    conectarEvolucion(contenedor, meses, textos);
}

// --- CALENDARIO (modo de Análisis) ---
// Los mismos datos que "Categorías": gastos del ámbito en el mes, así que la suma de los días coincide.

function gastoPorDia(mes, ambito) {
    const totales = {};
    gastosDelAmbito(ambito, mes).forEach(m => { totales[m.fecha] = (totales[m.fecha] || 0) + importe(m); });
    return totales;
}

// Importe corto para que quepa en la casilla (el exacto va en el title)
function importeCorto(valor) {
    if (modoDiscreto()) return '•••';
    if (valor >= 10000) return `${formatoNumero(valor / 1000, 0)}k`;
    return formatoNumero(valor, valor >= 100 || Number.isInteger(valor) ? 0 : 2).replace(/,00$/, '');
}

const DIAS_CABECERA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const TONOS_CALENDARIO = 4;

function dibujarCalendario(mes, ambito) {
    const [anio, numMes] = mes.split('-').map(Number);
    const diasDelMes = new Date(anio, numMes, 0).getDate();
    const hueco = (new Date(anio, numMes - 1, 1).getDay() + 6) % 7; // lunes = 0
    const hoy = obtenerFechaHoy();
    const totales = gastoPorDia(mes, ambito);
    const maximo = Math.max(0, ...Object.values(totales));
    const total = Object.values(totales).reduce((a, b) => a + b, 0);

    const casillas = [];
    for (let i = 0; i < hueco; i++) casillas.push('<span class="cal-dia cal-vacio" aria-hidden="true"></span>');
    for (let dia = 1; dia <= diasDelMes; dia++) {
        const fecha = `${mes}-${String(dia).padStart(2, '0')}`;
        const gastado = totales[fecha] || 0;
        const futuro = fecha > hoy;
        // Tono de 1 a 4 según lo gastado frente al día que más se gastó del mes
        const tono = gastado > 0 ? Math.max(1, Math.ceil((gastado / maximo) * TONOS_CALENDARIO)) : 0;
        const clases = ['cal-dia', futuro && !gastado ? 'cal-futuro' : '', fecha === hoy ? 'cal-hoy' : '', fecha === diaFiltrado ? 'cal-elegido' : '', tono ? `cal-tono-${tono}` : ''].filter(Boolean).join(' ');
        const texto = futuro && !gastado ? '' : gastado > 0 ? importeCorto(gastado) : '—';
        const descripcion = `${etiquetaDia(fecha, true)}: ${gastado > 0 ? formatoEuros(gastado) : futuro ? 'aún no ha llegado' : 'sin gasto'}`;
        casillas.push(`<button type="button" class="${clases}" data-fecha="${fecha}" title="${descripcion}" aria-label="${descripcion}" aria-pressed="${fecha === diaFiltrado}">
            <span class="cal-num">${dia}</span><span class="cal-importe">${texto}</span></button>`);
    }
    const diasConGasto = Object.values(totales).filter(v => v > 0).length;
    return `<div class="calendario-gastos">
        <div class="cal-semana" aria-hidden="true">${DIAS_CABECERA.map(d => `<span>${d}</span>`).join('')}</div>
        <div class="cal-rejilla">${casillas.join('')}</div>
        <div class="cal-pie">
            <span>${total > 0 ? `<b>${formatoEuros(total)}</b> en ${diasConGasto} ${diasConGasto === 1 ? 'día' : 'días'}` : textoSinGastos(ambito, mes)}</span>
            <span class="cal-leyenda" aria-hidden="true">Menos${[1, 2, 3, 4].map(t => `<i class="cal-tono-${t}"></i>`).join('')}Más</span>
        </div>
    </div>`;
}

// Al elegir un día del calendario, el historial se filtra por el día, por el ámbito del Análisis y por
// Tipo: Gastos, para que la lista sume lo mismo que el día. Al quitar el día se deshacen esos filtros
// (solo si siguen como los dejó el calendario).
let filtrosDelDia = null; // { ambito, tipo, ambitoAntes, tipoAntes }

function soltarFiltrosDelDia() {
    if (!filtrosDelDia) return;
    const selectAmbito = $('filtro-mov-ambito');
    const selectTipo = $('filtro-mov-tipo');
    if (selectAmbito.value === filtrosDelDia.ambito) selectAmbito.value = filtrosDelDia.ambitoAntes;
    if (selectTipo.value === filtrosDelDia.tipo) selectTipo.value = filtrosDelDia.tipoAntes;
    filtrosDelDia = null;
}

// Elegir (o quitar) el día con el que se filtra el historial
function filtrarPorDia(fecha) {
    soltarFiltrosDelDia();
    diaFiltrado = fecha;
    if (fecha) {
        const ambito = ambitoActual();
        const selectAmbito = $('filtro-mov-ambito');
        const selectTipo = $('filtro-mov-tipo');
        filtrosDelDia = { ambito: ambito === AMBITO_TODO ? '' : ambito, tipo: 'gasto', ambitoAntes: selectAmbito.value, tipoAntes: selectTipo.value };
        selectAmbito.value = filtrosDelDia.ambito;
        selectTipo.value = filtrosDelDia.tipo;
        // Se abre el historial si estaba plegado
        $('contenedor-acordeon').classList.add('abierto');
        $('icono-flecha').style.transform = 'rotate(180deg)';
    }
    if (modoAnalisis === 'calendario') renderizarAnalisis(inputMes.value);
    pintarFiltros();
    renderizarHistorial(inputMes.value);
}

// --- HISTORIAL CON FILTROS ---

// Color de una categoría de gasto: el mismo que en el gráfico de Análisis
function colorSerieCategoria(nombre) {
    const indice = obtenerCategorias('gasto').indexOf(nombre);
    return indice >= 0 && indice < 8 ? `var(--serie-${indice + 1})` : 'var(--serie-otros)';
}

const colorMovimiento = m => esIngreso(m) ? 'var(--ingreso)' : colorSerieCategoria(m.categoria || 'Otros');

// Un movimiento: al tocarlo se edita y deslizándolo hacia la izquierda aparece "Eliminar"
function filaMovimiento(m, indice) {
    const apartado = m.apartado ? apartadoPorId(m.apartado) : null;
    const nombreCategoria = !apartado || (m.categoria && m.categoria !== apartado.nombre) ? m.categoria || 'Otros' : '';
    const categoria = escaparHTML([nombreCategoria, m.subcategoria].filter(Boolean).join(' · '));
    return `
        <div class="mov" data-indice="${indice}">
            <div class="mov-acciones">
                <button type="button" class="mov-accion mov-accion-eliminar" data-accion="eliminar" data-indice="${indice}" tabindex="-1">${ICONO.eliminar}<span>Eliminar</span></button>
            </div>
            <button type="button" class="mov-fila" title="Editar (desliza a la izquierda para eliminar)">
                <span class="mov-icono" style="--color-categoria:${colorMovimiento(m)}" aria-hidden="true">${iconoCategoria(m.categoria || 'Otros')}</span>
                <span class="mov-texto">
                    <b>${escaparHTML(m.concepto || 'Sin concepto')}</b>
                    <small>${categoria}${apartado ? `<span class="pildora pildora-apartado">${escaparHTML(apartado.nombre)}</span>` : ''}${m.recurrenteId ? `<span class="pildora pildora-recurrente" title="Se repite cada mes">${ICONO.repetir}</span>` : ''}</small>
                    ${m.nota ? `<small class="nota-movimiento">${escaparHTML(m.nota)}</small>` : ''}
                </span>
                <span class="mov-importe ${esIngreso(m) ? 'monto-positivo' : ''}">${esIngreso(m) ? '+' : '−'}${formatoEuros(importe(m))}</span>
            </button>
        </div>`;
}

// filas: [{ m, indice }] ya ordenadas de la más reciente a la más antigua.
// Cada día lleva a la derecha lo gastado (e ingresado) ese día entre los movimientos de la lista.
function listaPorDias(filas, conMes) {
    const dias = [];
    filas.forEach(fila => {
        const fecha = fila.m.fecha || obtenerFechaHoy();
        const ultimo = dias[dias.length - 1];
        if (ultimo && ultimo.fecha === fecha) ultimo.filas.push(fila); else dias.push({ fecha, filas: [fila] });
    });
    return dias.map(({ fecha, filas: delDia }) => {
        const gastado = sumar(delDia.filter(({ m }) => !esIngreso(m)).map(({ m }) => m));
        const ingresado = sumar(delDia.filter(({ m }) => esIngreso(m)).map(({ m }) => m));
        const totales = [
            gastado > 0 ? `<span>−${formatoEuros(gastado)}</span>` : '',
            ingresado > 0 ? `<span class="monto-positivo">+${formatoEuros(ingresado)}</span>` : ''
        ].join('');
        return `<div class="mov-dia">
            <h4 class="mov-dia-titulo"><span>${etiquetaDia(fecha, conMes)}</span><span class="mov-dia-total">${totales}</span></h4>
            ${delDia.map(({ m, indice }) => filaMovimiento(m, indice)).join('')}
        </div>`;
    }).join('');
}

function conectarAcciones(contenedor) {
    conectarFilasDeslizables(contenedor, {
        alTocar: indice => { ayudas.cerrarModal(modalDetalle); abrirFormularioGasto({ indice }); },
        alAccion: (accion, indice) => {
            if (accion === 'eliminar') eliminarMovimiento(indice);
        }
    });
}

function rellenarFiltros() {
    const selectCat = $('filtro-mov-categoria');
    const actual = selectCat.value;
    const nombres = [...new Set([...obtenerCategorias('gasto'), ...obtenerCategorias('ingreso'), ...movimientos.map(m => m.categoria).filter(Boolean)])];
    selectCat.innerHTML = '<option value="">Todas</option>' + nombres.map(c => `<option value="${escaparHTML(c)}">${escaparHTML(c)}</option>`).join('');
    selectCat.value = nombres.includes(actual) ? actual : '';

    const selectAmbito = $('filtro-mov-ambito');
    const ambito = selectAmbito.value;
    selectAmbito.innerHTML = '<option value="">Todo</option><option value="personal">Personal</option>' +
        obtenerApartados().map(a => `<option value="${a.id}">${escaparHTML(a.nombre)}</option>`).join('');
    selectAmbito.value = [...selectAmbito.options].some(o => o.value === ambito) ? ambito : '';
    pintarFiltros();
}

// Botones del panel de filtros (los <select> ocultos guardan el valor)
const FILTROS_MOV = ['filtro-mov-periodo', 'filtro-mov-tipo', 'filtro-mov-ambito', 'filtro-mov-categoria'];
const pintoresFiltros = [
    chipsDesdeSelect($('filtro-mov-periodo'), $('chips-filtro-periodo')),
    chipsDesdeSelect($('filtro-mov-tipo'), $('chips-filtro-tipo')),
    chipsDesdeSelect($('filtro-mov-ambito'), $('chips-filtro-ambito')),
    chipsDesdeSelect($('filtro-mov-categoria'), $('chips-filtro-categoria'), {
        color: valor => !valor ? null : obtenerCategorias('ingreso').includes(valor) && !obtenerCategorias('gasto').includes(valor) ? 'var(--ingreso)' : colorSerieCategoria(valor)
    })
];

function pintarFiltros() {
    pintoresFiltros.forEach(pintar => pintar());
    const activos = FILTROS_MOV.filter(id => $(id).value).length + (diaFiltrado ? 1 : 0);
    $('filtro-dia-mov').classList.toggle('oculto', !diaFiltrado);
    if (diaFiltrado) $('filtro-dia-texto').textContent = etiquetaDia(diaFiltrado, true);
    const contador = $('num-filtros-mov');
    contador.textContent = activos;
    contador.classList.toggle('oculto', activos === 0);
    $('btn-quitar-filtros-mov').classList.toggle('oculto', activos === 0);
}

function renderizarHistorial(mes) {
    const texto = $('filtro-mov-texto').value.trim().toLowerCase();
    const categoria = $('filtro-mov-categoria').value;
    const ambito = $('filtro-mov-ambito').value;
    const tipo = $('filtro-mov-tipo').value;
    // Al buscar se mira en todos los meses: lo normal es querer encontrarlo esté donde esté
    const todos = $('filtro-mov-periodo').value === 'todos' || texto !== '';

    const base = movimientos.map((m, indice) => ({ m, indice })).filter(({ m }) => todos || mesDe(m) === mes);
    const filtrados = base.filter(({ m }) => {
        if (diaFiltrado && (m.fecha || obtenerFechaHoy()) !== diaFiltrado) return false;
        if (tipo && (tipo === 'ingreso') !== esIngreso(m)) return false;
        if (categoria && m.categoria !== categoria) return false;
        if (ambito === 'personal' && m.apartado) return false;
        if (ambito && ambito !== 'personal' && m.apartado !== ambito) return false;
        if (texto && !`${m.concepto || ''} ${m.nota || ''} ${m.categoria || ''} ${m.subcategoria || ''}`.toLowerCase().includes(texto)) return false;
        return true;
    }).sort((a, b) => (b.m.fecha || '').localeCompare(a.m.fecha || '') || b.indice - a.indice);

    const n = base.length;
    const textoTotal = `${n} ${n === 1 ? 'movimiento' : 'movimientos'}${todos ? ' en total' : ' este mes'}`;
    $('resumen-historial').textContent = texto
        ? `${filtrados.length} ${filtrados.length === 1 ? 'resultado' : 'resultados'} en todos los meses`
        : filtrados.length === n ? textoTotal : `${filtrados.length} de ${textoTotal}`;

    const lista = $('lista-gastos');
    lista.innerHTML = filtrados.length
        ? listaPorDias(filtrados, todos)
        : `<p class="estado-vacio">${n === 0 ? 'No hay movimientos este mes' : 'Ningún movimiento coincide con el filtro'}</p>`;
    conectarAcciones(lista);
}

// --- DETALLE (al pulsar una tarjeta) ---

function abrirDetalle(detalle) {
    detalleAbierto = detalle;
    const mes = inputMes.value;
    let titulo, lista, resumen;

    if (detalle.tipo === 'apartado') {
        const apartado = apartadoPorId(detalle.id);
        if (!apartado) return;
        lista = movimientosApartado(apartado, mes);
        const gastos = sumar(lista.filter(m => !esIngreso(m)));
        const devoluciones = sumar(lista.filter(esIngreso));
        titulo = `${apartado.nombre} · ${apartado.acumulado ? `hasta ${nombreMesLargo(mes)}` : nombreMesLargo(mes)}`;
        resumen = [[apartado.acumulado ? 'Gastos acumulados' : 'Gastos', gastos], ['Devoluciones', devoluciones], ['Saldo', gastos - devoluciones]];
    } else {
        const ingresos = detalle.tipo === 'ingresos';
        lista = personalesDelMes(mes).filter(m => esIngreso(m) === ingresos);
        titulo = `${ingresos ? 'Ingresos' : 'Gasto personal'} · ${nombreMesLargo(mes)}`;
        const porCategoria = {};
        lista.forEach(m => { porCategoria[m.categoria || 'Otros'] = (porCategoria[m.categoria || 'Otros'] || 0) + importe(m); });
        resumen = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]);
    }

    $('titulo-modal-detalle').textContent = titulo;
    $('resumen-categorias').innerHTML = resumen.map(([nombre, valor]) => `<span class="resumen-badge">${escaparHTML(nombre)}: ${formatoEuros(valor)}</span>`).join('');
    const filas = lista.map(m => ({ m, indice: movimientos.indexOf(m) }))
        .sort((a, b) => (b.m.fecha || '').localeCompare(a.m.fecha || '') || b.indice - a.indice);
    const variosMeses = new Set(filas.map(({ m }) => mesDe(m))).size > 1;
    const cuerpo = $('lista-detalle');
    cuerpo.innerHTML = filas.length ? listaPorDias(filas, variosMeses) : '<p class="estado-vacio">No hay movimientos</p>';
    conectarAcciones(cuerpo);
    ayudas.abrirModal(modalDetalle);
}

// --- BORRAR CON OPCIÓN DE DESHACER ---

function eliminarMovimiento(indice) {
    const [quitado] = movimientos.splice(indice, 1);
    guardar();
    renderizarGastos();
    if (detalleAbierto && !modalDetalle.classList.contains('oculto')) abrirDetalle(detalleAbierto);
    ayudas.mostrarToast('Movimiento eliminado', {
        deshacer: () => {
            movimientos.splice(Math.min(indice, movimientos.length), 0, quitado);
            guardar();
            renderizarGastos();
            if (detalleAbierto && !modalDetalle.classList.contains('oculto')) abrirDetalle(detalleAbierto);
        }
    });
}

// --- FORMULARIO ---

function rellenarCategorias(seleccionada) {
    const tipo = selectTipo.value;
    const lista = [...obtenerCategorias(tipo)];
    if (seleccionada && !lista.includes(seleccionada)) lista.push(seleccionada);
    selectCategoria.innerHTML = lista.map(c => `<option value="${escaparHTML(c)}">${escaparHTML(c)}</option>`).join('') +
        '<option value="__nueva__">+ Nueva categoría…</option>';
    selectCategoria.value = seleccionada && lista.includes(seleccionada) ? seleccionada : lista[0];
    pintarCategorias();
    pintarSubcategorias();
}

// --- SUBCATEGORÍA (opcional) ---
// Las de cada categoría son las que ya se han usado en algún movimiento (las más usadas primero),
// más las que se crean en el formulario. No hace falta gestionarlas aparte.

let subcategoria = '';
let subcategoriasNuevas = []; // creadas en el formulario abierto, aún sin guardar

function subcategoriasDe(categoria) {
    const usos = {};
    movimientos.forEach(m => {
        if (m.categoria === categoria && m.subcategoria) usos[m.subcategoria] = (usos[m.subcategoria] || 0) + 1;
    });
    const lista = Object.keys(usos).sort((a, b) => usos[b] - usos[a] || a.localeCompare(b, 'es'));
    subcategoriasNuevas.forEach(s => { if (!lista.includes(s)) lista.push(s); });
    if (subcategoria && !lista.includes(subcategoria)) lista.push(subcategoria);
    return lista;
}

function pintarSubcategorias() {
    const contenedor = $('chips-subcategoria');
    const categoria = selectCategoria.value;
    $('grupo-subcategoria').classList.toggle('oculto', !categoria || categoria === '__nueva__');
    const opciones = ['', ...subcategoriasDe(categoria)];
    contenedor.innerHTML = opciones.map(s => {
        const activo = s === subcategoria;
        return `<button type="button" class="${activo ? 'activo' : ''}" data-subcategoria="${escaparHTML(s)}" aria-pressed="${activo}">${s ? escaparHTML(s) : 'Ninguna'}</button>`;
    }).join('') + '<button type="button" class="chip-nueva" data-nueva-subcategoria>+ Nueva</button>';
}

function elegirSubcategoria(valor) {
    subcategoria = valor;
    pintarSubcategorias();
}

// "+ Nueva": se cambia por un campo de texto en la misma fila
function pedirSubcategoria(boton) {
    const campo = document.createElement('input');
    campo.type = 'text';
    campo.className = 'chip-campo';
    campo.placeholder = 'Ej. Cine';
    campo.maxLength = 40;
    campo.setAttribute('aria-label', 'Nueva subcategoría');
    boton.replaceWith(campo);
    campo.focus();
    let hecho = false;
    const terminar = guardarla => {
        if (hecho) return;
        hecho = true;
        const nombre = campo.value.trim();
        if (guardarla && nombre) {
            const existente = subcategoriasDe(selectCategoria.value).find(s => s.toLowerCase() === nombre.toLowerCase());
            if (!existente) subcategoriasNuevas.push(nombre);
            elegirSubcategoria(existente || nombre);
        } else {
            pintarSubcategorias();
        }
    };
    campo.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); terminar(true); }
        if (e.key === 'Escape') { e.preventDefault(); terminar(false); }
    });
    campo.addEventListener('blur', () => terminar(true));
}

function rellenarApartados(seleccionado) {
    selectApartado.innerHTML = '<option value="">Personal </option>' +
        obtenerApartados().map(a => `<option value="${a.id}">${escaparHTML(a.nombre)}</option>`).join('');
    selectApartado.value = seleccionado && apartadoPorId(seleccionado) ? seleccionado : '';
    actualizarAyudaApartado();
    pintarApartados();
}

function actualizarAyudaApartado() {
    const apartado = apartadoPorId(selectApartado.value);
    const ayuda = $('ayuda-apartado');
    if (!apartado) { ayuda.textContent = ''; ayuda.classList.add('oculto'); return; }
    ayuda.textContent = selectTipo.value === 'ingreso'
        ? `Se restará de "${apartado.nombre}" (por ejemplo, un Bizum que te devuelven).`
        : `Irá a "${apartado.nombre}" y no se sumará a tu gasto personal.`;
    ayuda.classList.remove('oculto');
}

// --- AUTOCOMPLETAR EL CONCEPTO ---

// Conceptos ya usados de ese tipo (los más recientes primero) como sugerencias
function rellenarSugerenciasConcepto() {
    const vistos = new Set();
    const tipo = selectTipo.value;
    const opciones = [];
    ordenarPorFecha(movimientos).reverse().forEach(m => {
        const concepto = (m.concepto || '').trim();
        if (!concepto || (tipo === 'ingreso') !== esIngreso(m) || vistos.has(concepto.toLowerCase())) return;
        vistos.add(concepto.toLowerCase());
        if (opciones.length < 300) opciones.push(`<option value="${escaparHTML(concepto)}"></option>`);
    });
    $('lista-conceptos').innerHTML = opciones.join('');
}

// Si el concepto ya se usó, se copian su categoría, apartado e importe; si no, se aplica una regla aprendida
function autocompletarConcepto() {
    if (indiceEditando !== null) return;
    const texto = inputConcepto.value.trim().toLowerCase();
    if (!texto) return;
    const tipo = selectTipo.value;
    const anterior = ordenarPorFecha(movimientos).reverse()
        .find(m => (m.concepto || '').trim().toLowerCase() === texto && (tipo === 'ingreso') === esIngreso(m));
    const origen = anterior || buscarRegla(texto, tipo);
    if (!origen) return;
    if (!categoriaTocada && origen.categoria) {
        subcategoria = anterior ? anterior.subcategoria || '' : '';
        rellenarCategorias(origen.categoria);
    }
    if (!apartadoTocado) rellenarApartados(origen.apartado || '');
    if (anterior && !inputCantidad.value) inputCantidad.value = anterior.cantidad;
}

// opciones: { indice } para editar, { plantilla } para duplicar, o nada para uno nuevo
export function abrirFormularioGasto(opciones = {}) {
    formulario.reset();
    indiceEditando = opciones.indice !== undefined ? opciones.indice : null;
    categoriaTocada = false;
    apartadoTocado = false;
    const origen = indiceEditando !== null ? movimientos[indiceEditando] : opciones.plantilla || null;

    selectTipo.value = origen ? (origen.tipo || 'gasto') : 'gasto';
    rellenarCategorias(origen ? origen.categoria : null);
    rellenarApartados(origen ? origen.apartado : '');
    inputConcepto.value = origen ? origen.concepto || '' : '';
    inputCantidad.value = origen ? origen.cantidad || '' : '';
    inputNota.value = origen ? origen.nota || '' : '';
    subcategoriasNuevas = [];
    subcategoria = origen ? origen.subcategoria || '' : '';
    pintarSubcategorias();
    // Al duplicar, la fecha es la de hoy
    inputFecha.value = indiceEditando !== null && origen.fecha ? origen.fecha : obtenerFechaHoy();
    $('grupo-recurrente').classList.toggle('oculto', indiceEditando !== null);
    rellenarSugerenciasConcepto();
    pintarTipo();
    pintarFecha();

    $('titulo-formulario-gasto').textContent = indiceEditando !== null ? 'Editar movimiento' : opciones.plantilla ? 'Duplicar movimiento' : 'Nuevo movimiento';
    $('btn-guardar-gasto').textContent = indiceEditando !== null ? 'Actualizar movimiento' : 'Guardar movimiento';
    ayudas.abrirModal(modalFormulario);
}

function cerrarFormulario() {
    indiceEditando = null;
    ayudas.cerrarModal(modalFormulario);
}

function guardarFormulario(evento) {
    evento.preventDefault();
    const cantidad = leerImporte(inputCantidad.value);
    if (!(cantidad > 0)) return inputCantidad.focus();
    const movimiento = {
        tipo: selectTipo.value,
        concepto: inputConcepto.value.trim(),
        cantidad,
        fecha: inputFecha.value,
        categoria: selectCategoria.value === '__nueva__' ? obtenerCategorias(selectTipo.value)[0] : selectCategoria.value
    };
    if (selectApartado.value) movimiento.apartado = selectApartado.value;
    if (subcategoria && movimiento.categoria === selectCategoria.value) movimiento.subcategoria = subcategoria;
    if (inputNota.value.trim()) movimiento.nota = inputNota.value.trim();
    aprenderRegla(movimiento.concepto, movimiento.tipo, movimiento.categoria, movimiento.apartado);

    let mensaje;
    if (indiceEditando !== null) {
        const anterior = movimientos[indiceEditando];
        if (anterior.recurrenteId) movimiento.recurrenteId = anterior.recurrenteId;
        movimientos[indiceEditando] = movimiento;
        mensaje = 'Movimiento actualizado';
    } else {
        if (checkRecurrente.checked) {
            const { fecha, ...plantilla } = movimiento;
            movimiento.recurrenteId = crearRecurrente({ ambito: 'gasto', datos: plantilla, fecha });
        }
        movimientos.push(movimiento);
        mensaje = checkRecurrente.checked ? 'Movimiento añadido · se repetirá cada mes' : 'Movimiento añadido';
    }

    guardar();
    inputMes.value = movimiento.fecha.substring(0, 7);
    renderizarGastos();
    cerrarFormulario();
    ayudas.mostrarToast(mensaje);
}

// --- PINTAR TODO ---

export function renderizarGastos() {
    const mes = inputMes.value || obtenerMesActual();
    if (diaFiltrado && diaFiltrado.substring(0, 7) !== mes) { soltarFiltrosDelDia(); diaFiltrado = null; } // al cambiar de mes se quita el día
    tituloMes.textContent = nombreMesLargo(mes);
    // Con el.animate la animación solo se ve al pintar: una clase de CSS se repetiría cada vez que se vuelve a la pestaña
    [tituloMes, $('totales-gastos'), document.querySelector('.balance-mes')].forEach(el => {
        el.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 350, easing: 'ease-out' });
    });
    renderizarTarjetas(mes);
    renderizarAnalisis(mes);
    rellenarFiltros();
    renderizarHistorial(mes);
    if (ayudas.alCambiar) ayudas.alCambiar();
}

// --- EXCEL ---
// El gasto general es solo el personal. Cada apartado (Hogar, etc.) va aparte: su propia hoja,
// con sus tablas y gráficas, y no se suma al gasto ni al ahorro general.
// Hojas: "Total" (personal), "Movimientos", una por apartado y una por mes.

const CABECERA_MOVIMIENTOS = ['Fecha', 'Tipo', 'Apartado', 'Categoría', 'Concepto', 'Nota', 'Importe'];

function filaCabecera(hoja, titulos, numericasDesde) {
    return hoja.anadir(titulos.map((t, i) => ({ v: t, estilo: 'cabecera', derecha: numericasDesde !== undefined && i >= numericasDesde })));
}

// Cifras clave: etiqueta y valor en dos columnas combinadas cada una
function cifrasClave(hoja, cifras) {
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
    return filaValores;
}

function nombreApartado(m) {
    const apartado = m.apartado ? apartadoPorId(m.apartado) : null;
    return apartado ? apartado.nombre : 'Personal';
}

// Lista de movimientos con filtros y totales (con fórmulas).
// alcance: 'personal' (los totales solo cuentan lo personal) o el nombre de un apartado.
// conSubcategoria: añade al final la columna "Subcategoría" (solo en la hoja Movimientos, que no lleva gráficas al lado)
function listaMovimientos(hoja, lista, alcance = 'personal', conSubcategoria = false) {
    const cabecera = filaCabecera(hoja, conSubcategoria ? [...CABECERA_MOVIMIENTOS, 'Subcategoría'] : CABECERA_MOVIMIENTOS, 6);
    if (conSubcategoria) hoja.filas[cabecera - 1][7].derecha = false;
    ordenarPorFecha(lista).forEach(m => hoja.anadir([
        { v: m.fecha, tipo: 'fecha' },
        { v: esIngreso(m) ? 'Ingreso' : 'Gasto' },
        { v: nombreApartado(m) },
        { v: m.categoria || 'Otros' },
        { v: m.concepto || 'Sin concepto' },
        { v: m.nota || '' },
        { v: esIngreso(m) ? importe(m) : -importe(m), tipo: 'dineroSigno' },
        ...(conSubcategoria ? [{ v: m.subcategoria || '' }] : [])
    ]));
    const ultima = Math.max(hoja.filaActual, cabecera + 1);
    const rango = c => `${ref(c, cabecera + 1)}:${ref(c, ultima)}`;
    hoja.filtro = `A${cabecera}:${conSubcategoria ? 'H' : 'G'}${ultima}`;
    hoja.anadir([]);

    const delAlcance = lista.filter(m => alcance === 'personal' ? !m.apartado : nombreApartado(m) === alcance);
    const entradas = sumar(delAlcance.filter(esIngreso));
    const salidas = sumar(delAlcance.filter(m => !esIngreso(m)));
    const sumaSi = tipo => `SUMIFS(${rango(6)},${rango(1)},"${tipo}",${rango(2)},"${escaparComillas(alcance === 'personal' ? 'Personal' : alcance)}")`;
    const total = (texto, f, v, tipo) => hoja.anadir([null, null, null, null, null, { v: texto, estilo: 'total' }, { f, v, tipo, estilo: 'total' }]);
    if (alcance === 'personal') {
        total('Ingresos (personal)', sumaSi('Ingreso'), entradas, 'dinero');
        total('Gasto personal', `-${sumaSi('Gasto')}`, salidas, 'dinero');
        total('Ahorro', `${sumaSi('Ingreso')}+${sumaSi('Gasto')}`, entradas - salidas, 'dineroSigno');
        if (lista.some(m => m.apartado)) hoja.anadir([null, null, null, null, { v: 'Los movimientos de los apartados no cuentan en estos totales.', estilo: 'nota' }]);
    } else {
        total('Gastos', `-${sumaSi('Gasto')}`, salidas, 'dinero');
        total('Devoluciones', sumaSi('Ingreso'), entradas, 'dinero');
        total('Neto', `-(${sumaSi('Gasto')}+${sumaSi('Ingreso')})`, salidas - entradas, 'dineroSigno');
    }
    return cabecera;
}

function escaparComillas(texto) {
    return String(texto).replace(/"/g, '""');
}

function colorCategoria(categoria) {
    const indice = obtenerCategorias('gasto').indexOf(categoria);
    return indice >= 0 && indice < COLORES_GRAFICO.length ? COLORES_GRAFICO[indice] : COLOR_OTROS;
}

// Tabla "por categoría" con su gráfica de anillo. Devuelve si se ha añadido.
function tablaCategorias(hoja, lista, { titulo, tituloGrafico, ancla, meses }) {
    const porCategoria = {};
    lista.filter(m => !esIngreso(m)).forEach(m => { porCategoria[m.categoria || 'Otros'] = (porCategoria[m.categoria || 'Otros'] || 0) + importe(m); });
    const categorias = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]);
    if (!categorias.length) return false;
    const total = categorias.reduce((s, c) => s + c[1], 0);
    // Las categorías personales llevan su color de siempre; las demás (p. ej. las de un apartado), los siguientes libres
    const usados = new Set(categorias.map(c => colorCategoria(c[0])).filter(c => c !== COLOR_OTROS));
    const libres = COLORES_GRAFICO.filter(c => !usados.has(c));
    const colores = categorias.map(c => { const color = colorCategoria(c[0]); return color !== COLOR_OTROS ? color : (libres.shift() || COLOR_OTROS); });

    hoja.anadir([]);
    hoja.anadir([{ v: titulo, estilo: 'seccion' }]);
    // En una hoja de un solo mes no tiene sentido la media al mes
    const columnas = meses > 1 ? ['Categoría', 'Total', '% del total', 'Media al mes'] : ['Categoría', 'Gastado', '% del gasto'];
    const cab = filaCabecera(hoja, columnas, 1);
    categorias.forEach(([categoria, valor]) => {
        const f = hoja.filaActual + 1;
        const fila = [{ v: categoria }, { v: valor, tipo: 'dinero' }, { f: `B${f}/SUM($B$${cab + 1}:$B$${cab + categorias.length})`, v: valor / total, tipo: 'porcentaje' }];
        if (meses > 1) fila.push({ f: `B${f}/${meses}`, v: valor / meses, tipo: 'dinero' });
        hoja.anadir(fila);
    });
    const pc = cab + 1, uc = hoja.filaActual;
    hoja.anadir([{ v: 'Total', estilo: 'total' }, { f: `SUM(B${pc}:B${uc})`, v: total, tipo: 'dinero', estilo: 'total' }]);
    if (categorias.length > 1 || meses > 1) {
        hoja.graficos.push({
            tipo: 'anillo', titulo: tituloGrafico, ancla,
            categorias: { rango: `A${pc}:A${uc}`, valores: categorias.map(c => c[0]) },
            series: [{ nombre: 'Gasto', rango: `B${pc}:B${uc}`, valores: categorias.map(c => c[1]), colores }]
        });
    }
    return true;
}

// --- HOJA "TOTAL": solo lo personal ---

function hojaTotal(meses, lista) {
    const hoja = new Hoja('Total');
    hoja.anchos = [18, 15, 16, 15, 15, 3];
    hoja.anadir([{ v: 'Gastos e ingresos', estilo: 'titulo' }]);
    hoja.anadir([{ v: `Generado el ${formatoFechaES(obtenerFechaHoy())} con Gestor de Gastos · De ${nombreHojaMes(meses[0])} a ${nombreHojaMes(meses[meses.length - 1])} · Gasto general = gasto personal (los apartados van en sus hojas)`, estilo: 'nota' }]);
    hoja.anadir([]);

    const datos = meses.map(mes => {
        const personales = personalesDelMes(mes);
        return { mes, ingresos: sumar(personales.filter(esIngreso)), gasto: sumar(personales.filter(m => !esIngreso(m))) };
    });
    const ingresos = datos.reduce((s, d) => s + d.ingresos, 0);
    const gasto = datos.reduce((s, d) => s + d.gasto, 0);

    // Las cifras clave apuntan a la fila de totales de la tabla mes a mes
    const filaTotal = 3 + 2 + 1 + 1 + 1 + datos.length + 1;
    cifrasClave(hoja, [
        { etiqueta: 'Ingresos', valor: { f: `B${filaTotal}`, v: ingresos, tipo: 'dinero' } },
        { etiqueta: 'Gasto personal', valor: { f: `C${filaTotal}`, v: gasto, tipo: 'dinero' } },
        { etiqueta: 'Ahorro', valor: { f: `D${filaTotal}`, v: ingresos - gasto, tipo: 'dineroSigno' } },
        { etiqueta: 'Tasa de ahorro', valor: { f: `IF(B${filaTotal}>0,D${filaTotal}/B${filaTotal},"")`, v: ingresos > 0 ? (ingresos - gasto) / ingresos : '', tipo: 'porcentajeSigno' } }
    ]);
    hoja.anadir([]);

    hoja.anadir([{ v: 'Mes a mes', estilo: 'seccion' }]);
    const cabecera = filaCabecera(hoja, ['Mes', 'Ingresos', 'Gasto personal', 'Ahorro', 'Tasa de ahorro'], 1);
    datos.forEach(d => {
        const f = hoja.filaActual + 1;
        hoja.anadir([
            { v: nombreHojaMes(d.mes) },
            { v: d.ingresos, tipo: 'dinero' },
            { v: d.gasto, tipo: 'dinero' },
            { f: `B${f}-C${f}`, v: d.ingresos - d.gasto, tipo: 'dineroSigno' },
            { f: `IF(B${f}>0,D${f}/B${f},"")`, v: d.ingresos > 0 ? (d.ingresos - d.gasto) / d.ingresos : '', tipo: 'porcentajeSigno' }
        ]);
    });
    const primera = cabecera + 1, ultima = hoja.filaActual;
    hoja.anadir([{ v: 'Total', estilo: 'total' },
        { f: `SUM(B${primera}:B${ultima})`, v: ingresos, tipo: 'dinero', estilo: 'total' },
        { f: `SUM(C${primera}:C${ultima})`, v: gasto, tipo: 'dinero', estilo: 'total' },
        { f: `SUM(D${primera}:D${ultima})`, v: ingresos - gasto, tipo: 'dineroSigno', estilo: 'total' },
        { f: `IF(B${filaTotal}>0,D${filaTotal}/B${filaTotal},"")`, v: ingresos > 0 ? (ingresos - gasto) / ingresos : '', tipo: 'porcentajeSigno', estilo: 'total' }]);

    const categoriasMes = { rango: `A${primera}:A${ultima}`, valores: datos.map(d => nombreHojaMes(d.mes)) };
    hoja.graficos.push({
        tipo: 'columnas', titulo: 'Ingresos y gasto personal por mes', ancla: { col: 6, fila: 3, ancho: 9, alto: 17 }, categorias: categoriasMes,
        series: [
            { nombre: 'Ingresos', rango: `B${primera}:B${ultima}`, valores: datos.map(d => d.ingresos), color: COLORES_GRAFICO[2] },
            { nombre: 'Gasto personal', rango: `C${primera}:C${ultima}`, valores: datos.map(d => d.gasto), color: COLORES_GRAFICO[1] }
        ]
    });
    hoja.graficos.push({
        tipo: 'columnas', titulo: 'Ahorro mensual', ancla: { col: 6, fila: 21, ancho: 9, alto: 15 }, sinLeyenda: true, categorias: categoriasMes,
        series: [{ nombre: 'Ahorro', rango: `D${primera}:D${ultima}`, valores: datos.map(d => d.ingresos - d.gasto), color: COLORES_GRAFICO[0], colorNegativo: COLORES_GRAFICO[7] }]
    });

    tablaCategorias(hoja, lista.filter(m => !m.apartado), {
        titulo: 'Gasto personal por categoría', tituloGrafico: 'Gasto personal por categoría',
        ancla: { col: 6, fila: 37, ancho: 9, alto: 17 }, meses: datos.length
    });

    // Resumen de los apartados (su detalle está en su propia hoja)
    const apartados = apartadosConDatos(lista);
    if (apartados.length) {
        hoja.anadir([]);
        hoja.anadir([{ v: 'Apartados (van aparte, no suman al gasto personal)', estilo: 'seccion' }]);
        filaCabecera(hoja, ['Apartado', 'Gastos', 'Devoluciones', 'Neto', 'Cómo cuenta'], 1);
        apartados.forEach(({ apartado, lista }) => {
            const f = hoja.filaActual + 1;
            const gastos = sumar(lista.filter(m => !esIngreso(m)));
            const devoluciones = sumar(lista.filter(esIngreso));
            hoja.anadir([{ v: apartado.nombre }, { v: gastos, tipo: 'dinero' }, { v: devoluciones, tipo: 'dinero' },
                { f: `B${f}-C${f}`, v: gastos - devoluciones, tipo: 'dineroSigno' }, { v: apartado.acumulado ? 'Acumulado' : 'Mensual' }]);
        });
        hoja.anadir([{ v: 'Cada apartado tiene su detalle (mes a mes, categorías y movimientos) en su propia hoja.', estilo: 'nota' }]);
    }
    return hoja;
}

function apartadosConDatos(movimientosExportados) {
    return obtenerApartados()
        .map(apartado => ({ apartado, lista: movimientosExportados.filter(m => m.apartado === apartado.id) }))
        .filter(a => a.lista.length);
}

// --- UNA HOJA POR APARTADO ---

function hojaApartado(apartado, lista, meses, parcial) {
    const hoja = new Hoja(apartado.nombre);
    // Las tablas usan las columnas A-E y la lista de movimientos A-G; las gráficas van a la derecha (columna I)
    hoja.anchos = [18, 14, 14, 16, 30, 24, 14, 3];
    const gastos = sumar(lista.filter(m => !esIngreso(m)));
    const devoluciones = sumar(lista.filter(esIngreso));
    // Meses desde el primer movimiento del apartado hasta el último mes del periodo
    const desde = lista.map(mesDe).filter(Boolean).sort()[0] || meses[0];
    const mesesApartado = meses.filter(m => m >= desde);

    hoja.anadir([{ v: apartado.nombre, estilo: 'titulo' }]);
    hoja.anadir([{ v: `Apartado: va aparte y no se suma al gasto personal · ${apartado.acumulado ? 'En la app se muestra acumulado' : 'En la app se muestra mes a mes'} · Las devoluciones (p. ej. Bizum) se restan${parcial ? ' · El acumulado empieza en el primer mes exportado' : ''}`, estilo: 'nota' }]);
    hoja.anadir([]);
    const filaTotal = 3 + 2 + 1 + 1 + 1 + mesesApartado.length + 1;
    cifrasClave(hoja, [
        { etiqueta: 'Gastos', valor: { f: `B${filaTotal}`, v: gastos, tipo: 'dinero' } },
        { etiqueta: 'Devoluciones', valor: { f: `C${filaTotal}`, v: devoluciones, tipo: 'dinero' } },
        { etiqueta: 'Neto', valor: { f: `D${filaTotal}`, v: gastos - devoluciones, tipo: 'dineroSigno' } },
        { etiqueta: 'Neto medio al mes', valor: { f: `D${filaTotal}/${mesesApartado.length}`, v: (gastos - devoluciones) / mesesApartado.length, tipo: 'dineroSigno' } }
    ]);
    hoja.anadir([]);

    hoja.anadir([{ v: 'Mes a mes', estilo: 'seccion' }]);
    const cabecera = filaCabecera(hoja, ['Mes', 'Gastos', 'Devoluciones', 'Neto', 'Acumulado'], 1);
    let acumulado = 0;
    const datos = mesesApartado.map(mes => {
        const delMes = lista.filter(m => mesDe(m) === mes);
        const g = sumar(delMes.filter(m => !esIngreso(m)));
        const d = sumar(delMes.filter(esIngreso));
        acumulado += g - d;
        return { mes, gastos: g, devoluciones: d, neto: g - d, acumulado };
    });
    datos.forEach((d, i) => {
        const f = hoja.filaActual + 1;
        hoja.anadir([
            { v: nombreHojaMes(d.mes) },
            { v: d.gastos, tipo: 'dinero' },
            { v: d.devoluciones, tipo: 'dinero' },
            { f: `B${f}-C${f}`, v: d.neto, tipo: 'dineroSigno' },
            { f: i === 0 ? `D${f}` : `E${f - 1}+D${f}`, v: d.acumulado, tipo: 'dineroSigno' }
        ]);
    });
    const primera = cabecera + 1, ultima = hoja.filaActual;
    hoja.anadir([{ v: 'Total', estilo: 'total' },
        { f: `SUM(B${primera}:B${ultima})`, v: gastos, tipo: 'dinero', estilo: 'total' },
        { f: `SUM(C${primera}:C${ultima})`, v: devoluciones, tipo: 'dinero', estilo: 'total' },
        { f: `SUM(D${primera}:D${ultima})`, v: gastos - devoluciones, tipo: 'dineroSigno', estilo: 'total' }]);

    const categoriasMes = { rango: `A${primera}:A${ultima}`, valores: datos.map(d => nombreHojaMes(d.mes)) };
    const series = [{ nombre: 'Gastos', rango: `B${primera}:B${ultima}`, valores: datos.map(d => d.gastos), color: COLORES_GRAFICO[1] }];
    if (devoluciones > 0) series.push({ nombre: 'Devoluciones', rango: `C${primera}:C${ultima}`, valores: datos.map(d => d.devoluciones), color: COLORES_GRAFICO[2] });
    hoja.graficos.push({ tipo: 'columnas', titulo: `${apartado.nombre}: gastos y devoluciones por mes`, ancla: { col: 8, fila: 3, ancho: 8, alto: 17 }, sinLeyenda: series.length === 1, categorias: categoriasMes, series });
    hoja.graficos.push(apartado.acumulado
        ? { tipo: 'lineas', titulo: `${apartado.nombre}: saldo acumulado`, ancla: { col: 8, fila: 21, ancho: 8, alto: 15 }, sinLeyenda: true, categorias: categoriasMes,
            series: [{ nombre: 'Acumulado', rango: `E${primera}:E${ultima}`, valores: datos.map(d => d.acumulado), color: COLORES_GRAFICO[0], puntos: true }] }
        : { tipo: 'columnas', titulo: `${apartado.nombre}: neto por mes`, ancla: { col: 8, fila: 21, ancho: 8, alto: 15 }, sinLeyenda: true, categorias: categoriasMes,
            series: [{ nombre: 'Neto', rango: `D${primera}:D${ultima}`, valores: datos.map(d => d.neto), color: COLORES_GRAFICO[0], colorNegativo: COLORES_GRAFICO[2] }] });

    tablaCategorias(hoja, lista, {
        titulo: 'Gastos por categoría', tituloGrafico: `${apartado.nombre}: gastos por categoría`,
        ancla: { col: 8, fila: 37, ancho: 8, alto: 17 }, meses: mesesApartado.length
    });

    hoja.anadir([]);
    hoja.anadir([{ v: 'Movimientos', estilo: 'seccion' }]);
    listaMovimientos(hoja, lista, apartado.nombre);
    return hoja;
}

// --- UNA HOJA POR MES ---

function hojaMes(mes, lista) {
    const hoja = new Hoja(nombreHojaMes(mes));
    hoja.anchos = [12, 10, 14, 16, 30, 26, 14, 3];
    const personales = lista.filter(m => !m.apartado);
    const ingresos = sumar(personales.filter(esIngreso));
    const gastoPersonal = sumar(personales.filter(m => !esIngreso(m)));

    hoja.anadir([{ v: nombreHojaMes(mes), estilo: 'titulo' }]);
    hoja.anadir([{ v: `${lista.length} ${lista.length === 1 ? 'movimiento' : 'movimientos'} · Gasto general = gasto personal`, estilo: 'nota' }]);
    hoja.anadir([]);
    cifrasClave(hoja, [
        { etiqueta: 'Ingresos', valor: { v: ingresos, tipo: 'dinero' } },
        { etiqueta: 'Gasto personal', valor: { v: gastoPersonal, tipo: 'dinero' } },
        { etiqueta: 'Ahorro', valor: { v: ingresos - gastoPersonal, tipo: 'dineroSigno' } },
        { etiqueta: 'Tasa de ahorro', valor: { v: ingresos > 0 ? (ingresos - gastoPersonal) / ingresos : '', tipo: 'porcentajeSigno' } }
    ]);

    tablaCategorias(hoja, personales, {
        titulo: 'Gasto personal por categoría', tituloGrafico: `Gasto personal · ${nombreHojaMes(mes).toLowerCase()}`,
        ancla: { col: 8, fila: 3, ancho: 7, alto: 16 }, meses: 1
    });

    // Apartados de este mes, aparte
    const conApartado = lista.filter(m => m.apartado);
    if (conApartado.length) {
        hoja.anadir([]);
        hoja.anadir([{ v: 'Apartados (aparte del gasto personal)', estilo: 'seccion' }]);
        filaCabecera(hoja, ['Apartado', 'Gastos', 'Devoluciones', 'Neto'], 1);
        obtenerApartados().forEach(apartado => {
            const delApartado = conApartado.filter(m => m.apartado === apartado.id);
            if (!delApartado.length) return;
            const f = hoja.filaActual + 1;
            const g = sumar(delApartado.filter(m => !esIngreso(m)));
            const d = sumar(delApartado.filter(esIngreso));
            hoja.anadir([{ v: apartado.nombre }, { v: g, tipo: 'dinero' }, { v: d, tipo: 'dinero' }, { f: `B${f}-C${f}`, v: g - d, tipo: 'dineroSigno' }]);
        });
    }

    hoja.anadir([]);
    hoja.anadir([{ v: 'Movimientos', estilo: 'seccion' }]);
    listaMovimientos(hoja, lista, 'personal');
    return hoja;
}

// Hojas del Excel de gastos. rango: { desde, hasta } en AAAA-MM; sin rango, todo el historial
export function hojasExcelGastos(rango = null) {
    const lista = movimientos.filter(m => enRangoDeMeses(m.fecha, rango));
    if (lista.length === 0) return null;
    // Todos los meses entre el primero y el último con movimientos (también los vacíos, para las gráficas)
    const ordenados = lista.filter(m => /^\d{4}-\d{2}/.test(m.fecha || '')).map(mesDe).sort();
    const meses = [];
    if (ordenados.length) for (let m = ordenados[0]; m <= ordenados[ordenados.length - 1]; m = sumarMeses(m, 1)) meses.push(m);
    if (!meses.length) meses.push(obtenerMesActual());

    const total = hojaTotal(meses, lista);
    const todos = new Hoja('Movimientos');
    const conSubcategoria = lista.some(m => m.subcategoria);
    todos.anchos = conSubcategoria ? [12, 10, 14, 16, 30, 26, 14, 16] : [12, 10, 14, 16, 30, 26, 14];
    todos.congelarFilas = 1;
    listaMovimientos(todos, lista, 'personal', conSubcategoria);

    const parcial = lista.length < movimientos.length;
    const porApartado = apartadosConDatos(lista).map(a => hojaApartado(a.apartado, a.lista, meses, parcial));
    const porMes = agruparPorMes(lista).filter(g => g.mes !== 'sin-fecha').map(g => hojaMes(g.mes, g.elementos));
    return [total, todos, ...porApartado, ...porMes];
}

// --- INICIO ---

function cambiarMes(incremento) {
    inputMes.value = sumarMeses(inputMes.value || obtenerMesActual(), incremento);
    renderizarGastos();
}

export function iniciarGastos(funcionesAyuda) {
    ayudas = funcionesAyuda;
    inputMes.value = obtenerMesActual();

    // Migración única de los datos antiguos (Hogar -> apartado)
    if (!localStorage.getItem('migracionApartados')) {
        movimientos = migrarMovimientos(movimientos);
        guardar();
        localStorage.setItem('migracionApartados', '1');
    }

    // Cambiar de mes: flechas, selector y deslizar sobre el título
    $('btn-mes-anterior').addEventListener('click', () => cambiarMes(-1));
    $('btn-mes-siguiente').addEventListener('click', () => cambiarMes(1));
    inputMes.addEventListener('change', renderizarGastos);
    let inicioX = null;
    const zona = $('zona-swipe-mes');
    zona.addEventListener('touchstart', e => { inicioX = e.changedTouches[0].clientX; }, { passive: true });
    zona.addEventListener('touchend', e => {
        if (inicioX === null) return;
        const dx = e.changedTouches[0].clientX - inicioX;
        inicioX = null;
        if (Math.abs(dx) > 50) cambiarMes(dx < 0 ? 1 : -1);
    }, { passive: true });

    // Tarjetas fijas
    $('btn-ver-personal').addEventListener('click', () => abrirDetalle({ tipo: 'personal' }));
    $('btn-ver-ingresos').addEventListener('click', () => abrirDetalle({ tipo: 'ingresos' }));

    // Desplegables
    [['cabecera-historial', 'contenedor-acordeon', 'icono-flecha']].forEach(([cabecera, contenedor, flecha]) => {
        $(cabecera).addEventListener('click', () => {
            const abierto = $(contenedor).classList.toggle('abierto');
            $(flecha).style.transform = abierto ? 'rotate(180deg)' : 'rotate(0deg)';
        });
    });

    // Filtros del historial
    $('filtro-mov-texto').addEventListener('input', () => renderizarHistorial(inputMes.value));
    FILTROS_MOV.forEach(id => $(id).addEventListener('change', () => { pintarFiltros(); renderizarHistorial(inputMes.value); }));
    $('btn-filtros-mov').addEventListener('click', () => {
        const abierto = $('panel-filtros-mov').classList.toggle('oculto') === false;
        $('btn-filtros-mov').classList.toggle('activo', abierto);
        $('btn-filtros-mov').setAttribute('aria-expanded', String(abierto));
    });
    // Botón "Totales": muestra u oculta lo gastado e ingresado cada día (oculto al principio; se recuerda)
    const botonTotales = $('btn-totales-dia');
    const fijarTotales = ver => {
        document.documentElement.classList.toggle('ver-totales-dia', ver);
        botonTotales.classList.toggle('activo', ver);
        botonTotales.setAttribute('aria-pressed', String(ver));
    };
    let verTotales = false;
    try { verTotales = localStorage.getItem('totalesPorDia') === '1'; } catch (error) { /* sin acceso */ }
    fijarTotales(verTotales);
    botonTotales.addEventListener('click', () => {
        verTotales = !verTotales;
        fijarTotales(verTotales);
        try { verTotales ? localStorage.setItem('totalesPorDia', '1') : localStorage.removeItem('totalesPorDia'); } catch (error) { /* sin acceso */ }
    });

    $('btn-quitar-filtros-mov').addEventListener('click', () => {
        FILTROS_MOV.forEach(id => { $(id).value = ''; });
        filtrosDelDia = null; // ya se han quitado todos
        filtrarPorDia(null);
    });
    $('btn-quitar-filtro-dia').addEventListener('click', () => filtrarPorDia(null));


    // Análisis
    document.querySelectorAll('#selector-analisis button').forEach(btn => btn.addEventListener('click', () => {
        modoAnalisis = btn.getAttribute('data-modo');
        localStorage.setItem('modoAnalisisGastos', modoAnalisis);
        renderizarAnalisis(inputMes.value);
    }));

    // Formulario
    selectTipo.addEventListener('change', () => { subcategoria = ''; rellenarCategorias(null); actualizarAyudaApartado(); rellenarSugerenciasConcepto(); autocompletarConcepto(); });
    selectApartado.addEventListener('change', () => { apartadoTocado = true; actualizarAyudaApartado(); });
    inputConcepto.addEventListener('input', autocompletarConcepto);
    inputConcepto.addEventListener('change', autocompletarConcepto);
    selectCategoria.addEventListener('change', () => {
        categoriaTocada = true;
        subcategoria = '';
        pintarSubcategorias();
        if (selectCategoria.value !== '__nueva__') return;
        const nombre = prompt('Nombre de la nueva categoría:');
        rellenarCategorias(nombre && nombre.trim() ? asegurarCategoria(selectTipo.value, nombre) : null);
    });
    $('btn-config-desde-formulario').addEventListener('click', abrirConfiguracion);
    $('chips-subcategoria').addEventListener('click', e => {
        const nueva = e.target.closest('[data-nueva-subcategoria]');
        if (nueva) return pedirSubcategoria(nueva);
        const boton = e.target.closest('[data-subcategoria]');
        if (boton) elegirSubcategoria(boton.getAttribute('data-subcategoria'));
    });
    formulario.addEventListener('submit', guardarFormulario);
    $('btn-cerrar-formulario').addEventListener('click', cerrarFormulario);
    modalFormulario.addEventListener('click', (e) => { if (e.target === modalFormulario) cerrarFormulario(); });
    $('btn-cerrar-detalle').addEventListener('click', () => { detalleAbierto = null; ayudas.cerrarModal(modalDetalle); });
    modalDetalle.addEventListener('click', (e) => { if (e.target === modalDetalle) { detalleAbierto = null; ayudas.cerrarModal(modalDetalle); } });

    iniciarReglas({ nombreApartado: id => { const a = apartadoPorId(id); return a ? a.nombre : ''; } });
    renderizarGastos();
}
