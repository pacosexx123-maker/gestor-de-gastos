// Gastos e ingresos: periodo (uno o varios meses), tarjetas (con comparación con el mes anterior), apartados
// (gastos que van aparte, como "Hogar"), y cuatro vistas: Lista con filtros, Calendario, 12 meses y Categorías,
// y los movimientos que crea, cambia o borra el formulario (formulario-movimiento.js), con deshacer.

import { leerDato, guardarDato, nuevoId } from './datos.js?v=58';
import {
    obtenerFechaHoy, obtenerMesActual, sumarMeses, nombreMesCorto, nombreMesLargo, formatoFechaES,
    formatoNumero, formatoEuros, formatoEurosVisible, formatoPorcentaje, escaparHTML, formatoImporte, modoDiscreto, diasDelMes
} from './utils.js?v=58';
import { agruparPorMes, ordenarPorFecha, Hoja, ref, nombreHojaMes, COLORES_GRAFICO, COLOR_OTROS } from './excel.js?v=58';
import { obtenerCategorias, obtenerApartados, apartadoPorId, asegurarApartado } from './configuracion.js?v=58';
import { iniciarReglas } from './reglas.js?v=58';
import { chipsDesdeSelect } from './selectores.js?v=58';
import { conectarFilasDeslizables } from './filas-deslizables.js?v=58';
import { etiquetaDia, enRangoDeMeses } from './utils.js?v=58';
import { iconoCategoria } from './iconos-categoria.js?v=58';
import { iniciarFormularioMovimiento, abrirFormularioMovimiento } from './formulario-movimiento.js?v=58';
import { comprobarAvisosGrupos, obtenerGrupos, grupoPorId, grupoDeCategoria, grupoDeMovimiento, esSalidaPersonal, gastoPorGrupo } from './grupos.js?v=58';
import { asignadoDe, operacionesDe, quitarOperacionesDe, nombresOperaciones } from './pendiente-inversion.js?v=58';

