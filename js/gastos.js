// Gastos e ingresos: periodo (uno o varios meses), tarjetas (con comparación con el mes anterior), apartados
// (gastos que van aparte, como "Hogar"), y cuatro vistas: Lista con filtros, Calendario, 12 meses y Categorías,
// y los movimientos que crea, cambia o borra el formulario (formulario-movimiento.js), con deshacer.

import { leerDato, guardarDato, nuevoId } from './datos.js?v=94';
import {
    obtenerFechaHoy, obtenerMesActual, sumarMeses, formatoFechaES,
    formatoNumero, formatoEuros, formatoEurosVisible, escaparHTML, modoDiscreto
} from './utils.js?v=94';
import { agruparPorMes, ordenarPorFecha, Hoja, ref, nombreHojaMes, COLORES_GRAFICO, COLOR_OTROS } from './excel.js?v=94';
import { obtenerCategorias, obtenerApartados, apartadoPorId, asegurarApartado } from './configuracion.js?v=94';
import { iniciarReglas } from './reglas.js?v=94';
import { chipsDesdeSelect } from './selectores.js?v=94';
import { conectarFilasDeslizables } from './filas-deslizables.js?v=94';
import { etiquetaDia, enRangoDeMeses, avisarPista } from './utils.js?v=94';
import { iconoCategoria } from './iconos-categoria.js?v=94';
import { iniciarFormularioMovimiento, abrirFormularioMovimiento } from './formulario-movimiento.js?v=94';
import { capturarCifras, animarCifras } from './animar-cifras.js?v=94';
import {
    comprobarAvisosGrupos, obtenerGrupos, grupoPorId, grupoDeCategoria, grupoDeMovimiento, esSalidaPersonal, gastoPorGrupo, gastoPorGrupoDeCadaPeriodo,
    limiteDePeriodo, eurosCortos, tarjetasEnOrden, combinadaPorId, obtenerCombinadas, fijarOrdenTarjetas,
    gruposDeCuentas, ICONO_CARTERA, htmlBotonMenuTarjeta, htmlPieLimite, ordenVisual
} from './grupos.js?v=94';
import { htmlIconoFondo, estiloTarjeta, colorDeVariable, degradadoTarjeta, ajustarIconosFondo } from './iconos-grupo.js?v=94';
import { esIndependiente, esPersonal, cuentaIndependienteDe, saldoDeCuenta, cuentasIndependientes } from './cuentas-independientes.js?v=94';
import { htmlCombinadaCuadro, abrirCombinada, ICONO_MAS } from './combinadas.js?v=94';
import { abrirMenuTarjeta } from './tarjetas-gastos.js?v=94';
import { asignadoDe, operacionesDe, quitarOperacionesDe, nombresOperaciones, refrescarPendiente } from './pendiente-inversion.js?v=94';
import { soltarOperacionesDe, sincronizarDesdeMovimiento } from './vinculos-inversion.js?v=94';
import { etiquetaLista, textoEliminarMovimiento, quitarDivision } from './divididos.js?v=94';
import { obtenerInversiones, reemplazarInversiones } from './inversiones.js?v=94';
import {
    periodoDeFecha, periodoActual, periodoDesplazado, periodosSeguidos, rangoPeriodo, existePeriodo, diasVividos,
    nombrePeriodo, textoRango, textoRangoDe, cortoMesDeClave, esModoNomina, palabraPeriodo, sumarDias,
    registrarFuentePeriodos, invalidarPeriodos, alCambiarPeriodos
} from './periodos.js?v=94';

const ICONO = {
    eliminar: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    duplicar: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    editar: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    flecha: '<svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
    repetir: '<svg viewBox="0 0 24 24"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>'
};
const COLORES_APARTADO = [
    ['var(--hogar)', 'var(--hogar-suave)'], ['var(--inversion)', 'var(--inversion-suave)'],
    ['var(--activos)', 'var(--activos-suave)'], ['var(--ultima)', 'var(--ultima-suave)']
];

import { periodoMaximo, esPeriodoFuturo, esPrevisto, movimientosQueCuentan, previstosDe } from './previsiones.js?v=94';

const $ = id => document.getElementById(id);
const inputMes = $('selector-mes-activo');
const tituloMes = $('titulo-mes-actual');

let movimientos = leerDato('movimientos');
let presupuestos = leerDato('presupuestos');
let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, alCambiar

// --- DATOS ---

const esIngreso = m => m.tipo === 'ingreso';
const importe = m => parseFloat(m.cantidad) || 0;
const mesDe = m => (m.fecha || '').substring(0, 7); // mes natural (Excel)
const periodoDe = m => periodoDeFecha(m.fecha); // periodo de la app: mes natural o ciclo de nómina (periodos.js)
const sumar = lista => lista.reduce((suma, m) => suma + importe(m), 0);

function guardar() {
    invalidarPeriodos(); // una nómina nueva, cambiada o borrada mueve los ciclos
    guardarDato('movimientos', movimientos);
}

export function obtenerMovimientos() {
    return movimientos;
}
// Una recarga de una cuenta independiente no es la nómina: no marca los ciclos
registrarFuentePeriodos({ movimientos: () => movimientos.filter(m => !esIndependiente(m)), categoriasIngreso: () => obtenerCategorias('ingreso') });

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

// Para los vínculos con Inversiones (vinculos-inversion.js): quitar movimientos por su id y guardar los cambios
export function quitarMovimientosPorId(ids) {
    const quitar = new Set(ids);
    movimientos = movimientos.filter(m => !quitar.has(m.id));
    guardar();
    renderizarGastos();
}

export function guardarYPintarMovimientos() {
    guardar();
    renderizarGastos();
}

const guardarInversiones = () => { reemplazarInversiones(obtenerInversiones()); refrescarPendiente(); };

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
    return movimientos.filter(m => esPersonal(m) && mesDe(m) === mes);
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

// --- PERIODO: UNO O VARIOS MESES O CICLOS (como en Resumen) ---
// mesesVista es lo elegido (claves 'AAAA-MM' de periodos.js: meses o ciclos de nómina); el input oculto guarda
// el último (lo usan el desglose y quien cambia de periodo desde fuera).

const MESES_NOMBRE = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS_MAY = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

let mesesVista = [periodoActual()];
const panelMeses = { abierto: false, modo: 'uno', borrador: [], anio: 0 };
const VISTAS = ['grupos', 'lista', 'calendario', 'meses'];
// La primera vez, Grupos; después, la última usada (la antigua "Categorías" ya no existe: vuelve a Grupos)
let vista = VISTAS.includes(localStorage.getItem('vistaGastos')) ? localStorage.getItem('vistaGastos') : 'grupos';
let grupoFiltro = ''; // pastilla de grupo en la Lista ('' = Todos)
let diaElegido = null; // día tocado en el Calendario

const nombreMes = mes => nombrePeriodo(mes);
const seguidosMeses = meses => periodosSeguidos(meses);

// Texto del botón: nombre y, debajo, en ciclos de nómina, su rango ("Diciembre" · "27 nov – 26 dic")
function textoPeriodo() {
    const primero = mesesVista[0], ultimo = mesesVista[mesesVista.length - 1];
    const corto = m => MESES_CORTOS_MAY[Number(m.split('-')[1]) - 1];
    let nombre;
    if (mesesVista.length === 1) nombre = nombreMes(primero);
    else if (seguidosMeses(mesesVista)) nombre = `${corto(primero)} – ${corto(ultimo)}`;
    else nombre = `${mesesVista.length} ${esModoNomina() ? 'ciclos' : 'meses'}`;
    let rango = '';
    if (esModoNomina() && (mesesVista.length === 1 || seguidosMeses(mesesVista))) rango = textoRangoDe(mesesVista);
    return { nombre, rango };
}

function elegirMesesGastos(meses) {
    const actual = periodoActual();
    const maximo = periodoMaximo(); // hasta 12 periodos previstos
    mesesVista = [...new Set(meses)].filter(m => m <= maximo && existePeriodo(m)).sort();
    if (!mesesVista.length) mesesVista = [actual];
    inputMes.value = mesesVista[mesesVista.length - 1];
    panelMeses.abierto = false;
    diaElegido = null;
    renderizarGastos();
}

function pintarPeriodo() {
    const { nombre, rango } = textoPeriodo();
    tituloMes.innerHTML = escaparHTML(nombre) + htmlEtiquetaPrevisto(mesesVista);
    const rangoTitulo = $('g-periodo-rango');
    rangoTitulo.textContent = rango;
    rangoTitulo.classList.toggle('oculto', !rango);
    $('g-periodo-boton').classList.toggle('con-rango', !!rango);
    const uno = mesesVista.length === 1;
    const palabra = palabraPeriodo();
    $('g-mes-anterior').disabled = !uno;
    $('g-mes-siguiente').disabled = !uno || mesesVista[0] >= periodoMaximo();
    $('g-mes-anterior').setAttribute('aria-label', `${palabra === 'ciclo' ? 'Ciclo' : 'Mes'} anterior`);
    $('g-mes-siguiente').setAttribute('aria-label', `${palabra === 'ciclo' ? 'Ciclo' : 'Mes'} siguiente`);
    $('g-mes-anterior').title = $('g-mes-anterior').getAttribute('aria-label');
    $('g-mes-siguiente').title = $('g-mes-siguiente').getAttribute('aria-label');
    $('g-periodo-boton').setAttribute('aria-expanded', String(panelMeses.abierto));
    $('g-periodo-boton').classList.toggle('abierto', panelMeses.abierto);
    $('g-panel-meses').classList.toggle('oculto', !panelMeses.abierto);
    if (panelMeses.abierto) pintarPanelMeses();
}

// Rejilla de un año: un botón por mes (o por ciclo, con su rango debajo)
// "Previsto" junto al nombre del periodo: todos futuros, o "Con previsto" si se mezclan con pasados
export function htmlEtiquetaPrevisto(claves) {
    const futuros = claves.filter(esPeriodoFuturo).length;
    if (!futuros) return '';
    return ` <span class="etiqueta-previsto">${futuros === claves.length ? 'Previsto' : 'Con previsto'}</span>`;
}

export function botonesPeriodosDelAnio(anio, marcados, { minusculas = false } = {}) {
    const actual = periodoActual();
    const maximo = periodoMaximo();
    const nomina = esModoNomina();
    return MESES_CORTOS_MAY.map((nombre, i) => {
        const mes = `${anio}-${String(i + 1).padStart(2, '0')}`;
        const marcado = marcados.includes(mes);
        const existe = !nomina || existePeriodo(mes);
        const rango = nomina && existe ? textoRango(mes, '–') : '';
        const etiqueta = minusculas ? nombre.toLowerCase() : nombre;
        const previsto = mes > actual && mes <= maximo;
        const descripcion = rango || previsto ? ` aria-label="${MESES_NOMBRE[i]} ${anio}${rango ? `, del ${rango.replace('–', ' al ')}` : ''}${previsto ? ', previsto' : ''}"` : '';
        return `<button type="button" data-mes="${mes}" class="${marcado ? 'activo' : ''}${mes === actual ? ' actual' : ''}${rango ? ' con-rango' : ''}${previsto ? ' previsto' : ''}"
            aria-pressed="${marcado}"${descripcion} ${mes > maximo || !existe ? 'disabled' : ''}>${etiqueta}${rango ? `<small>${rango}</small>` : ''}</button>`;
    }).join('');
}