const ICONO = {
    eliminar: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    duplicar: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    hogar: '<svg viewBox="0 0 24 24"><path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    apartado: '<svg viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
    editar: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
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
const modalDetalle = $('modal-detalle');

let movimientos = leerDato('movimientos');
let presupuestos = leerDato('presupuestos');
let detalleAbierto = null; // { tipo: 'personal' | 'ingresos' | 'apartado', id }
let ambitoAnalisis = localStorage.getItem('ambitoAnalisisGastos') || 'personal'; // 'personal', 'todo' o el id de un apartado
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

// Los movimientos de inversión llevan un id: las compras que se hagan con ese dinero apuntan a él
function conId(m) {
    return m && m.tipo === 'inversion' && !m.id ? { ...m, id: nuevoId() } : m;
}

export function anadirMovimientos(lista) {
    movimientos.push(...lista.map(conId));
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

// --- PERIODO: UNO O VARIOS MESES (como en Resumen) ---
// mesesVista es lo elegido; el input oculto guarda el último mes (lo usan el desglose y quien cambia de mes desde fuera).

const MESES_NOMBRE = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS_MAY = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

let mesesVista = [obtenerMesActual()];
const panelMeses = { abierto: false, modo: 'uno', borrador: [], anio: 0 };
const VISTAS = ['lista', 'calendario', 'meses', 'categorias'];
let vista = VISTAS.includes(localStorage.getItem('vistaGastos')) ? localStorage.getItem('vistaGastos') : 'lista';
let grupoFiltro = ''; // pastilla de grupo en la Lista ('' = Todos)
let diaElegido = null; // día tocado en el Calendario

const nombreMes = mes => {
    const [anio, numero] = mes.split('-');
    return `${MESES_NOMBRE[Number(numero) - 1]}${anio !== obtenerMesActual().substring(0, 4) ? ` ${anio}` : ''}`;
};
const seguidosMeses = meses => meses.every((m, i) => i === 0 || sumarMeses(meses[i - 1], 1) === m);

function textoPeriodo() {
    if (mesesVista.length === 1) return nombreMes(mesesVista[0]);
    const corto = m => MESES_CORTOS_MAY[Number(m.split('-')[1]) - 1];
    if (seguidosMeses(mesesVista)) return `${corto(mesesVista[0])} – ${corto(mesesVista[mesesVista.length - 1])}`;
    return `${mesesVista.length} meses`;
}

function elegirMesesGastos(meses) {
    const actual = obtenerMesActual();
    mesesVista = [...new Set(meses)].filter(m => m <= actual).sort();
    if (!mesesVista.length) mesesVista = [actual];
    inputMes.value = mesesVista[mesesVista.length - 1];
    panelMeses.abierto = false;
    diaElegido = null;
    renderizarGastos();
}

function pintarPeriodo() {
    tituloMes.textContent = textoPeriodo();
    const uno = mesesVista.length === 1;
    $('g-mes-anterior').disabled = !uno;
    $('g-mes-siguiente').disabled = !uno || mesesVista[0] >= obtenerMesActual();
    $('g-periodo-boton').setAttribute('aria-expanded', String(panelMeses.abierto));
    $('g-periodo-boton').classList.toggle('abierto', panelMeses.abierto);
    $('g-panel-meses').classList.toggle('oculto', !panelMeses.abierto);
    if (panelMeses.abierto) pintarPanelMeses();
}

function pintarPanelMeses() {
    const varios = panelMeses.modo === 'varios';
    const marcados = varios ? panelMeses.borrador : mesesVista;
    const actual = obtenerMesActual();
    document.querySelectorAll('[data-g-modo-meses]').forEach(b => {
        const activo = b.getAttribute('data-g-modo-meses') === panelMeses.modo;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    $('g-anio-texto').textContent = panelMeses.anio;
    $('g-anio-siguiente').disabled = String(panelMeses.anio) >= actual.substring(0, 4);
    $('g-rejilla-meses').innerHTML = MESES_CORTOS_MAY.map((nombre, i) => {
        const mes = `${panelMeses.anio}-${String(i + 1).padStart(2, '0')}`;
        const marcado = marcados.includes(mes);
        return `<button type="button" data-mes="${mes}" class="${marcado ? 'activo' : ''}${mes === actual ? ' actual' : ''}" aria-pressed="${marcado}" ${mes > actual ? 'disabled' : ''}>${nombre.toLowerCase()}</button>`;
    }).join('');
    $('g-meses-elegidos').classList.toggle('oculto', !varios);
    $('g-meses-elegidos').textContent = panelMeses.borrador.length === 1 ? '1 mes elegido' : `${panelMeses.borrador.length} meses elegidos`;
    $('g-acciones-meses').classList.toggle('oculto', !varios);
    $('g-meses-aceptar').textContent = `Aceptar (${panelMeses.borrador.length})`;
    $('g-meses-aceptar').disabled = panelMeses.borrador.length === 0;
}

function abrirPanelMesesGastos(abrir) {
    panelMeses.abierto = abrir;
    if (abrir) {
        panelMeses.modo = mesesVista.length > 1 ? 'varios' : 'uno';
        panelMeses.borrador = [...mesesVista];
        panelMeses.anio = Number(mesesVista[mesesVista.length - 1].substring(0, 4));
    }
    pintarPeriodo();
}

function conectarPeriodo() {
    $('g-periodo-boton').addEventListener('click', () => abrirPanelMesesGastos(!panelMeses.abierto));
    $('g-mes-anterior').addEventListener('click', () => { if (mesesVista.length === 1) elegirMesesGastos([sumarMeses(mesesVista[0], -1)]); });
    $('g-mes-siguiente').addEventListener('click', () => {
        if (mesesVista.length === 1 && mesesVista[0] < obtenerMesActual()) elegirMesesGastos([sumarMeses(mesesVista[0], 1)]);
    });
    document.querySelectorAll('[data-g-modo-meses]').forEach(b => b.addEventListener('click', () => {
        panelMeses.modo = b.getAttribute('data-g-modo-meses');
        if (panelMeses.modo === 'varios') panelMeses.borrador = [...mesesVista];
        pintarPanelMeses();
    }));
    $('g-anio-anterior').addEventListener('click', () => { panelMeses.anio -= 1; pintarPanelMeses(); });
    $('g-anio-siguiente').addEventListener('click', () => {
        if (String(panelMeses.anio) < obtenerMesActual().substring(0, 4)) { panelMeses.anio += 1; pintarPanelMeses(); }
    });
    $('g-rejilla-meses').addEventListener('click', e => {
        const boton = e.target.closest('[data-mes]');
        if (!boton || boton.disabled) return;
        const mes = boton.getAttribute('data-mes');
        if (panelMeses.modo === 'uno') return elegirMesesGastos([mes]);
        panelMeses.borrador = panelMeses.borrador.includes(mes) ? panelMeses.borrador.filter(m => m !== mes) : [...panelMeses.borrador, mes].sort();
        pintarPanelMeses();
    });
    $('g-meses-borrar').addEventListener('click', () => { panelMeses.borrador = []; pintarPanelMeses(); });
    $('g-meses-cancelar').addEventListener('click', () => abrirPanelMesesGastos(false));
    $('g-meses-aceptar').addEventListener('click', () => { if (panelMeses.borrador.length) elegirMesesGastos(panelMeses.borrador); });
}

const enPeriodo = m => mesesVista.includes(mesDe(m));

// --- TARJETAS DEL PERIODO (ingresos, gasto personal y una por apartado) ---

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

function renderizarTarjetas() {
    const personales = movimientos.filter(m => !m.apartado && enPeriodo(m));
    const ingresos = sumar(personales.filter(esIngreso));
    const gastos = sumar(personales.filter(m => !esIngreso(m)));
    $('ingresos-totales').textContent = formatoImporte(ingresos);
    $('gasto-total').textContent = formatoImporte(gastos);
    const uno = mesesVista.length === 1;
    const pie = uno ? 'Del mes' : 'Del periodo';
    document.querySelectorAll('#btn-ver-ingresos .total-pie, #btn-ver-personal .total-pie').forEach(p => { p.firstChild.textContent = `${pie} · Ver desglose `; });
    if (uno) {
        const mesAnterior = sumarMeses(mesesVista[0], -1);
        const anteriores = personalesDelMes(mesAnterior);
        comparacion($('comparacion-ingresos'), ingresos, sumar(anteriores.filter(esIngreso)), mesAnterior, false);
        comparacion($('comparacion-gastos'), gastos, sumar(anteriores.filter(m => !esIngreso(m))), mesAnterior, true);
    } else {
        ['comparacion-ingresos', 'comparacion-gastos'].forEach(id => { $(id).textContent = ''; $(id).className = 'comparacion'; });
    }

    // Una tarjeta por apartado (los acumulados suman todo hasta el último mes elegido)
    const contenedor = $('totales-gastos');
    contenedor.querySelectorAll('.tarjeta-apartado').forEach(t => t.remove());
    obtenerApartados().forEach((apartado, indice) => {
        const lista = movimientosDeApartado(apartado);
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
            <span class="total-pie">${apartado.acumulado ? 'Acumulado' : pie} · Ver desglose ${ICONO.flecha}</span>`;
        tarjeta.addEventListener('click', () => abrirDetalle({ tipo: 'apartado', id: apartado.id }));
        contenedor.appendChild(tarjeta);
    });
}

// Movimientos de un apartado en el periodo: acumulado, todo hasta el último mes; si no, los meses elegidos
function movimientosDeApartado(apartado) {
    const ultimo = mesesVista[mesesVista.length - 1];
    return movimientos.filter(m => m.apartado === apartado.id && (apartado.acumulado ? mesDe(m) <= ultimo : enPeriodo(m)));
}

// --- FILAS DE MOVIMIENTOS (Lista, Calendario y desglose) ---

// Color de un apartado: el mismo que su tarjeta
function colorApartado(id) {
    const indice = obtenerApartados().findIndex(a => a.id === id);
    return indice >= 0 ? COLORES_APARTADO[indice % COLORES_APARTADO.length][0] : 'var(--serie-otros)';
}

// Color y nombre del "grupo" de un movimiento: su grupo de gasto, "Ingreso" o su apartado
function grupoVisible(m) {
    const apartado = m.apartado ? apartadoPorId(m.apartado) : null;
    if (apartado) return { nombre: apartado.nombre, color: colorApartado(apartado.id) };
    if (esIngreso(m)) return { nombre: 'Ingreso', color: 'var(--ingreso)' };
    const grupo = grupoPorId(grupoDeMovimiento(m));
    return grupo ? { nombre: grupo.nombre, color: grupo.color } : { nombre: '', color: 'var(--serie-otros)' };
}

// Un movimiento: tocarlo lo edita; deslizándolo a la izquierda aparecen Duplicar, Editar y Eliminar
function filaMovimiento(m, indice) {
    const grupo = grupoVisible(m);
    const categoria = m.categoria || 'Otros';
    const nombreCategoria = m.subcategoria ? `${categoria} › ${m.subcategoria}` : categoria;
    const linea = [nombreCategoria !== grupo.nombre ? nombreCategoria : '', grupo.nombre].filter(Boolean).join(' · ');
    const ingreso = esIngreso(m);
    return `
        <div class="mov" data-indice="${indice}" data-ancho-acciones="216">
            <div class="mov-acciones g-mov-acciones">
                <button type="button" class="mov-accion mov-accion-duplicar" data-accion="duplicar" data-indice="${indice}" tabindex="-1">${ICONO.duplicar}<span>Duplicar</span></button>
                <button type="button" class="mov-accion mov-accion-editar" data-accion="editar" data-indice="${indice}" tabindex="-1">${ICONO.editar}<span>Editar</span></button>
                <button type="button" class="mov-accion mov-accion-eliminar" data-accion="eliminar" data-indice="${indice}" tabindex="-1">${ICONO.eliminar}<span>Eliminar</span></button>
            </div>
            <button type="button" class="mov-fila g-mov-fila" title="Editar (desliza a la izquierda para más opciones)">
                <span class="g-mov-icono" style="--color-grupo:${grupo.color}" aria-hidden="true">${iconoCategoria(categoria)}</span>
                <span class="mov-texto g-mov-texto">
                    <b>${escaparHTML(m.concepto || nombreCategoria)}</b>
                    <small><i class="g-punto" style="background:${grupo.color}" aria-hidden="true"></i><span>${escaparHTML(linea)}</span>${m.recurrenteId ? `<span class="pildora pildora-recurrente" title="Se repite cada mes">${ICONO.repetir}</span>` : ''}</small>
                    ${m.nota ? `<small class="nota-movimiento">${escaparHTML(m.nota)}</small>` : ''}
                </span>
                <span class="mov-importe g-mov-importe${ingreso ? ' g-importe-ingreso' : ''}">${ingreso ? '+' : '−'}${formatoEuros(importe(m))}</span>
            </button>
        </div>`;
}

function fechaRelativa(dias) {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + dias);
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

// "Hoy · viernes 5", "Ayer · jueves 4" o "Sáb 28 nov"
function tituloDia(fecha) {
    const [a, mm, d] = fecha.split('-').map(Number);
    const semana = DIAS_LARGOS[new Date(a, mm - 1, d).getDay()];
    if (fecha === fechaRelativa(0)) return `Hoy · ${semana} ${d}`;
    if (fecha === fechaRelativa(-1)) return `Ayer · ${semana} ${d}`;
    return etiquetaDia(fecha, true);
}

// "Sábado 28 de noviembre"
function fechaLarga(fecha) {
    const [a, mm, d] = fecha.split('-').map(Number);
    const semana = DIAS_LARGOS[new Date(a, mm - 1, d).getDay()];
    return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} ${d} de ${MESES_NOMBRE[mm - 1].toLowerCase()}${a !== new Date().getFullYear() ? ` de ${a}` : ''}`;
}

// filas: [{ m, indice }] de la más reciente a la más antigua, agrupadas por día con lo que suma cada día
function listaPorDias(filas) {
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
            ingresado > 0 ? `<span class="g-importe-ingreso">+${formatoEuros(ingresado)}</span>` : ''
        ].join('');
        return `<div class="mov-dia">
            <h4 class="mov-dia-titulo"><span>${tituloDia(fecha)}</span><span class="mov-dia-total">${totales}</span></h4>
            ${delDia.map(({ m, indice }) => filaMovimiento(m, indice)).join('')}
        </div>`;
    }).join('');
}

function conectarAcciones(contenedor) {
    conectarFilasDeslizables(contenedor, {
        alTocar: indice => { ayudas.cerrarModal(modalDetalle); abrirFormularioGasto({ indice }); },
        alAccion: (accion, indice) => {
            if (accion === 'editar') { ayudas.cerrarModal(modalDetalle); abrirFormularioGasto({ indice }); }
            if (accion === 'duplicar') { ayudas.cerrarModal(modalDetalle); abrirFormularioGasto({ plantilla: movimientos[indice] }); }
            if (accion === 'eliminar' && confirm('¿Eliminar este movimiento?')) eliminarMovimiento(indice);
        }
    });
}

// --- LISTA ---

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

    // Cuenta: solo si hay cuentas en Resumen
    const cuentas = leerDato('cuentas');
    const selectCuenta = $('filtro-mov-cuenta');
    const cuenta = selectCuenta.value;
    selectCuenta.innerHTML = '<option value="">Todas</option>' + cuentas.map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`).join('');
    selectCuenta.value = cuentas.some(c => c.id === cuenta) ? cuenta : '';
    $('grupo-filtro-cuenta').classList.toggle('oculto', !cuentas.length);
    pintarFiltros();
}

// Botones del panel de filtros (los <select> ocultos guardan el valor)
const FILTROS_MOV = ['filtro-mov-periodo', 'filtro-mov-tipo', 'filtro-mov-ambito', 'filtro-mov-categoria', 'filtro-mov-cuenta'];
const pintoresFiltros = [
    chipsDesdeSelect($('filtro-mov-periodo'), $('chips-filtro-periodo')),
    chipsDesdeSelect($('filtro-mov-tipo'), $('chips-filtro-tipo')),
    chipsDesdeSelect($('filtro-mov-ambito'), $('chips-filtro-ambito')),
    chipsDesdeSelect($('filtro-mov-categoria'), $('chips-filtro-categoria'), {
        color: valor => {
            if (!valor) return null;
            if (obtenerCategorias('ingreso').includes(valor) && !obtenerCategorias('gasto').includes(valor)) return 'var(--ingreso)';
            const grupo = grupoPorId(valor === 'Inversión' ? 'inversion' : grupoDeCategoria(valor));
            return grupo ? grupo.color : null;
        }
    }),
    chipsDesdeSelect($('filtro-mov-cuenta'), $('chips-filtro-cuenta'))
];

function pintarFiltros() {
    pintoresFiltros.forEach(pintar => pintar());
    const activos = FILTROS_MOV.filter(id => $(id).value).length;
    const contador = $('num-filtros-mov');
    contador.textContent = activos;
    contador.classList.toggle('oculto', activos === 0);
    $('btn-filtros-mov').classList.toggle('con-filtros', activos > 0);
    $('btn-filtros-mov').setAttribute('aria-label', activos ? `Filtros (${activos} activos)` : 'Filtros');
    $('btn-quitar-filtros-mov').classList.toggle('oculto', activos === 0);
}

function pintarPildorasGrupos() {
    if (grupoFiltro && !grupoPorId(grupoFiltro)) grupoFiltro = '';
    const opciones = [{ id: '', nombre: 'Todos' }, ...obtenerGrupos()];
    $('g-pildoras-grupos').innerHTML = opciones.map(g => {
        const activo = g.id === grupoFiltro;
        return `<button type="button" class="g-pildora${activo ? ' activo' : ''}" data-grupo-filtro="${escaparHTML(g.id)}" aria-pressed="${activo}">${g.color ? `<i class="g-punto" style="background:${g.color}" aria-hidden="true"></i>` : ''}${escaparHTML(g.nombre)}</button>`;
    }).join('');
}

function pasaFiltros(m) {
    const tipo = $('filtro-mov-tipo').value;
    const categoria = $('filtro-mov-categoria').value;
    const ambito = $('filtro-mov-ambito').value;
    const cuenta = $('filtro-mov-cuenta').value;
    const texto = $('filtro-mov-texto').value.trim().toLowerCase();
    if (grupoFiltro && (!esSalidaPersonal(m) || grupoDeMovimiento(m) !== grupoFiltro)) return false;
    if (tipo === 'ingreso' && !esIngreso(m)) return false;
    if (tipo === 'inversion' && m.tipo !== 'inversion') return false;
    if (tipo === 'gasto' && (esIngreso(m) || m.tipo === 'inversion')) return false;
    if (categoria && m.categoria !== categoria) return false;
    if (ambito === 'personal' && m.apartado) return false;
    if (ambito && ambito !== 'personal' && m.apartado !== ambito) return false;
    if (cuenta && m.cuentaId !== cuenta) return false;
    if (texto && !`${m.concepto || ''} ${m.nota || ''} ${m.categoria || ''} ${m.subcategoria || ''}`.toLowerCase().includes(texto)) return false;
    return true;
}

function renderizarLista() {
    pintarPildorasGrupos();
    const texto = $('filtro-mov-texto').value.trim();
    // Al buscar se mira en todos los meses: lo normal es querer encontrarlo esté donde esté
    const todos = $('filtro-mov-periodo').value === 'todos' || texto !== '';
    const base = movimientos.map((m, indice) => ({ m, indice })).filter(({ m }) => todos || enPeriodo(m));
    const filtrados = base.filter(({ m }) => pasaFiltros(m))
        .sort((a, b) => (b.m.fecha || '').localeCompare(a.m.fecha || '') || b.indice - a.indice);
    const n = base.length;
    const resumen = $('resumen-historial');
    resumen.textContent = texto
        ? `${filtrados.length} ${filtrados.length === 1 ? 'resultado' : 'resultados'} en todos los meses`
        : filtrados.length === n ? '' : `${filtrados.length} de ${n} movimientos`;
    resumen.classList.toggle('oculto', !resumen.textContent);
    const lista = $('lista-gastos');
    lista.innerHTML = filtrados.length
        ? listaPorDias(filtrados)
        : `<p class="estado-vacio">${n === 0 ? 'No hay movimientos en este periodo' : 'Ningún movimiento coincide con el filtro'}</p>`;
    conectarAcciones(lista);
}

// --- CALENDARIO ---
// Lo que sale cada día del gasto personal (gastos e inversiones, sin apartados), como los grupos.

const DIAS_CABECERA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const TONOS_CALENDARIO = 4;

// Importe corto para que quepa en la casilla
function importeCorto(valor) {
    if (modoDiscreto()) return '•••';
    if (valor >= 10000) return `${formatoNumero(valor / 1000, 0)}k`;
    return formatoNumero(valor, valor >= 100 || Number.isInteger(valor) ? 0 : 2).replace(/,00$/, '');
}

// Días ya vividos del periodo (el mes en curso, hasta hoy)
function diasDelPeriodo() {
    const actual = obtenerMesActual();
    return mesesVista.reduce((s, mes) => s + (mes < actual ? diasDelMes(mes) : mes === actual ? Number(obtenerFechaHoy().substring(8)) : 0), 0);
}

function renderizarCalendario() {
    const totales = {};
    movimientos.forEach(m => {
        if (esSalidaPersonal(m) && enPeriodo(m)) totales[m.fecha] = (totales[m.fecha] || 0) + importe(m);
    });
    const total = Object.values(totales).reduce((a, b) => a + b, 0);
    const maximo = Math.max(0, ...Object.values(totales));
    const dias = diasDelPeriodo();
    const hoy = obtenerFechaHoy();
    if (diaElegido && !mesesVista.includes(diaElegido.substring(0, 7))) diaElegido = null;

    const mesHTML = mes => {
        const [anio, numMes] = mes.split('-').map(Number);
        const hueco = (new Date(anio, numMes - 1, 1).getDay() + 6) % 7; // lunes = 0
        const casillas = [];
        for (let i = 0; i < hueco; i++) casillas.push('<span class="cal-dia cal-vacio" aria-hidden="true"></span>');
        for (let dia = 1; dia <= diasDelMes(mes); dia++) {
            const fecha = `${mes}-${String(dia).padStart(2, '0')}`;
            const gastado = totales[fecha] || 0;
            const futuro = fecha > hoy;
            const tono = gastado > 0 ? Math.max(1, Math.ceil((gastado / maximo) * TONOS_CALENDARIO)) : 0;
            const clases = ['cal-dia', futuro && !gastado ? 'cal-futuro' : '', fecha === hoy ? 'cal-hoy' : '', fecha === diaElegido ? 'cal-elegido' : '', tono ? `cal-tono-${tono}` : ''].filter(Boolean).join(' ');
            const texto = futuro && !gastado ? '' : gastado > 0 ? importeCorto(gastado) : '—';
            const descripcion = `${fechaLarga(fecha)}: ${gastado > 0 ? formatoEuros(gastado) : futuro ? 'aún no ha llegado' : 'sin gasto'}`;
            casillas.push(`<button type="button" class="${clases}" data-fecha="${fecha}" aria-label="${descripcion}" aria-pressed="${fecha === diaElegido}">
                <span class="cal-num">${dia}</span><span class="cal-importe">${texto}</span></button>`);
        }
        return `${mesesVista.length > 1 ? `<h3 class="g-cal-mes">${nombreMes(mes)}</h3>` : ''}
            <div class="cal-semana" aria-hidden="true">${DIAS_CABECERA.map(d => `<span>${d}</span>`).join('')}</div>
            <div class="cal-rejilla">${casillas.join('')}</div>`;
    };

    let detalle = '';
    if (diaElegido) {
        const delDia = movimientos.map((m, indice) => ({ m, indice }))
            .filter(({ m }) => esSalidaPersonal(m) && m.fecha === diaElegido)
            .sort((a, b) => b.indice - a.indice);
        detalle = `<section class="g-tarjeta g-cal-detalle" aria-live="polite">
            <div class="g-cal-detalle-cabecera"><b>${fechaLarga(diaElegido)}</b><span>${formatoEuros(totales[diaElegido] || 0)}</span></div>
            ${delDia.length ? `<div class="lista-movimientos g-lista">${delDia.map(({ m, indice }) => filaMovimiento(m, indice)).join('')}</div>` : '<p class="estado-vacio">Este día no hay gastos.</p>'}
        </section>`;
    }

    const contenedor = $('g-vista-calendario');
    contenedor.innerHTML = `
        <div class="g-cifras">
            <div class="g-cifra"><span>Total</span><b>${formatoEuros(total)}</b></div>
            <div class="g-cifra"><span>Media al día</span><b>${formatoEuros(dias ? total / dias : 0)}</b></div>
        </div>
        <section class="g-tarjeta calendario-gastos">
            ${mesesVista.map(mesHTML).join('')}
            <div class="cal-pie"><span class="cal-leyenda" aria-hidden="true">Menos${[1, 2, 3, 4].map(t => `<i class="cal-tono-${t}"></i>`).join('')}Más</span></div>
        </section>
        ${detalle}`;
    contenedor.querySelectorAll('.cal-dia[data-fecha]').forEach(boton => boton.addEventListener('click', () => {
        const fecha = boton.getAttribute('data-fecha');
        diaElegido = fecha === diaElegido ? null : fecha;
        renderizarCalendario();
        const caja = contenedor.querySelector('.g-cal-detalle');
        if (caja && caja.scrollIntoView) caja.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }));
    const lista = contenedor.querySelector('.g-cal-detalle .g-lista');
    if (lista) conectarAcciones(lista);
}

// --- 12 MESES ---
// Barras de los 12 meses hasta el último elegido, apiladas por grupo, con la media y un mensaje.

function mensajeDoceMeses(meses) {
    const ultimo = meses[meses.length - 1];
    const enCurso = ultimo.mes === obtenerMesActual();
    const candidatos = [];
    obtenerGrupos().forEach(g => {
        if (!(g.limite > 0)) return;
        const desde = g.limiteDesde || '';
        let encima = 0, debajo = 0;
        for (let i = meses.length - 1; i >= 0 && meses[i].mes >= desde; i--) {
            if ((meses[i].porGrupo[g.id] || 0) > g.limite + 0.005) { if (debajo) break; encima++; } else { if (encima) break; debajo++; }
        }
        if (encima >= 2) candidatos.push({ prioridad: 3, texto: `${g.nombre} lleva ${encima} meses por encima del límite` });
        if (debajo >= 3) candidatos.push({ prioridad: 2, texto: `En ${g.nombre} llevas ${debajo} meses seguidos por debajo de tu límite` });
    });
    const anteriores = meses.slice(0, -1).filter(m => m.total > 0);
    if (anteriores.length >= 2) {
        const media = anteriores.reduce((s, m) => s + m.total, 0) / anteriores.length;
        const diferencia = Math.round(((ultimo.total - media) / media) * 100);
        if (Math.abs(diferencia) >= 1) {
            const comparado = `un ${Math.abs(diferencia)} % ${diferencia < 0 ? 'menos' : 'más'} que la media`;
            candidatos.push({ prioridad: 1, texto: enCurso ? `Este mes llevas ${comparado}` : `En ${nombreMes(ultimo.mes).toLowerCase()} gastaste ${comparado}` });
        }
    }
    candidatos.sort((a, b) => b.prioridad - a.prioridad);
    return candidatos.length ? candidatos[0].texto : '';
}

function renderizarDoceMeses() {
    const fin = mesesVista[mesesVista.length - 1];
    const meses = [];
    for (let i = 11; i >= 0; i--) {
        const mes = sumarMeses(fin, -i);
        const porGrupo = gastoPorGrupo(movimientos, [mes]);
        meses.push({ mes, porGrupo, total: Object.values(porGrupo).reduce((a, b) => a + b, 0) });
    }
    const conDatos = meses.filter(m => m.total > 0);
    const contenedor = $('g-vista-meses');
    if (!conDatos.length) {
        contenedor.innerHTML = '<section class="g-tarjeta"><p class="estado-vacio">Aún no hay gastos en estos 12 meses.</p></section>';
        return;
    }
    const media = conDatos.reduce((s, m) => s + m.total, 0) / conDatos.length;
    const maximo = Math.max(...meses.map(m => m.total), media);
    const grupos = obtenerGrupos().filter(g => meses.some(m => (m.porGrupo[g.id] || 0) > 0));
    const mensaje = mensajeDoceMeses(meses);
    const elegidos = new Set(mesesVista);
    contenedor.innerHTML = `
        <section class="g-tarjeta g-meses">
            <div class="g-meses-cabecera"><span>Media al mes</span><b>${formatoEuros(media)}</b></div>
            <div class="g-barras" role="img" aria-label="${escaparHTML(meses.map(m => `${nombreMes(m.mes)}: ${formatoEuros(m.total)}`).join(', '))}">
                <i class="g-linea-media" style="bottom:${(media / maximo) * 100}%" aria-hidden="true"></i>
                ${meses.map((m, i) => {
                    const ultimo = i === meses.length - 1;
                    return `<div class="g-barra-col${ultimo ? ' ultimo' : ''}${elegidos.has(m.mes) ? ' elegido' : ''}">
                        ${ultimo && m.total > 0 ? `<span class="g-barra-valor">${importeCorto(m.total)}</span>` : ''}
                        <div class="g-barra" style="height:${(m.total / maximo) * 100}%">
                            ${grupos.filter(g => m.porGrupo[g.id] > 0).reverse().map(g => `<i style="flex-grow:${m.porGrupo[g.id]};background:${g.color}"></i>`).join('')}
                        </div>
                    </div>`;
                }).join('')}
            </div>
            <div class="g-barras-meses" aria-hidden="true">${meses.map((m, i) => `<span class="${i === meses.length - 1 ? 'ultimo' : ''}">${MESES_CORTOS_MAY[Number(m.mes.split('-')[1]) - 1].charAt(0)}</span>`).join('')}</div>
            <ul class="g-leyenda">${grupos.map(g => `<li><i class="g-punto" style="background:${g.color}"></i>${escaparHTML(g.nombre)}</li>`).join('')}</ul>
        </section>
        ${mensaje ? `<p class="g-mensaje">${escaparHTML(mensaje)}</p>` : ''}`;
}

// --- CATEGORÍAS ---
// Lo personal, cada apartado (mes a mes, aunque sea acumulado) o todo junto, en los meses elegidos.

const AMBITO_PERSONAL = 'personal';
const AMBITO_TODO = 'todo';

function ambitoActual() {
    if (ambitoAnalisis === AMBITO_PERSONAL || ambitoAnalisis === AMBITO_TODO || apartadoPorId(ambitoAnalisis)) return ambitoAnalisis;
    return AMBITO_PERSONAL;
}

function gastosDelAmbito(ambito) {
    return movimientos.filter(m => {
        if (!enPeriodo(m) || esIngreso(m)) return false;
        if (ambito === AMBITO_PERSONAL) return !m.apartado;
        if (ambito === AMBITO_TODO) return true;
        return m.apartado === ambito;
    });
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
        renderizarCategorias();
    }));
}

function renderizarCategorias() {
    const ambito = ambitoActual();
    pintarSelectorAmbito(ambito);
    // En "Todo", cada apartado es una sola fila con su nombre y su color
    const filas = new Map();
    gastosDelAmbito(ambito).forEach(m => {
        const apartado = ambito === AMBITO_TODO && m.apartado ? apartadoPorId(m.apartado) : null;
        const clave = apartado ? `apartado:${apartado.id}` : `categoria:${m.categoria || 'Otros'}`;
        if (!filas.has(clave)) {
            const grupo = grupoVisible(m);
            filas.set(clave, apartado
                ? { nombre: apartado.nombre, total: 0, color: colorApartado(apartado.id), icono: apartado.id === 'hogar' ? ICONO.hogar : ICONO.apartado, detalle: 'Apartado' }
                : { nombre: m.categoria || 'Otros', total: 0, color: grupo.color, icono: iconoCategoria(m.categoria || 'Otros'), detalle: m.apartado ? '' : grupo.nombre });
        }
        filas.get(clave).total += importe(m);
    });
    const lista = [...filas.values()].filter(f => f.total > 0).sort((a, b) => b.total - a.total);
    const total = lista.reduce((s, f) => s + f.total, 0);
    const contenedor = $('grafico-gastos');
    if (!(total > 0)) {
        contenedor.innerHTML = '<section class="g-tarjeta"><p class="estado-vacio">No hay gastos en este periodo.</p></section>';
        return;
    }
    const maximo = lista[0].total;
    contenedor.innerHTML = `<section class="g-tarjeta g-categorias">
        <div class="g-meses-cabecera"><span>Total</span><b>${formatoEuros(total)}</b></div>
        <ul class="g-cat-lista">${lista.map(f => `
            <li class="g-cat-fila">
                <span class="g-mov-icono" style="--color-grupo:${f.color}" aria-hidden="true">${f.icono}</span>
                <span class="g-cat-texto">
                    <span class="g-cat-linea"><b>${escaparHTML(f.nombre)}</b><span class="g-cat-importe">${formatoEuros(f.total)}</span></span>
                    <span class="g-cat-barra" aria-hidden="true"><i style="width:${(f.total / maximo) * 100}%;background:${f.color}"></i></span>
                    <small>${formatoPorcentaje((f.total / total) * 100, 0)}${f.detalle ? ` · ${escaparHTML(f.detalle)}` : ''}</small>
                </span>
            </li>`).join('')}
        </ul>
    </section>`;
}

// --- VISTA ELEGIDA ---

function pintarVista() {
    document.querySelectorAll('#selector-vista-gastos [data-vista]').forEach(b => {
        const activo = b.getAttribute('data-vista') === vista;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    VISTAS.forEach(v => $(`g-vista-${v}`).classList.toggle('oculto', v !== vista));
    if (vista === 'lista') renderizarLista();
    if (vista === 'calendario') renderizarCalendario();
    if (vista === 'meses') renderizarDoceMeses();
    if (vista === 'categorias') renderizarCategorias();
}

function elegirVista(nueva) {
    vista = VISTAS.includes(nueva) ? nueva : 'lista';
    try { localStorage.setItem('vistaGastos', vista); } catch (error) { /* sin acceso */ }
    pintarVista();
}

// --- DETALLE (al pulsar una tarjeta) ---

function abrirDetalle(detalle) {
    detalleAbierto = detalle;
    const mes = inputMes.value;
    const periodo = mesesVista.length === 1 ? nombreMesLargo(mes) : textoPeriodo();
    let titulo, lista, resumen;

    if (detalle.tipo === 'apartado') {
        const apartado = apartadoPorId(detalle.id);
        if (!apartado) return;
        lista = movimientosDeApartado(apartado);
        const gastos = sumar(lista.filter(m => !esIngreso(m)));
        const devoluciones = sumar(lista.filter(esIngreso));
        titulo = `${apartado.nombre} · ${apartado.acumulado ? `hasta ${nombreMesLargo(mes)}` : periodo}`;
        resumen = [[apartado.acumulado ? 'Gastos acumulados' : 'Gastos', gastos], ['Devoluciones', devoluciones], ['Saldo', gastos - devoluciones]];
    } else {
        const ingresos = detalle.tipo === 'ingresos';
        lista = movimientos.filter(m => !m.apartado && enPeriodo(m) && esIngreso(m) === ingresos);
        titulo = `${ingresos ? 'Ingresos' : 'Gasto personal'} · ${periodo}`;
        const porCategoria = {};
        lista.forEach(m => { porCategoria[m.categoria || 'Otros'] = (porCategoria[m.categoria || 'Otros'] || 0) + importe(m); });
        resumen = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]);
    }

    $('titulo-modal-detalle').textContent = titulo;
    $('btn-detalle-anadir').classList.toggle('oculto', detalle.tipo !== 'apartado');
    $('resumen-categorias').innerHTML = resumen.map(([nombre, valor]) => `<span class="resumen-badge">${escaparHTML(nombre)}: ${formatoEuros(valor)}</span>`).join('');
    const filas = lista.map(m => ({ m, indice: movimientos.indexOf(m) }))
        .sort((a, b) => (b.m.fecha || '').localeCompare(a.m.fecha || '') || b.indice - a.indice);
    const cuerpo = $('lista-detalle');
    cuerpo.innerHTML = filas.length ? listaPorDias(filas) : '<p class="estado-vacio">No hay movimientos</p>';
    conectarAcciones(cuerpo);
    ayudas.abrirModal(modalDetalle);
}

// --- BORRAR CON OPCIÓN DE DESHACER ---

// Una inversión cuyo dinero ya está asignado a compras de Inversiones: se pregunta qué hacer con ellas.
// Devuelve una función para deshacer lo que se haya quitado (o null).
function preguntarPorCompras(movimiento, motivo) {
    if (!movimiento || movimiento.tipo !== 'inversion' || !movimiento.id) return null;
    const asignado = asignadoDe(movimiento.id);
    if (!(asignado > 0.005)) return null;
    const nombres = nombresOperaciones(operacionesDe(movimiento.id));
    const quitar = confirm(`Ya has asignado ${formatoEurosVisible(asignado)} de esta inversión a ${nombres}.

` +
        `${motivo} ¿Quitar también esas compras de Inversiones?

Aceptar: se quitan.
Cancelar: se quedan en Inversiones.`);
    return quitar ? quitarOperacionesDe(movimiento.id) : null;
}

function eliminarMovimiento(indice) {
    const deshacerCompras = preguntarPorCompras(movimientos[indice], 'Vas a eliminar el movimiento.');
    const [quitado] = movimientos.splice(indice, 1);
    guardar();
    renderizarGastos();
    if (detalleAbierto && !modalDetalle.classList.contains('oculto')) abrirDetalle(detalleAbierto);
    ayudas.mostrarToast('Movimiento eliminado', {
        deshacer: () => {
            if (deshacerCompras) deshacerCompras();
            movimientos.splice(Math.min(indice, movimientos.length), 0, quitado);
            guardar();
            renderizarGastos();
            if (detalleAbierto && !modalDetalle.classList.contains('oculto')) abrirDetalle(detalleAbierto);
        }
    });
}

// --- FORMULARIO (formulario-movimiento.js) ---

// opciones: { indice } para editar, { plantilla } para duplicar, { apartado } para empezar en ese apartado,
// { repetir: true } para empezar con "Repetir cada mes" puesto
export function abrirFormularioGasto(opciones = {}) {
    abrirFormularioMovimiento(opciones);
}

function trasCambiarMovimientos(mesVisible) {
    guardar();
    // Si lo guardado es de un mes que no se está viendo, se pasa a ese mes
    if (mesVisible && !mesesVista.includes(mesVisible)) elegirMesesGastos([mesVisible]); else renderizarGastos();
    ayudas.alCambiar();
}

function anadirMovimiento(movimiento) {
    if (movimiento.tipo === 'inversion' && !movimiento.id) movimiento.id = nuevoId(); // el mismo objeto: "Deshacer" lo busca
    movimientos.push(movimiento);
    trasCambiarMovimientos(movimiento.fecha.substring(0, 7));
    if (movimiento.tipo !== 'ingreso' && !movimiento.apartado) comprobarAvisosGrupos(); // aviso del 80 % (tras "Guardado")
}

function actualizarMovimiento(indice, movimiento) {
    const anterior = movimientos[indice];
    // Si baja de lo ya asignado (o deja de ser inversión), se pregunta qué hacer con esas compras
    if (anterior && anterior.tipo === 'inversion' && anterior.id &&
        (movimiento.tipo !== 'inversion' || (parseFloat(movimiento.cantidad) || 0) < asignadoDe(anterior.id) - 0.005)) {
        preguntarPorCompras(anterior, movimiento.tipo !== 'inversion' ? 'Ya no será una inversión.' : `Ahora es de ${formatoEurosVisible(parseFloat(movimiento.cantidad) || 0)}.`);
    }
    movimientos[indice] = movimiento;
    trasCambiarMovimientos(movimiento.fecha.substring(0, 7));
}

// "Deshacer" tras guardar uno nuevo
function quitarMovimiento(movimiento) {
    const indice = movimientos.indexOf(movimiento);
    if (indice !== -1) movimientos.splice(indice, 1);
    trasCambiarMovimientos();
}

// Desde Resumen ("En qué se ha ido"): Gastos en el mismo periodo (y, si se da, filtrado por ese grupo)
export function mostrarGastos({ meses = [], grupo = '' } = {}) {
    grupoFiltro = grupo && grupoPorId(grupo) ? grupo : '';
    vista = 'lista';
    try { localStorage.setItem('vistaGastos', vista); } catch (error) { /* sin acceso */ }
    elegirMesesGastos(meses.length ? meses : mesesVista);
    window.scrollTo(0, 0);
}

// --- PINTAR TODO ---

export function renderizarGastos() {
    // Si alguien ha cambiado el mes del input oculto (Resumen, al guardar…), se sigue a ese mes
    const mes = inputMes.value || obtenerMesActual();
    if (mesesVista[mesesVista.length - 1] !== mes) mesesVista = [mes];
    pintarPeriodo();
    renderizarTarjetas();
    rellenarFiltros();
    pintarVista();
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
    if (mesesVista.length !== 1) return;
    const nuevo = sumarMeses(mesesVista[0], incremento);
    if (nuevo <= obtenerMesActual()) elegirMesesGastos([nuevo]);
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

    // Periodo: flechas, panel de meses y deslizar sobre la cabecera
    conectarPeriodo();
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

    // Vistas
    document.querySelectorAll('#selector-vista-gastos [data-vista]').forEach(b => b.addEventListener('click', () => elegirVista(b.getAttribute('data-vista'))));

    // Buscar
    $('btn-buscar-gastos').addEventListener('click', () => {
        const abrir = $('g-buscador').classList.contains('oculto');
        $('g-buscador').classList.toggle('oculto', !abrir);
        $('btn-buscar-gastos').setAttribute('aria-expanded', String(abrir));
        $('btn-buscar-gastos').classList.toggle('activo', abrir);
        if (abrir) {
            if (vista !== 'lista') elegirVista('lista');
            $('filtro-mov-texto').focus();
        } else if ($('filtro-mov-texto').value) {
            $('filtro-mov-texto').value = '';
            renderizarLista();
        }
    });
    $('filtro-mov-texto').addEventListener('input', () => { if (vista !== 'lista') elegirVista('lista'); else renderizarLista(); });

    // Pastillas de grupo y filtros
    $('g-pildoras-grupos').addEventListener('click', e => {
        const boton = e.target.closest('[data-grupo-filtro]');
        if (!boton) return;
        grupoFiltro = boton.getAttribute('data-grupo-filtro');
        renderizarLista();
    });
    FILTROS_MOV.forEach(id => $(id).addEventListener('change', () => { pintarFiltros(); renderizarLista(); }));
    $('btn-filtros-mov').addEventListener('click', () => {
        const abierto = $('panel-filtros-mov').classList.toggle('oculto') === false;
        $('btn-filtros-mov').classList.toggle('abierto', abierto);
        $('btn-filtros-mov').setAttribute('aria-expanded', String(abierto));
    });
    $('btn-quitar-filtros-mov').addEventListener('click', () => {
        FILTROS_MOV.forEach(id => { $(id).value = ''; });
        pintarFiltros();
        renderizarLista();
    });

    // Formulario
    iniciarFormularioMovimiento({
        ...ayudas,
        obtenerMovimientos: () => movimientos,
        anadirMovimiento, actualizarMovimiento, quitarMovimiento, eliminarMovimiento
    });
    $('btn-detalle-anadir').addEventListener('click', () => {
        const apartado = detalleAbierto && detalleAbierto.tipo === 'apartado' ? detalleAbierto.id : '';
        detalleAbierto = null;
        ayudas.cerrarModal(modalDetalle);
        abrirFormularioGasto({ apartado });
    });
    $('btn-cerrar-detalle').addEventListener('click', () => { detalleAbierto = null; ayudas.cerrarModal(modalDetalle); });
    modalDetalle.addEventListener('click', (e) => { if (e.target === modalDetalle) { detalleAbierto = null; ayudas.cerrarModal(modalDetalle); } });

    iniciarReglas({ nombreApartado: id => { const a = apartadoPorId(id); return a ? a.nombre : ''; } });
    renderizarGastos();
}