function pintarPanelMeses() {
    const varios = panelMeses.modo === 'varios';
    const marcados = varios ? panelMeses.borrador : mesesVista;
    const actual = periodoActual();
    const nomina = esModoNomina();
    document.querySelectorAll('[data-g-modo-meses]').forEach(b => {
        const activo = b.getAttribute('data-g-modo-meses') === panelMeses.modo;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
        b.textContent = `${b.getAttribute('data-g-modo-meses') === 'uno' ? 'Un' : 'Varios'} ${nomina ? (b.getAttribute('data-g-modo-meses') === 'uno' ? 'ciclo' : 'ciclos') : (b.getAttribute('data-g-modo-meses') === 'uno' ? 'mes' : 'meses')}`;
    });
    $('g-anio-texto').textContent = panelMeses.anio;
    $('g-anio-siguiente').disabled = String(panelMeses.anio) >= periodoMaximo().substring(0, 4);
    $('g-rejilla-meses').classList.toggle('con-rangos', nomina);
    $('g-rejilla-meses').innerHTML = botonesPeriodosDelAnio(panelMeses.anio, marcados, { minusculas: true });
    const n = panelMeses.borrador.length;
    $('g-meses-elegidos').classList.toggle('oculto', !varios);
    $('g-meses-elegidos').textContent = `${n} ${nomina ? (n === 1 ? 'ciclo elegido' : 'ciclos elegidos') : (n === 1 ? 'mes elegido' : 'meses elegidos')}`;
    $('g-acciones-meses').classList.toggle('oculto', !varios);
    $('g-meses-aceptar').textContent = `Aceptar (${n})`;
    $('g-meses-aceptar').disabled = n === 0;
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
    $('g-mes-anterior').addEventListener('click', () => cambiarMes(-1));
    $('g-mes-siguiente').addEventListener('click', () => cambiarMes(1));
    document.querySelectorAll('[data-g-modo-meses]').forEach(b => b.addEventListener('click', () => {
        panelMeses.modo = b.getAttribute('data-g-modo-meses');
        if (panelMeses.modo === 'varios') panelMeses.borrador = [...mesesVista];
        pintarPanelMeses();
    }));
    $('g-anio-anterior').addEventListener('click', () => { panelMeses.anio -= 1; pintarPanelMeses(); });
    $('g-anio-siguiente').addEventListener('click', () => {
        if (String(panelMeses.anio) < periodoMaximo().substring(0, 4)) { panelMeses.anio += 1; pintarPanelMeses(); }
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

const enPeriodo = m => mesesVista.includes(periodoDe(m));
// Lo que cuenta en los cálculos (previsiones.js): lo apuntado hasta hoy y, en los periodos futuros, lo previsto
let cuentan = movimientos;
const todoFuturo = () => mesesVista.every(esPeriodoFuturo);

// --- GRUPOS ---
// La misma base que "En qué se ha ido" de Resumen: lo que sale de lo personal (gastos e inversiones,
// sin apartados) frente a los ingresos personales del periodo.

const ingresosDelPeriodo = () => sumar(cuentan.filter(m => esPersonal(m) && esIngreso(m) && enPeriodo(m)));

// Lo gastado menos lo devuelto de un apartado (como cuenta Resumen). Un apartado acumulado (Hogar, por defecto)
// es un saldo: todo desde el primer movimiento hasta hoy, sea cual sea el periodo que se mire y tanto en mes
// natural como en ciclos de nómina. Uno mensual, solo el periodo elegido.
function gastoApartado(apartado) {
    const hoy = obtenerFechaHoy();
    const lista = cuentan.filter(m => m.apartado === apartado.id &&
        (apartado.acumulado ? (m.fecha || '') <= hoy : enPeriodo(m)));
    return sumar(lista.filter(m => !esIngreso(m))) - sumar(lista.filter(esIngreso));
}

function renderizarGrupos() {
    const ingresos = ingresosDelPeriodo();
    const porGrupo = gastoPorGrupo(cuentan, mesesVista, true); // también los grupos de cuentas independientes
    const grupos = obtenerGrupos();
    const salidas = grupos.reduce((s, g) => s + (porGrupo[g.id] || 0), 0); // solo lo general
    const sobra = ingresos - salidas;
    const conGasto = grupos.filter(g => (porGrupo[g.id] || 0) > 0.005);
    const descripcion = [...conGasto.map(g => `${g.nombre} ${eurosCortos(porGrupo[g.id])}`), ...(sobra > 0.005 ? [`Te sobran ${eurosCortos(sobra)}`] : [])].join(', ');

    // Pie del límite: solo si la tarjeta tiene límite (sin límite no se muestra ni el texto ni la barra)
    const textoLimite = (gastado, limite, pasado) => !limite ? ''
        : pasado ? `Te has pasado ${eurosCortos(gastado - limite)}` : `Te quedan ${eurosCortos(limite - gastado)} de ${eurosCortos(limite)}`;
    const barraLimite = (g, gastado, limite, pasado) => limite
        ? `<span class="g-grupo-pista" aria-hidden="true"><i data-barra="g:grupo:${escaparHTML(g.id)}" style="width:${Math.min(100, (gastado / limite) * 100)}%"></i></span>` : '';

    // Pequeña: un cuadrado de la cuadrícula; ancha: las 2 columnas, con el importe más grande
    const tarjetaGrupo = (g, ancha) => {
        const gastado = porGrupo[g.id] || 0;
        const limite = limiteDePeriodo(g, mesesVista, cuentan);
        const pasado = !!limite && gastado > limite + 0.005;
        const pie = textoLimite(gastado, limite, pasado);
        return `<div class="g-grupo${ancha ? ' g-ancha' : ''}${pasado ? ' pasado' : ''}" style="${estiloTarjeta(g.color)}" data-tarjeta="${escaparHTML(g.id)}">
            ${htmlIconoFondo(g)}
            <button type="button" class="g-tarjeta-tocar" data-ir-grupo="${escaparHTML(g.id)}" aria-label="${escaparHTML(`${g.nombre}: ${eurosCortos(gastado)}.${pie ? ` ${pie}.` : ''} Ver sus movimientos. Mantén pulsada para moverla`)}"></button>
            <span class="g-grupo-nombre"><span>${escaparHTML(g.nombre)}</span></span>
            <b class="g-grupo-importe" data-cifra="g:grupo:${escaparHTML(g.id)}" data-valor="${gastado}">${eurosCortos(gastado)}</b>
            ${barraLimite(g, gastado, limite, pasado)}
            ${htmlPieLimite(pie)}
            ${htmlBotonMenuTarjeta(g.id, g.nombre)}
        </div>`;
    };

    // Grupo de una cuenta independiente: lo gastado en el periodo y el saldo de la cuenta (que no depende del periodo)
    const tarjetaCuenta = (g, ancha) => {
        const gastado = porGrupo[g.id] || 0;
        const limite = limiteDePeriodo(g, mesesVista, cuentan);
        const pasado = !!limite && gastado > limite + 0.005;
        const saldo = saldoDeCuenta(g.cuenta);
        const pie = textoLimite(gastado, limite, pasado);
        return `<div class="g-grupo g-grupo-cuenta${ancha ? ' g-ancha' : ''}${pasado ? ' pasado' : ''}" style="${estiloTarjeta(g.color)}" data-tarjeta="${escaparHTML(g.id)}">
            ${htmlIconoFondo(g)}
            <button type="button" class="g-tarjeta-tocar" data-ir-grupo="${escaparHTML(g.id)}" aria-label="${escaparHTML(`${g.nombre}: ${eurosCortos(gastado)} en el periodo. Saldo ${eurosCortos(saldo)}.${pie ? ` ${pie}.` : ''} Ver sus movimientos. Mantén pulsada para moverla`)}"></button>
            <span class="g-grupo-nombre"><span class="g-cartera" aria-hidden="true">${ICONO_CARTERA}</span><span>${escaparHTML(g.nombre)}</span></span>
            <b class="g-grupo-importe" data-cifra="g:grupo:${escaparHTML(g.id)}" data-valor="${gastado}">${eurosCortos(gastado)}</b>
            <small class="g-grupo-saldo${saldo < -0.005 ? ' negativo' : ''}">Saldo: ${eurosCortos(saldo)}</small>
            ${barraLimite(g, gastado, limite, pasado)}
            ${htmlPieLimite(pie)}
            ${htmlBotonMenuTarjeta(g.id, g.nombre)}
        </div>`;
    };

    // Apartado (Hogar): lo que muestra (acumulado o del periodo) y, si tiene límite, lo gastado en el periodo frente a él
    const tarjetaApartado = (a, ancha) => {
        const valor = gastoApartado({ id: a.apartado, acumulado: a.acumulado });
        const delPeriodo = a.acumulado ? gastoApartado({ id: a.apartado, acumulado: false }) : valor;
        const limite = a.limite > 0 ? a.limite * mesesVista.length : null;
        const pasado = !!limite && delPeriodo > limite + 0.005;
        const pie = limite && a.acumulado ? `En el periodo: ${textoLimite(delPeriodo, limite, pasado).replace(/^Te /, 'te ')}` : textoLimite(delPeriodo, limite, pasado);
        const color = colorApartado(a.apartado).match(/^var\((--[\w-]+)\)$/);
        return `<div class="g-grupo g-grupo-apartado${ancha ? ' g-ancha' : ''}${pasado ? ' pasado' : ''}"${color ? ` data-color-var="${color[1]}"` : ''} style="${estiloTarjeta(color ? colorDeVariable(color[1]) : '')}" data-tarjeta="${escaparHTML(a.id)}">
            ${htmlIconoFondo(a)}
            <button type="button" class="g-tarjeta-tocar" data-ir-apartado="${escaparHTML(a.apartado)}" aria-label="${escaparHTML(`${a.nombre}: ${eurosCortos(valor)}${a.acumulado ? ' acumulado' : ''}.${pie ? ` ${pie}.` : ''} Ver sus movimientos. Mantén pulsada para moverla`)}"></button>
            <span class="g-grupo-nombre"><span>${escaparHTML(a.nombre)}</span></span>
            <b class="g-grupo-importe" data-cifra="g:apartado:${escaparHTML(a.apartado)}" data-valor="${valor}">${eurosCortos(valor)}</b>
            <small class="g-grupo-saldo">${a.acumulado ? 'Acumulado' : 'En el periodo'}</small>
            ${barraLimite(a, delPeriodo, limite, pasado)}
            ${htmlPieLimite(pie)}
            ${htmlBotonMenuTarjeta(a.id, a.nombre)}
        </div>`;
    };

    // Grupos, combinadas, grupos de cuentas y apartados mezclados, en el orden y con el tamaño guardados
    const contexto = { movimientos: cuentan, meses: mesesVista, porGrupo, salidas };
    const cuadricula = tarjetasEnOrden().map(({ tipo, tarjeta, ancha }) => tipo === 'grupo' ? tarjetaGrupo(tarjeta, ancha)
        : tipo === 'cuenta' ? tarjetaCuenta(tarjeta, ancha) : tipo === 'apartado' ? tarjetaApartado(tarjeta, ancha)
        : htmlCombinadaCuadro(tarjeta, contexto, ancha)).join('');
    $('g-vista-grupos').innerHTML = `
        <section class="g-tarjeta g-sobra${todoFuturo() ? ' g-sobra-prevista' : ''}" data-color-var="--r-acento" style="${estiloTarjeta(colorDeVariable('--r-acento'))}">
            ${todoFuturo() ? `<p class="g-sobra-de">${ingresos > 0 ? `De ${eurosCortos(ingresos)} de ingresos previstos` : 'Sin ingresos previstos'}</p>
            <p class="g-sobra-linea"><span>Previsión:</span> <b class="g-sobra-cifra${sobra < -0.005 ? ' negativa' : ''}" data-cifra="g:sobra" data-valor="${sobra}">${sobra < -0.005 ? '−' : ''}${eurosCortos(Math.abs(sobra))}</b></p>`
            : `<p class="g-sobra-de">${ingresos > 0 ? `De tus ${eurosCortos(ingresos)} de ingresos` : 'Sin ingresos en este periodo'}</p>
            <p class="g-sobra-linea"><b class="g-sobra-cifra${sobra < -0.005 ? ' negativa' : ''}" data-cifra="g:sobra" data-valor="${sobra}">${eurosCortos(Math.abs(sobra))}</b>
                <span>${sobra < -0.005 ? 'te faltan' : 'te sobran'}</span></p>`}
            <div class="g-reparto" role="img" aria-label="${escaparHTML(descripcion || 'Sin gastos')}">
                ${conGasto.map(g => `<i data-tramo="g:${escaparHTML(g.id)}" style="flex-grow:${porGrupo[g.id]};background:${g.color}"></i>`).join('')}
                ${sobra > 0.005 ? `<i class="g-tramo-sobra" data-tramo="g:sobra" style="flex-grow:${sobra}"></i>` : ''}
            </div>
        </section>
        <div class="g-grupos">${cuadricula}</div>
        <button type="button" class="g-nueva-combinada" data-nueva-combinada>+ Tarjeta combinada</button>`;
    ajustarIconosFondo($('g-vista-grupos')); // tamaño del icono de fondo según la altura de cada tarjeta
    // Pista de la primera vez: mover las tarjetas y su menú (no se ve a simple vista)
    avisarPista('tarjetas', 1200); // si Gastos no se ve, espera a que se abra (guia.js)
}

// Mantener pulsada una tarjeta de la vista Grupos (sin mover el dedo, 450 ms) la "coge": vibra un poco si el móvil
// puede y, al arrastrarla, va a cualquier sitio de la cuadrícula (mezclando pequeñas y anchas); las demás se apartan
// con una transición suave. Al soltarla se guarda el orden. Si se suelta sin haberla movido, sale su menú.
let tragarClic = false;
const MOVER_ESPERA = 450;
const ESPERA_TRAS_HUECO = 160; // tras abrir un hueco, un momento antes de buscar otro (las tarjetas aún se mueven)

// FLIP: las tarjetas que cambian de sitio se ven moverse desde donde estaban (solo transform: sin recolocar en cada fotograma)
function moverConTransicion(tarjetas, cambio) {
    const antes = new Map(tarjetas.map(t => [t, t.getBoundingClientRect()]));
    cambio();
    tarjetas.forEach(t => {
        const a = antes.get(t), d = t.getBoundingClientRect();
        const dx = a.left - d.left, dy = a.top - d.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        t.style.transition = 'none';
        t.style.transform = `translate(${dx}px, ${dy}px)`;
        requestAnimationFrame(() => requestAnimationFrame(() => {
            t.style.transition = 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)';
            t.style.transform = '';
        }));
    });
}

function conectarOrdenTarjetas() {
    const vistaGrupos = $('g-vista-grupos');
    let p = null; // { tarjeta, id, x, y, dedoX, dedoY, activo, movido, agarre, cuadricula, ultimoHueco, fotograma }
    const limpiar = () => {
        if (!p) return;
        clearTimeout(p.temporizador);
        cancelAnimationFrame(p.fotograma);
        p.tarjeta.classList.remove('levantada');
        p.tarjeta.style.transform = '';
        p.tarjeta.style.transition = '';
        document.body.classList.remove('reordenando');
        if (p.cuadricula) p.cuadricula.querySelectorAll('[data-tarjeta]').forEach(t => { t.style.transition = ''; t.style.transform = ''; });
        p = null;
    };
    // La tarjeta cogida sigue al dedo desde su hueco (que va cambiando de sitio)
    const seguirDedo = () => {
        const hueco = p.tarjeta.getBoundingClientRect();
        const actual = new DOMMatrixReadOnly(getComputedStyle(p.tarjeta).transform === 'none' ? undefined : getComputedStyle(p.tarjeta).transform);
        const izquierda = hueco.left - actual.m41, arriba = hueco.top - actual.m42; // sin el transform que ya lleva
        p.tarjeta.style.transform = `translate(${p.dedoX - p.agarre.x - izquierda}px, ${p.dedoY - p.agarre.y - arriba}px) scale(1.03)`;
    };
    const buscarHueco = () => {
        const ahora = performance.now();
        if (ahora - p.ultimoHueco < ESPERA_TRAS_HUECO) return;
        const tarjetas = [...p.cuadricula.querySelectorAll('[data-tarjeta]')];
        // Dónde está cada tarjeta, sin la transición que la lleva a su sitio (si no, la que se acaba de apartar se
        // "tocaría" otra vez en su sitio de antes y la cogida volvería atrás)
        const otra = tarjetas.find(t => {
            if (t === p.tarjeta) return false;
            const r = t.getBoundingClientRect();
            const m = getComputedStyle(t).transform;
            const { m41: dx, m42: dy } = m && m !== 'none' ? new DOMMatrixReadOnly(m) : { m41: 0, m42: 0 };
            return p.dedoX >= r.left - dx && p.dedoX <= r.right - dx && p.dedoY >= r.top - dy && p.dedoY <= r.bottom - dy;
        });
        if (!otra) return;
        // Las tarjetas están pintadas en el orden en que se ven (ordenVisual). Se busca el sitio más cercano al de la
        // otra en el que la cogida quede de verdad antes (al subir) o después (al bajar) de ella: así una ancha llega
        // arriba del todo aunque una pequeña suba a rellenar su hueco, y una pequeña pasa al otro lado de una ancha.
        const ancha = t => t.classList.contains('g-ancha');
        const sube = tarjetas.indexOf(otra) < tarjetas.indexOf(p.tarjeta);
        const resto = tarjetas.filter(t => t !== p.tarjeta), donde = resto.indexOf(otra);
        let nuevo = null;
        for (let k = sube ? donde : donde + 1; sube ? k >= 0 : k <= resto.length; k += sube ? -1 : 1) {
            const prueba = [...resto];
            prueba.splice(k, 0, p.tarjeta);
            const visto = ordenVisual(prueba, ancha);
            if (sube ? visto.indexOf(p.tarjeta) < visto.indexOf(otra) : visto.indexOf(p.tarjeta) > visto.indexOf(otra)) { nuevo = visto; break; }
        }
        if (!nuevo || nuevo.every((t, i) => t === tarjetas[i])) return;
        moverConTransicion(resto, () => nuevo.forEach(t => p.cuadricula.appendChild(t)));
        p.ultimoHueco = ahora;
        p.movido = true;
    };
    // Cerca del borde de arriba o de abajo, la página se desplaza sola mientras se arrastra
    const fotograma = () => {
        if (!p || !p.activo) return;
        const margen = 70, alto = window.innerHeight;
        const paso = p.dedoY < margen ? -Math.ceil((margen - p.dedoY) / 6) : p.dedoY > alto - margen ? Math.ceil((p.dedoY - (alto - margen)) / 6) : 0;
        if (paso) window.scrollBy(0, paso);
        buscarHueco();
        seguirDedo();
        p.fotograma = requestAnimationFrame(fotograma);
    };
    vistaGrupos.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) return;
        const tarjeta = e.target.closest('[data-tarjeta]');
        if (!tarjeta || e.target.closest('.g-tarjeta-mas')) return;
        const t = e.touches[0];
        p = { tarjeta, id: tarjeta.getAttribute('data-tarjeta'), x: t.clientX, y: t.clientY, dedoX: t.clientX, dedoY: t.clientY,
            activo: false, movido: false, cuadricula: tarjeta.closest('.g-grupos'), ultimoHueco: 0, fotograma: 0 };
        p.temporizador = setTimeout(() => {
            if (!p) return;
            p.activo = true;
            const r = tarjeta.getBoundingClientRect();
            p.agarre = { x: p.dedoX - r.left, y: p.dedoY - r.top };
            document.body.classList.add('reordenando');
            tarjeta.classList.add('levantada');
            if (typeof navigator.vibrate === 'function' && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) {
                try { navigator.vibrate(12); } catch (error) { /* sin vibración */ }
            }
            if (p.cuadricula) p.fotograma = requestAnimationFrame(fotograma);
        }, MOVER_ESPERA);
    }, { passive: true });
    vistaGrupos.addEventListener('touchmove', e => {
        if (!p) return;
        const t = e.touches[0];
        const dx = t.clientX - p.x, dy = t.clientY - p.y;
        p.dedoX = t.clientX; p.dedoY = t.clientY;
        if (!p.activo) {
            if (Math.abs(dx) > 8 || Math.abs(dy) > 8) { clearTimeout(p.temporizador); p = null; } // es scroll o deslizar
            return;
        }
        if (e.cancelable) e.preventDefault();
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) p.movido = true;
    }, { passive: false });
    const soltar = e => {
        if (!p) return;
        const { activo, movido, id, cuadricula } = p;
        if (!activo) { clearTimeout(p.temporizador); p = null; return; }
        if (e.cancelable) e.preventDefault();
        tragarClic = true;
        setTimeout(() => { tragarClic = false; }, 600);
        const orden = cuadricula ? [...cuadricula.querySelectorAll('[data-tarjeta]')].map(t => t.getAttribute('data-tarjeta')) : [];
        const tarjeta = p.tarjeta;
        // La tarjeta baja a su hueco con una transición antes de volver a pintar
        cancelAnimationFrame(p.fotograma);
        p.activo = false;
        tarjeta.style.transition = 'transform 0.18s ease';
        tarjeta.style.transform = '';
        const fin = () => {
            limpiar();
            if (movido) { fijarOrdenTarjetas(orden); renderizarGastos(); }
            else abrirMenuTarjeta(id, { meses: [...mesesVista] }); // mantener pulsada sin arrastrar: el menú de la tarjeta
        };
        if (movido) setTimeout(fin, 190); else fin();
    };
    vistaGrupos.addEventListener('touchend', soltar, { passive: false });
    vistaGrupos.addEventListener('touchcancel', () => limpiar());
    // Con ratón o teclado (menú contextual): el mismo menú
    vistaGrupos.addEventListener('contextmenu', e => {
        const tarjeta = e.target.closest('[data-tarjeta]');
        if (!tarjeta) return;
        e.preventDefault();
        if (p) return; // con el dedo ya lo hace soltar()
        abrirMenuTarjeta(tarjeta.getAttribute('data-tarjeta'), { meses: [...mesesVista] });
    });
}

// El apartado que se está viendo (la Lista filtrada por él), o ''
export function apartadoEnVista() {
    const id = $('filtro-mov-ambito').value;
    return vista === 'lista' && id && id !== 'personal' && apartadoPorId(id) ? id : '';
}

// Tocar un grupo o un apartado: la Lista filtrada por él
function verListaDe({ grupo = '', apartado = '' }) {
    grupoFiltro = grupo;
    $('filtro-mov-ambito').value = apartado;
    pintarFiltros();
    elegirVista('lista');
    window.scrollTo(0, 0);
}

// --- FILAS DE MOVIMIENTOS (Lista, Calendario y desglose) ---

// Color de un apartado: el mismo que su tarjeta
function colorApartado(id) {
    const indice = obtenerApartados().findIndex(a => a.id === id);
    return indice >= 0 ? COLORES_APARTADO[indice % COLORES_APARTADO.length][0] : 'var(--serie-otros)';
}

// Color y nombre del "grupo" de un movimiento: el de su cuenta independiente, su grupo de gasto, "Ingreso" o su apartado
function grupoVisible(m) {
    const independiente = cuentaIndependienteDe(m);
    const deCuenta = independiente && grupoPorId(grupoDeMovimiento(m));
    if (deCuenta && deCuenta.cuenta) return { nombre: deCuenta.nombre, color: deCuenta.color, cuenta: true };
    const apartado = m.apartado ? apartadoPorId(m.apartado) : null;
    if (apartado) return { nombre: apartado.nombre, color: colorApartado(apartado.id) };
    if (esIngreso(m)) return { nombre: 'Ingreso', color: 'var(--ingreso)' };
    const grupo = grupoPorId(grupoDeMovimiento(m));
    return grupo ? { nombre: grupo.nombre, color: grupo.color } : { nombre: '', color: 'var(--serie-otros)' };
}

// Un movimiento: tocarlo lo edita; deslizándolo a la izquierda aparecen Duplicar, Editar y Eliminar
const ETIQUETA_PREVISTO = '<span class="pildora pildora-previsto">Previsto</span>';

function filaMovimiento(m, indice) {
    if (indice < 0) return filaPrevista(m);
    const grupo = grupoVisible(m);
    const categoria = m.categoria || 'Otros';
    const nombreCategoria = m.subcategoria ? `${categoria} › ${m.subcategoria}` : categoria;
    // De una cuenta independiente: la categoría y la etiqueta de la cuenta (su grupo)
    const linea = grupo.cuenta
        ? `${escaparHTML(nombreCategoria)} · <span class="g-etiqueta-cuenta">${ICONO_CARTERA}${escaparHTML(grupo.nombre)}</span>`
        : escaparHTML([nombreCategoria !== grupo.nombre ? nombreCategoria : '', grupo.nombre].filter(Boolean).join(' · '));
    const ingreso = esIngreso(m);
    return `
        <div class="mov${esPrevisto(m) ? ' mov-previsto' : ''}" data-indice="${indice}" data-ancho-acciones="216">
            <div class="mov-acciones g-mov-acciones">
                <button type="button" class="mov-accion mov-accion-duplicar" data-accion="duplicar" data-indice="${indice}" tabindex="-1">${ICONO.duplicar}<span>Duplicar</span></button>
                <button type="button" class="mov-accion mov-accion-editar" data-accion="editar" data-indice="${indice}" tabindex="-1">${ICONO.editar}<span>Editar</span></button>
                <button type="button" class="mov-accion mov-accion-eliminar" data-accion="eliminar" data-indice="${indice}" tabindex="-1">${ICONO.eliminar}<span>Eliminar</span></button>
            </div>
            <button type="button" class="mov-fila g-mov-fila" title="Editar (desliza a la izquierda para más opciones)">
                <span class="g-mov-icono" style="--color-grupo:${grupo.color}" aria-hidden="true">${iconoCategoria(categoria)}</span>
                <span class="mov-texto g-mov-texto">
                    <b>${escaparHTML(m.concepto || nombreCategoria)}</b>
                    <small><i class="g-punto" style="background:${grupo.color}" aria-hidden="true"></i><span>${linea}</span>${esPrevisto(m) ? ETIQUETA_PREVISTO : ''}${etiquetaLista(m)}${m.recurrenteId ? `<span class="pildora pildora-recurrente" title="Se repite cada mes">${ICONO.repetir}</span>` : ''}</small>
                    ${m.nota ? `<small class="nota-movimiento">${escaparHTML(m.nota)}</small>` : ''}
                </span>
                <span class="mov-importe g-mov-importe${ingreso ? ' g-importe-ingreso' : ''}">${ingreso ? '+' : '−'}${formatoEuros(importe(m))}</span>
            </button>
        </div>`;
}

// Un previsto generado (un recurrente que caerá o la nómina prevista): no se guarda ni se edita
function filaPrevista(m) {
    const grupo = grupoVisible(m);
    const categoria = m.categoria || 'Otros';
    const ingreso = esIngreso(m);
    const linea = [categoria !== grupo.nombre ? categoria : '', grupo.nombre].filter(Boolean).join(' · ');
    const cuando = m.nominaPrevista ? 'Se espera al empezar el ciclo' : 'Se apuntará solo ese día';
    return `
        <div class="g-prevista" role="group" aria-label="${escaparHTML(`${m.concepto || categoria}, previsto: ${ingreso ? '+' : '−'}${formatoEuros(importe(m))}. ${cuando}`)}">
            <div class="mov-fila g-mov-fila">
                <span class="g-mov-icono" style="--color-grupo:${grupo.color}" aria-hidden="true">${iconoCategoria(categoria)}</span>
                <span class="mov-texto g-mov-texto">
                    <b>${escaparHTML(m.concepto || categoria)}</b>
                    <small><i class="g-punto" style="background:${grupo.color}" aria-hidden="true"></i><span>${escaparHTML(linea)}</span>${ETIQUETA_PREVISTO}${m.recurrenteId ? `<span class="pildora pildora-recurrente" title="Se repite cada mes">${ICONO.repetir}</span>` : ''}</small>
                </span>
                <span class="mov-importe g-mov-importe${ingreso ? ' g-importe-ingreso' : ''}">${ingreso ? '+' : '−'}${formatoEuros(importe(m))}</span>
            </div>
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

// filas: [{ m, indice }] de la más reciente a la más antigua, agrupadas por día con lo que suma cada día.
// Devuelve el HTML de cada día por separado ({ html, filas }), para poder pintarlos por trozos.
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
            gastado > 0 ? `<span data-cifra="g:dia:${fecha}:gastado" data-valor="${gastado}">−${formatoEuros(gastado)}</span>` : '',
            ingresado > 0 ? `<span class="g-importe-ingreso" data-cifra="g:dia:${fecha}:ingresado" data-valor="${ingresado}">+${formatoEuros(ingresado)}</span>` : ''
        ].join('');
        return { filas: delDia.length, html: `<div class="mov-dia">
            <h4 class="mov-dia-titulo"><span>${tituloDia(fecha)}</span><span class="mov-dia-total">${totales}</span></h4>
            ${delDia.map(({ m, indice }) => filaMovimiento(m, indice)).join('')}
        </div>` };
    });
}

// Listas largas (todos los meses, búsquedas): se pinta enseguida lo que cabe en pantalla y algo más, y el resto
// en trozos justo después, sin bloquear el toque. Cada trozo son días enteros.
const FILAS_PRIMER_TROZO = 40;
const FILAS_POR_TROZO = 80;
let trozosPendientes = 0; // temporizador del siguiente trozo (se cancela si la lista se vuelve a pintar)

function trocearDias(dias, limite) {
    const trozo = [];
    let filas = 0;
    while (dias.length && (filas < limite || !trozo.length)) {
        const dia = dias.shift();
        trozo.push(dia.html);
        filas += dia.filas;
    }
    return trozo.join('');
}

function pintarDiasPorTrozos(lista, dias) {
    clearTimeout(trozosPendientes);
    trozosPendientes = 0;
    lista.innerHTML = trocearDias(dias, FILAS_PRIMER_TROZO);
    conectarAcciones(lista);
    const siguiente = () => {
        trozosPendientes = 0;
        if (!dias.length || !lista.isConnected) return;
        const trozo = document.createElement('div');
        trozo.innerHTML = trocearDias(dias, FILAS_POR_TROZO);
        conectarAcciones(trozo);
        lista.append(...trozo.childNodes);
        if (dias.length) trozosPendientes = setTimeout(siguiente, 0);
    };
    if (dias.length) trozosPendientes = setTimeout(siguiente, 0);
}

function conectarAcciones(contenedor) {
    conectarFilasDeslizables(contenedor, {
        alTocar: indice => abrirFormularioGasto({ indice }),
        alAccion: (accion, indice) => {
            if (accion === 'editar') abrirFormularioGasto({ indice });
            if (accion === 'duplicar') abrirFormularioGasto({ plantilla: movimientos[indice] });
            if (accion === 'eliminar' && confirm(textoEliminarMovimiento(movimientos[indice]))) eliminarMovimiento(indice);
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
    if (grupoFiltro && !grupoPorId(grupoFiltro) && !combinadaPorId(grupoFiltro)) grupoFiltro = '';
    const opciones = [{ id: '', nombre: 'Todos' }, ...obtenerGrupos(), ...gruposDeCuentas(), ...obtenerCombinadas().map(c => ({ ...c, combinada: true }))];
    $('g-pildoras-grupos').innerHTML = opciones.map(g => {
        const activo = g.id === grupoFiltro;
        const marca = g.combinada ? `<span class="comb-icono" aria-hidden="true">${ICONO_MAS}</span>`
            : g.cuenta ? `<span class="g-cartera g-cartera-pildora" style="--color-grupo:${g.color}" aria-hidden="true">${ICONO_CARTERA}</span>` : g.color ? `<i class="g-punto" style="background:${g.color}" aria-hidden="true"></i>` : '';
        return `<button type="button" class="g-pildora${activo ? ' activo' : ''}" data-grupo-filtro="${escaparHTML(g.id)}" aria-pressed="${activo}">${marca}${escaparHTML(g.nombre)}</button>`;
    }).join('');
}

function pasaFiltros(m) {
    if (grupoFiltro) {
        // Una combinada filtra por todos sus grupos a la vez
        const combinada = combinadaPorId(grupoFiltro);
        const grupo = grupoPorId(grupoFiltro);
        // El grupo de una cuenta independiente: todos los movimientos de la cuenta (también las recargas)
        if (grupo && grupo.cuenta) return m.cuentaId === grupo.cuenta && pasaResto(m);
        if (!esSalidaPersonal(m)) return false;
        if (combinada ? !combinada.grupos.includes(grupoDeMovimiento(m)) : grupoDeMovimiento(m) !== grupoFiltro) return false;
    }
    return pasaResto(m);
}

// Los demás filtros (tipo, categoría, apartado, cuenta y texto)
function pasaResto(m) {
    const tipo = $('filtro-mov-tipo').value;
    const categoria = $('filtro-mov-categoria').value;
    const ambito = $('filtro-mov-ambito').value;
    const cuenta = $('filtro-mov-cuenta').value;
    const texto = $('filtro-mov-texto').value.trim().toLowerCase();
    if (tipo === 'ingreso' && !esIngreso(m)) return false;
    if (tipo === 'inversion' && m.tipo !== 'inversion') return false;
    if (tipo === 'gasto' && (esIngreso(m) || m.tipo === 'inversion')) return false;
    if (tipo === 'divididos' && !m.divididoId) return false;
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
    // En los periodos futuros, también lo previsto que se genera (recurrentes y nómina prevista), sin índice
    if (!todos) base.push(...previstosDe(movimientos, mesesVista).map((m, i) => ({ m, indice: -1 - i })));
    const filtrados = base.filter(({ m }) => pasaFiltros(m))
        .sort((a, b) => (b.m.fecha || '').localeCompare(a.m.fecha || '') || b.indice - a.indice);
    const n = base.length;
    const resumen = $('resumen-historial');
    // Con un filtro (categoría, grupo, apartado…), cuánto suma lo que se ve. Lo de las cuentas independientes no
    // suma con lo general: solo cuando se mira esa cuenta (su grupo o el filtro de cuenta)
    const deCuenta = (grupoPorId(grupoFiltro) || {}).cuenta || $('filtro-mov-cuenta').value;
    // Lo apuntado con fecha futura en un periodo que ya ha empezado aún no cuenta
    const sumables = filtrados.filter(({ m }) => (!esIndependiente(m) || m.cuentaId === deCuenta) && (!esPrevisto(m) || esPeriodoFuturo(periodoDe(m)))).map(({ m }) => m);
    const gastado = sumar(sumables.filter(m => !esIngreso(m)));
    const ingresado = sumar(sumables.filter(esIngreso));
    const suma = [gastado > 0 ? `<b data-cifra="g:lista:gastado" data-valor="${gastado}">−${formatoEuros(gastado)}</b>` : '',
        ingresado > 0 ? `<b class="g-importe-ingreso" data-cifra="g:lista:ingresado" data-valor="${ingresado}">+${formatoEuros(ingresado)}</b>` : ''].filter(Boolean).join(' · ');
    const cuantos = texto
        ? `${filtrados.length} ${filtrados.length === 1 ? 'resultado' : 'resultados'} en todos los meses`
        : filtrados.length === n ? '' : `${filtrados.length} de ${n} movimientos`;
    resumen.innerHTML = cuantos ? `<span>${cuantos}</span>${suma ? `<span class="g-resumen-suma">${suma}</span>` : ''}` : '';
    resumen.classList.toggle('oculto', !cuantos);
    const lista = $('lista-gastos');
    if (filtrados.length) pintarDiasPorTrozos(lista, listaPorDias(filtrados));
    else {
        clearTimeout(trozosPendientes);
        lista.innerHTML = `<p class="estado-vacio">${n === 0 ? 'No hay movimientos en este periodo' : 'Ningún movimiento coincide con el filtro'}</p>`;
    }
    // Pista de la primera vez: deslizar un movimiento
    if (filtrados.length && !$('seccion-gastos').classList.contains('oculto')) avisarPista('deslizar', 700);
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

// Días ya vividos del periodo (el mes o ciclo en curso, hasta hoy)
function diasDelPeriodo() {
    return mesesVista.reduce((s, mes) => s + diasVividos(mes), 0);
}

function renderizarCalendario() {
    const totales = {};
    cuentan.forEach(m => {
        if (esSalidaPersonal(m) && enPeriodo(m)) totales[m.fecha] = (totales[m.fecha] || 0) + importe(m);
    });
    const total = Object.values(totales).reduce((a, b) => a + b, 0);
    const maximo = Math.max(0, ...Object.values(totales));
    const dias = diasDelPeriodo();
    const hoy = obtenerFechaHoy();
    if (diaElegido && !mesesVista.includes(periodoDeFecha(diaElegido))) diaElegido = null;
    const nomina = esModoNomina();

    // Un mes o un ciclo, de lunes a domingo. En un ciclo que cruza de mes, el primer día y el día 1 llevan el
    // nombre del mes, y los días de la semana que quedan fuera del ciclo se ven en gris.
    const mesHTML = mes => {
        const { inicio, fin } = rangoPeriodo(mes);
        const [anio, numMes, primerDia] = inicio.split('-').map(Number);
        const hueco = (new Date(anio, numMes - 1, primerDia).getDay() + 6) % 7; // lunes = 0
        const casillas = [];
        const fuera = fecha => nomina
            ? `<span class="cal-dia cal-fuera" aria-hidden="true"><span class="cal-num">${Number(fecha.substring(8))}</span></span>`
            : '<span class="cal-dia cal-vacio" aria-hidden="true"></span>';
        for (let i = hueco; i > 0; i--) casillas.push(fuera(sumarDias(inicio, -i)));
        for (let fecha = inicio; fecha <= fin; fecha = sumarDias(fecha, 1)) {
            const dia = Number(fecha.substring(8));
            const conMes = nomina && (fecha === inicio || dia === 1);
            const gastado = totales[fecha] || 0;
            const futuro = fecha > hoy;
            const tono = gastado > 0 ? Math.max(1, Math.ceil((gastado / maximo) * TONOS_CALENDARIO)) : 0;
            const clases = ['cal-dia', futuro && !gastado ? 'cal-futuro' : '', futuro && gastado ? 'cal-previsto' : '', fecha === hoy ? 'cal-hoy' : '', fecha === diaElegido ? 'cal-elegido' : '', tono ? `cal-tono-${tono}` : ''].filter(Boolean).join(' ');
            const texto = futuro && !gastado ? '' : gastado > 0 ? importeCorto(gastado) : '—';
            const descripcion = `${fechaLarga(fecha)}: ${gastado > 0 ? `${formatoEuros(gastado)}${futuro ? ' previsto' : ''}` : futuro ? 'aún no ha llegado' : 'sin gasto'}`;
            casillas.push(`<button type="button" class="${clases}" data-fecha="${fecha}" aria-label="${descripcion}" aria-pressed="${fecha === diaElegido}">
                <span class="cal-num">${dia}${conMes ? `<small>${MESES_CORTOS_MAY[Number(fecha.substring(5, 7)) - 1].toLowerCase()}</small>` : ''}</span><span class="cal-importe">${texto}</span></button>`);
        }
        const resto = (casillas.length % 7) ? 7 - (casillas.length % 7) : 0;
        if (nomina) for (let i = 1; i <= resto; i++) casillas.push(fuera(sumarDias(fin, i)));
        const titulo = nomina ? `${nombreMes(mes)} <small>${textoRango(mes)}</small>` : nombreMes(mes);
        return `${mesesVista.length > 1 ? `<h3 class="g-cal-mes">${titulo}</h3>` : ''}
            <div class="cal-semana" aria-hidden="true">${DIAS_CABECERA.map(d => `<span>${d}</span>`).join('')}</div>
            <div class="cal-rejilla">${casillas.join('')}</div>`;
    };

    let detalle = '';
    if (diaElegido) {
        const delDia = [...movimientos.map((m, indice) => ({ m, indice })),
            ...previstosDe(movimientos, mesesVista).map((m, i) => ({ m, indice: -1 - i }))]
            .filter(({ m }) => esSalidaPersonal(m) && m.fecha === diaElegido)
            .sort((a, b) => b.indice - a.indice);
        detalle = `<section class="g-tarjeta g-cal-detalle" aria-live="polite">
            <div class="g-cal-detalle-cabecera"><b>${fechaLarga(diaElegido)}</b><span data-cifra="g:cal:dia" data-valor="${totales[diaElegido] || 0}">${formatoEuros(totales[diaElegido] || 0)}</span></div>
            ${delDia.length ? `<div class="lista-movimientos g-lista">${delDia.map(({ m, indice }) => filaMovimiento(m, indice)).join('')}</div>` : '<p class="estado-vacio">Este día no hay gastos.</p>'}
        </section>`;
    }

    const contenedor = $('g-vista-calendario');
    contenedor.innerHTML = `
        <div class="g-cifras">
            <div class="g-cifra"><span>Total</span><b data-cifra="g:cal:total" data-valor="${total}">${formatoEuros(total)}</b></div>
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
    const enCurso = ultimo.mes === periodoActual();
    const palabra = palabraPeriodo();
    const plural = palabra === 'ciclo' ? 'ciclos' : 'meses';
    const candidatos = [];
    obtenerGrupos().forEach(g => {
        if (!(g.limite > 0)) return;
        const desde = g.limiteDesde || '';
        let encima = 0, debajo = 0;
        for (let i = meses.length - 1; i >= 0 && meses[i].mes >= desde; i--) {
            if ((meses[i].porGrupo[g.id] || 0) > g.limite + 0.005) { if (debajo) break; encima++; } else { if (encima) break; debajo++; }
        }
        if (encima >= 2) candidatos.push({ prioridad: 3, texto: `${g.nombre} lleva ${encima} ${plural} por encima del límite` });
        if (debajo >= 3) candidatos.push({ prioridad: 2, texto: `En ${g.nombre} llevas ${debajo} ${plural} seguidos por debajo de tu límite` });
    });
    const anteriores = meses.slice(0, -1).filter(m => m.total > 0);
    if (anteriores.length >= 2) {
        const media = anteriores.reduce((s, m) => s + m.total, 0) / anteriores.length;
        const diferencia = Math.round(((ultimo.total - media) / media) * 100);
        if (Math.abs(diferencia) >= 1) {
            const comparado = `un ${Math.abs(diferencia)} % ${diferencia < 0 ? 'menos' : 'más'} que la media`;
            candidatos.push({ prioridad: 1, texto: enCurso ? `Este ${palabra} llevas ${comparado}`
                : `En ${palabra === 'ciclo' ? 'el ciclo de ' : ''}${nombreMes(ultimo.mes).toLowerCase()} gastaste ${comparado}` });
        }
    }
    candidatos.sort((a, b) => b.prioridad - a.prioridad);
    return candidatos.length ? candidatos[0].texto : '';
}

function renderizarDoceMeses() {
    const fin = mesesVista[mesesVista.length - 1];
    const claves = [];
    for (let i = 11; i >= 0; i--) claves.push(periodoDesplazado(fin, -i));
    const deCadaPeriodo = gastoPorGrupoDeCadaPeriodo(cuentan, claves);
    const meses = claves.map(mes => {
        const porGrupo = deCadaPeriodo[mes];
        return { mes, porGrupo, total: Object.values(porGrupo).reduce((a, b) => a + b, 0) };
    });
    const conDatos = meses.filter(m => m.total > 0);
    const contenedor = $('g-vista-meses');
    if (!conDatos.length) {
        contenedor.innerHTML = `<section class="g-tarjeta"><p class="estado-vacio">Aún no hay gastos en estos 12 ${esModoNomina() ? 'ciclos' : 'meses'}.</p></section>`;
        return;
    }
    const media = conDatos.reduce((s, m) => s + m.total, 0) / conDatos.length;
    const maximo = Math.max(...meses.map(m => m.total), media);
    const grupos = obtenerGrupos().filter(g => meses.some(m => (m.porGrupo[g.id] || 0) > 0));
    const mensaje = mensajeDoceMeses(meses);
    const elegidos = new Set(mesesVista);
    contenedor.innerHTML = `
        <section class="g-tarjeta g-meses">
            <div class="g-meses-cabecera"><span>Media al ${palabraPeriodo()}</span><b>${formatoEuros(media)}</b></div>
            <div class="g-barras" role="img" aria-label="${escaparHTML(meses.map(m => `${nombreMes(m.mes)}${esModoNomina() ? ` (${textoRango(m.mes)})` : ''}: ${formatoEuros(m.total)}`).join(', '))}">
                <i class="g-linea-media" style="bottom:${(media / maximo) * 100}%" aria-hidden="true"></i>
                ${meses.map((m, i) => {
                    const ultimo = i === meses.length - 1;
                    return `<div class="g-barra-col${ultimo ? ' ultimo' : ''}${elegidos.has(m.mes) ? ' elegido' : ''}${esPeriodoFuturo(m.mes) ? ' previsto' : ''}">
                        ${ultimo && m.total > 0 ? `<span class="g-barra-valor">${importeCorto(m.total)}</span>` : ''}
                        <div class="g-barra" style="height:${(m.total / maximo) * 100}%">
                            ${grupos.filter(g => m.porGrupo[g.id] > 0).reverse().map(g => `<i style="flex-grow:${m.porGrupo[g.id]};background:${g.color}"></i>`).join('')}
                        </div>
                    </div>`;
                }).join('')}
            </div>
            <div class="g-barras-meses" aria-hidden="true">${meses.map((m, i) => `<span class="${i === meses.length - 1 ? 'ultimo' : ''}">${cortoMesDeClave(m.mes).charAt(0).toUpperCase()}</span>`).join('')}</div>
            <ul class="g-leyenda">${grupos.map(g => `<li><i class="g-punto" style="background:${g.color}"></i>${escaparHTML(g.nombre)}</li>`).join('')}</ul>
        </section>
        ${mensaje ? `<p class="g-mensaje">${escaparHTML(mensaje)}</p>` : ''}`;
}

// --- VISTA ELEGIDA ---

function pintarVista() {
    $('g-vista-boton-meses').textContent = esModoNomina() ? '12 ciclos' : '12 meses';
    document.querySelectorAll('#selector-vista-gastos [data-vista]').forEach(b => {
        const activo = b.getAttribute('data-vista') === vista;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    VISTAS.forEach(v => $(`g-vista-${v}`).classList.toggle('oculto', v !== vista));
    cuentan = movimientosQueCuentan(movimientos);
    if (vista === 'grupos') renderizarGrupos();
    if (vista === 'lista') renderizarLista();
    if (vista === 'calendario') renderizarCalendario();
    if (vista === 'meses') renderizarDoceMeses();
    if (mesesVista.some(esPeriodoFuturo) && !$('seccion-gastos').classList.contains('oculto')) avisarPista('previsto', 1500);
}

function elegirVista(nueva) {
    vista = VISTAS.includes(nueva) ? nueva : 'grupos';
    try { localStorage.setItem('vistaGastos', vista); } catch (error) { /* sin acceso */ }
    pintarVista();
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

// opciones.retraso: si se elimina desde el formulario, los totales se animan cuando acaba de cerrarse
function eliminarMovimiento(indice, { retraso = 0 } = {}) {
    let deshacerCompras = preguntarPorCompras(movimientos[indice], 'Vas a eliminar el movimiento.');
    // Si las compras se quedan, dejan de apuntar a este movimiento (ya no cuentan como salida)
    const id = movimientos[indice] && movimientos[indice].tipo === 'inversion' ? movimientos[indice].id : null;
    if (!deshacerCompras && id && operacionesDe(id).length) {
        const restaurar = soltarOperacionesDe(id);
        guardarInversiones();
        deshacerCompras = () => { restaurar(); guardarInversiones(); };
    }
    const antes = capturarCifras();
    const [quitado] = movimientos.splice(indice, 1);
    // Un gasto dividido se lleva su reparto (y vuelve con "Deshacer")
    const restaurarDivision = quitado && quitado.divididoId ? quitarDivision(quitado.divididoId) : null;
    guardar();
    renderizarGastos();
    animarCifras(antes, { retraso });
    ayudas.mostrarToast('Movimiento eliminado', {
        accion: 'Deshacer',
        duracion: 5000,
        deshacer: () => {
            const previo = capturarCifras();
            if (deshacerCompras) deshacerCompras();
            if (restaurarDivision) restaurarDivision();
            movimientos.splice(Math.min(indice, movimientos.length), 0, quitado);
            guardar();
            renderizarGastos();
            animarCifras(previo);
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
    // Si lo guardado es de un periodo que no se está viendo, se pasa a ese periodo (su ciclo, según su fecha)
    if (mesVisible && !mesesVista.includes(mesVisible) && mesVisible <= periodoMaximo()) elegirMesesGastos([mesVisible]); else renderizarGastos();
    ayudas.alCambiar();
}

function anadirMovimiento(movimiento) {
    if (movimiento.tipo === 'inversion' && !movimiento.id) movimiento.id = nuevoId(); // el mismo objeto: "Deshacer" lo busca
    movimientos.push(movimiento);
    trasCambiarMovimientos(periodoDeFecha(movimiento.fecha));
    if (movimiento.tipo !== 'ingreso' && !movimiento.apartado) comprobarAvisosGrupos(); // aviso del 80 % (tras "Guardado")
}

function actualizarMovimiento(indice, movimiento) {
    const anterior = movimientos[indice];
    if (anterior && anterior.origen && movimiento.tipo === 'inversion') movimiento.origen = anterior.origen;
    // Vinculado a una operación de Inversiones y sigue siendo inversión: la operación se actualiza con él
    const vinculado = anterior && anterior.tipo === 'inversion' && anterior.id && movimiento.tipo === 'inversion' && sincronizarDesdeMovimiento(movimiento);
    if (vinculado) guardarInversiones();
    // Si baja de lo ya asignado (o deja de ser inversión), se pregunta qué hacer con esas compras
    else if (anterior && anterior.tipo === 'inversion' && anterior.id &&
        (movimiento.tipo !== 'inversion' || (parseFloat(movimiento.cantidad) || 0) < asignadoDe(anterior.id) - 0.005)) {
        const quitadas = preguntarPorCompras(anterior, movimiento.tipo !== 'inversion' ? 'Ya no será una inversión.' : `Ahora es de ${formatoEurosVisible(parseFloat(movimiento.cantidad) || 0)}.`);
        if (!quitadas && movimiento.tipo !== 'inversion') { soltarOperacionesDe(anterior.id); guardarInversiones(); }
    }
    movimientos[indice] = movimiento;
    trasCambiarMovimientos(periodoDeFecha(movimiento.fecha));
}

// "Deshacer" tras guardar uno nuevo
function quitarMovimiento(movimiento) {
    const indice = movimientos.indexOf(movimiento);
    if (indice !== -1) movimientos.splice(indice, 1);
    trasCambiarMovimientos();
}

// Desde Resumen ("En qué se ha ido"): Gastos en el mismo periodo (y, si se da, filtrado por ese grupo)
export function mostrarGastos({ meses = [], grupo = '' } = {}) {
    grupoFiltro = grupo && (grupoPorId(grupo) || combinadaPorId(grupo)) ? grupo : '';
    $('filtro-mov-ambito').value = '';
    vista = 'lista';
    try { localStorage.setItem('vistaGastos', vista); } catch (error) { /* sin acceso */ }
    elegirMesesGastos(meses.length ? meses : mesesVista);
    window.scrollTo(0, 0);
}

// --- PINTAR TODO ---

export function renderizarGastos() {
    // Si alguien ha cambiado el mes del input oculto (Resumen, al guardar…), se sigue a ese mes
    const mes = inputMes.value || periodoActual();
    if (mesesVista[mesesVista.length - 1] !== mes) mesesVista = [mes];
    pintarPeriodo();
    rellenarFiltros();
    pintarVista();
    window.dispatchEvent(new Event('gastos-pintados'));
    if (ayudas.alCambiar) ayudas.alCambiar();
}

// --- EXCEL ---
// El gasto general es solo el personal. Cada apartado (Hogar, etc.) va aparte: su propia hoja,
// con sus tablas y gráficas, y no se suma al gasto ni al ahorro general.
// Las cuentas con saldo independiente (p. ej. una tarjeta restaurante) también van aparte, cada una en su hoja.
// Hojas: "Total" (personal), "Movimientos", una por apartado, una por cuenta independiente y una por mes.

const CABECERA_MOVIMIENTOS = ['Fecha', 'Tipo', 'Apartado o cuenta', 'Categoría', 'Concepto', 'Nota', 'Importe'];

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

// Columna "Apartado o cuenta": el apartado, la cuenta independiente o "Personal"
function nombreApartado(m) {
    const cuenta = cuentaIndependienteDe(m);
    if (cuenta) return cuenta.nombre;
    const apartado = m.apartado ? apartadoPorId(m.apartado) : null;
    return apartado ? apartado.nombre : 'Personal';
}

// Lista de movimientos con filtros y totales (con fórmulas).
// alcance: 'personal' (los totales solo cuentan lo personal) o el nombre de un apartado.
// conSubcategoria: añade al final la columna "Subcategoría" (solo en la hoja Movimientos, que no lleva gráficas al lado)
// esCuenta: alcance es una cuenta independiente (sus totales: gastado, ingresos y neto)
function listaMovimientos(hoja, lista, alcance = 'personal', conSubcategoria = false, esCuenta = false) {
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

    const delAlcance = lista.filter(m => alcance === 'personal' ? esPersonal(m) : nombreApartado(m) === alcance);
    const entradas = sumar(delAlcance.filter(esIngreso));
    const salidas = sumar(delAlcance.filter(m => !esIngreso(m)));
    const sumaSi = tipo => `SUMIFS(${rango(6)},${rango(1)},"${tipo}",${rango(2)},"${escaparComillas(alcance === 'personal' ? 'Personal' : alcance)}")`;
    const total = (texto, f, v, tipo) => hoja.anadir([null, null, null, null, null, { v: texto, estilo: 'total' }, { f, v, tipo, estilo: 'total' }]);
    if (alcance === 'personal') {
        total('Ingresos (personal)', sumaSi('Ingreso'), entradas, 'dinero');
        total('Gasto personal', `-${sumaSi('Gasto')}`, salidas, 'dinero');
        total('Ahorro', `${sumaSi('Ingreso')}+${sumaSi('Gasto')}`, entradas - salidas, 'dineroSigno');
        if (lista.some(m => !esPersonal(m))) hoja.anadir([null, null, null, null, { v: 'Los movimientos de los apartados y de las cuentas independientes no cuentan en estos totales.', estilo: 'nota' }]);
    } else if (esCuenta) {
        total('Gastado', `-${sumaSi('Gasto')}`, salidas, 'dinero');
        total('Ingresos (recargas)', sumaSi('Ingreso'), entradas, 'dinero');
        total('Neto', `${sumaSi('Ingreso')}+${sumaSi('Gasto')}`, entradas - salidas, 'dineroSigno');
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
    hoja.anadir([{ v: `Generado el ${formatoFechaES(obtenerFechaHoy())} con Gestor de Gastos · De ${nombreHojaMes(meses[0])} a ${nombreHojaMes(meses[meses.length - 1])} · Gasto general = gasto personal (los apartados y las cuentas independientes van en sus hojas)`, estilo: 'nota' }]);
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

    tablaCategorias(hoja, lista.filter(esPersonal), {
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

    // Resumen de las cuentas independientes (su detalle, en su propia hoja)
    const independientes = cuentasConDatos(lista);
    if (independientes.length) {
        hoja.anadir([]);
        hoja.anadir([{ v: 'Cuentas con saldo independiente (van aparte, no suman al gasto personal)', estilo: 'seccion' }]);
        filaCabecera(hoja, ['Cuenta', 'Gastado', 'Ingresos', 'Saldo actual'], 1);
        independientes.forEach(({ cuenta, lista }) => hoja.anadir([{ v: cuenta.nombre },
            { v: sumar(lista.filter(m => !esIngreso(m))), tipo: 'dinero' }, { v: sumar(lista.filter(esIngreso)), tipo: 'dinero' },
            { v: saldoDeCuenta(cuenta.id), tipo: 'dineroSigno' }]));
        hoja.anadir([{ v: 'Cada cuenta tiene su detalle (mes a mes, categorías y movimientos) en su propia hoja.', estilo: 'nota' }]);
    }
    return hoja;
}

function cuentasConDatos(movimientosExportados) {
    return cuentasIndependientes()
        .map(cuenta => ({ cuenta, lista: movimientosExportados.filter(m => m.cuentaId === cuenta.id) }))
        .filter(c => c.lista.length);
}

// --- UNA HOJA POR CUENTA CON SALDO INDEPENDIENTE ---

function hojaCuentaIndependiente(cuenta, lista, meses) {
    const hoja = new Hoja(cuenta.nombre);
    hoja.anchos = [18, 14, 14, 16, 30, 24, 14, 3];
    const gastado = sumar(lista.filter(m => !esIngreso(m)));
    const ingresos = sumar(lista.filter(esIngreso));
    const saldo = saldoDeCuenta(cuenta.id);
    const desde = lista.map(mesDe).filter(Boolean).sort()[0] || meses[0];
    const mesesCuenta = meses.filter(m => m >= desde);

    hoja.anadir([{ v: cuenta.nombre, estilo: 'titulo' }]);
    hoja.anadir([{ v: 'Cuenta con saldo independiente: sus gastos e ingresos van aparte y no se suman al gasto personal, los ingresos ni el ahorro · El saldo es el de hoy en la app', estilo: 'nota' }]);
    hoja.anadir([]);
    const filaTotal = 3 + 2 + 1 + 1 + 1 + mesesCuenta.length + 1;
    cifrasClave(hoja, [
        { etiqueta: 'Gastado', valor: { f: `B${filaTotal}`, v: gastado, tipo: 'dinero' } },
        { etiqueta: 'Ingresos (recargas)', valor: { f: `C${filaTotal}`, v: ingresos, tipo: 'dinero' } },
        { etiqueta: 'Gastado medio al mes', valor: { f: `B${filaTotal}/${mesesCuenta.length}`, v: gastado / mesesCuenta.length, tipo: 'dinero' } },
        { etiqueta: 'Saldo actual', valor: { v: saldo, tipo: 'dineroSigno' } }
    ]);
    hoja.anadir([]);

    hoja.anadir([{ v: 'Mes a mes', estilo: 'seccion' }]);
    const cabecera = filaCabecera(hoja, ['Mes', 'Gastado', 'Ingresos', 'Neto'], 1);
    const datos = mesesCuenta.map(mes => {
        const delMes = lista.filter(m => mesDe(m) === mes);
        return { mes, gastado: sumar(delMes.filter(m => !esIngreso(m))), ingresos: sumar(delMes.filter(esIngreso)) };
    });
    datos.forEach(d => {
        const f = hoja.filaActual + 1;
        hoja.anadir([{ v: nombreHojaMes(d.mes) }, { v: d.gastado, tipo: 'dinero' }, { v: d.ingresos, tipo: 'dinero' },
            { f: `C${f}-B${f}`, v: d.ingresos - d.gastado, tipo: 'dineroSigno' }]);
    });
    const primera = cabecera + 1, ultima = hoja.filaActual;
    hoja.anadir([{ v: 'Total', estilo: 'total' },
        { f: `SUM(B${primera}:B${ultima})`, v: gastado, tipo: 'dinero', estilo: 'total' },
        { f: `SUM(C${primera}:C${ultima})`, v: ingresos, tipo: 'dinero', estilo: 'total' },
        { f: `SUM(D${primera}:D${ultima})`, v: ingresos - gastado, tipo: 'dineroSigno', estilo: 'total' }]);

    const categoriasMes = { rango: `A${primera}:A${ultima}`, valores: datos.map(d => nombreHojaMes(d.mes)) };
    const series = [{ nombre: 'Gastado', rango: `B${primera}:B${ultima}`, valores: datos.map(d => d.gastado), color: COLORES_GRAFICO[1] }];
    if (ingresos > 0) series.push({ nombre: 'Ingresos', rango: `C${primera}:C${ultima}`, valores: datos.map(d => d.ingresos), color: COLORES_GRAFICO[2] });
    hoja.graficos.push({ tipo: 'columnas', titulo: `${cuenta.nombre}: gastado e ingresos por mes`, ancla: { col: 8, fila: 3, ancho: 8, alto: 17 }, sinLeyenda: series.length === 1, categorias: categoriasMes, series });

    tablaCategorias(hoja, lista, {
        titulo: 'Gastado por categoría', tituloGrafico: `${cuenta.nombre}: gastado por categoría`,
        ancla: { col: 8, fila: 21, ancho: 8, alto: 17 }, meses: mesesCuenta.length
    });

    hoja.anadir([]);
    hoja.anadir([{ v: 'Movimientos', estilo: 'seccion' }]);
    listaMovimientos(hoja, lista, cuenta.nombre, false, true);
    return hoja;
}

function apartadosConDatos(movimientosExportados) {
    return obtenerApartados()
        .map(apartado => ({ apartado, lista: movimientosExportados.filter(m => m.apartado === apartado.id && !esIndependiente(m)) }))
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
    const personales = lista.filter(esPersonal);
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

    // Cuentas independientes de este mes, aparte
    const independientes = cuentasConDatos(lista);
    if (independientes.length) {
        hoja.anadir([]);
        hoja.anadir([{ v: 'Cuentas con saldo independiente (aparte del gasto personal)', estilo: 'seccion' }]);
        filaCabecera(hoja, ['Cuenta', 'Gastado', 'Ingresos', 'Neto'], 1);
        independientes.forEach(({ cuenta, lista: deCuenta }) => {
            const f = hoja.filaActual + 1;
            const g = sumar(deCuenta.filter(m => !esIngreso(m)));
            const d = sumar(deCuenta.filter(esIngreso));
            hoja.anadir([{ v: cuenta.nombre }, { v: g, tipo: 'dinero' }, { v: d, tipo: 'dinero' }, { f: `C${f}-B${f}`, v: d - g, tipo: 'dineroSigno' }]);
        });
    }

    // Apartados de este mes, aparte (lo de las cuentas independientes ya va arriba)
    const conApartado = lista.filter(m => m.apartado && !esIndependiente(m));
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
    const porCuenta = cuentasConDatos(lista).map(c => hojaCuentaIndependiente(c.cuenta, c.lista, meses));
    const porMes = agruparPorMes(lista).filter(g => g.mes !== 'sin-fecha').map(g => hojaMes(g.mes, g.elementos));
    return [total, todos, ...porApartado, ...porCuenta, ...porMes];
}

// --- INICIO ---

function cambiarMes(incremento) {
    if (mesesVista.length !== 1) return;
    const nuevo = periodoDesplazado(mesesVista[0], incremento);
    if (nuevo <= periodoMaximo()) elegirMesesGastos([nuevo]);
}

// Al cambiar de mes natural a ciclos de nómina (o al revés, o el día de cobro): se salta al periodo equivalente.
// Si se veía el periodo actual, el actual del otro modo; si no, el que se llama igual (o el que contiene su inicio).
export function equivalentesDePeriodos(claves, antes, rangosAntes) {
    const actual = periodoActual();
    if (antes && antes.actual && claves.length === 1 && claves[0] === antes.actual) return [actual];
    return [...new Set(claves.map((clave, i) => {
        if (existePeriodo(clave)) return clave;
        return rangosAntes[i] ? periodoDeFecha(rangosAntes[i].inicio) : clave;
    }))].filter(c => c <= periodoMaximo()).sort();
}

export function iniciarGastos(funcionesAyuda) {
    ayudas = funcionesAyuda;
    inputMes.value = periodoActual();

    // Migración única de los datos antiguos (Hogar -> apartado)
    if (!localStorage.getItem('migracionApartados')) {
        movimientos = migrarMovimientos(movimientos);
        guardar();
        localStorage.setItem('migracionApartados', '1');
    }

    // Periodo: flechas y panel de meses (deslizar sobre la cabecera cambia de pestaña, como en el resto)
    conectarPeriodo();
    inputMes.addEventListener('change', renderizarGastos);

    // Vistas
    document.querySelectorAll('#selector-vista-gastos [data-vista]').forEach(b => b.addEventListener('click', () => elegirVista(b.getAttribute('data-vista'))));

    // Grupos: tocar un grupo o un apartado lleva a la Lista filtrada
    $('g-vista-grupos').addEventListener('click', e => {
        if (tragarClic) { tragarClic = false; e.preventDefault(); return; } // era mantener pulsada
        // "⋯" de una tarjeta (va antes que tocar la tarjeta)
        const menu = e.target.closest('[data-menu-tarjeta]');
        if (menu) return abrirMenuTarjeta(menu.getAttribute('data-menu-tarjeta'), { meses: [...mesesVista] });
        const grupo = e.target.closest('[data-ir-grupo]');
        const combinada = e.target.closest('[data-ir-combinada]');
        const apartado = e.target.closest('[data-ir-apartado]');
        if (grupo) verListaDe({ grupo: grupo.getAttribute('data-ir-grupo') });
        if (combinada) verListaDe({ grupo: combinada.getAttribute('data-ir-combinada') });
        if (apartado) verListaDe({ apartado: apartado.getAttribute('data-ir-apartado') });
        if (e.target.closest('[data-nueva-combinada]')) abrirCombinada(null, { meses: [...mesesVista] });
    });
    conectarOrdenTarjetas();
    // Las tarjetas con un color de la paleta (la principal, con el acento, y la de Hogar) cambian con la paleta y el tema
    const recolorear = () => document.querySelectorAll('#g-vista-grupos [data-color-var]').forEach(el => {
        const { desde, hasta } = degradadoTarjeta(colorDeVariable(el.getAttribute('data-color-var')));
        el.style.setProperty('--g-desde', desde);
        el.style.setProperty('--g-hasta', hasta);
    });
    new MutationObserver(recolorear).observe(document.documentElement, { attributes: true, attributeFilter: ['data-paleta', 'data-theme'] });
    const oscuro = window.matchMedia('(prefers-color-scheme: dark)');
    if (oscuro.addEventListener) oscuro.addEventListener('change', recolorear);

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

    iniciarReglas({ nombreApartado: id => { const a = apartadoPorId(id); return a ? a.nombre : ''; } });

    // Rangos de lo que se ve, para saltar al periodo equivalente si cambia el modo
    let rangosVistos = mesesVista.map(rangoPeriodo);
    alCambiarPeriodos(antes => {
        mesesVista = equivalentesDePeriodos(mesesVista, antes, rangosVistos);
        if (!mesesVista.length) mesesVista = [periodoActual()];
        inputMes.value = mesesVista[mesesVista.length - 1];
        diaElegido = null;
        panelMeses.abierto = false;
        renderizarGastos();
    });
    window.addEventListener('gastos-pintados', () => { rangosVistos = mesesVista.map(rangoPeriodo); });
    renderizarGastos();
}
