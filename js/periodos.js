// Periodos de la app: "Mes natural" (como siempre) o "De nómina a nómina" (Ajustes > Periodo).
//
// Un periodo se identifica siempre con una clave 'AAAA-MM':
// - Mes natural: el propio mes.
// - Nómina: el ciclo se llama como el mes en el que cae la mayoría de sus días (27 nov – 26 dic = "2026-12").
//   Va del día de una nómina al día anterior a la siguiente.
// Así el resto de la app (selectores, límites, comparaciones…) trabaja con claves y no necesita saber el modo:
// solo pregunta aquí a qué periodo va una fecha (periodoDeFecha), qué días tiene uno (rangoPeriodo), cuál es
// el anterior o el siguiente (periodoDesplazado) y cómo se llama (nombrePeriodo, textoRango).
//
// Ajustes (en localStorage, viajan en la copia de seguridad como preferencias):
//   cicloCuentas: 'nomina' (sin él, mes natural) · diaCobro: '1'..'31' (por defecto 27)
//   categoriaNomina: categoría de ingreso elegida (sin ella, la que se llame "Nómina")
//   cicloDesde: 'AAAA-MM-DD' en que se cambió de modo por última vez (lo que sobra de los límites se cuenta desde ahí)
//
// Cómo se calculan los ciclos (modo nómina):
// - Cada ingreso de la categoría de la nómina abre un ciclo, salvo si llega a menos de 20 días de la anterior
//   que abrió uno (paga extra, nómina repetida): entonces cuenta como un ingreso más del ciclo en curso.
// - Donde no hay nómina apuntada (el pasado sin datos, el ciclo actual y los futuros), el ciclo empieza el día
//   de cobro aproximado de cada mes (o el último día del mes si no existe). Ese inicio aproximado se descarta si
//   hay una nómina real a menos de 20 días: en cuanto se apunta la nómina, el ciclo se ajusta a su fecha.

import { guardarTexto } from './datos.js?v=92';

const DIAS_MINIMOS = 20;
const DIA_COBRO_DEFECTO = 27;
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

let fuente = { movimientos: () => [], categoriasIngreso: () => [] };
const oyentes = [];
let cache = null; // { firma, ciclos: [{ clave, inicio, fin }], porClave: Map }

// Los ajustes se leen muchísimas veces seguidas (una por movimiento al agrupar por periodos): se guardan
// mientras dura la tarea en curso y se vuelven a leer en la siguiente (o al cambiarlos aquí).
let lecturas = null;
function leer(clave) {
    if (!lecturas) {
        lecturas = new Map();
        setTimeout(() => { lecturas = null; }, 0);
    }
    if (lecturas.has(clave)) return lecturas.get(clave);
    let valor = null;
    try { valor = localStorage.getItem(clave); } catch (error) { valor = null; }
    lecturas.set(clave, valor);
    return valor;
}
function escribir(clave, valor) {
    lecturas = null;
    try {
        if (valor === null) localStorage.removeItem(clave); else guardarTexto(clave, String(valor));
    } catch (error) { /* sin acceso */ }
}

// --- FECHAS ---

function hoy() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function aFecha(texto) {
    const [a, m, d] = texto.split('-').map(Number);
    return new Date(a, m - 1, d);
}
function deFecha(fecha) {
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}
export function sumarDias(texto, dias) {
    const f = aFecha(texto);
    f.setDate(f.getDate() + dias);
    return deFecha(f);
}
export function diasEntre(desde, hasta) {
    return Math.round((aFecha(hasta) - aFecha(desde)) / 86400000);
}
function mesMas(mes, n) {
    let [a, m] = mes.split('-').map(Number);
    m += n;
    a += Math.floor((m - 1) / 12);
    m = ((m - 1) % 12 + 12) % 12 + 1;
    return `${a}-${String(m).padStart(2, '0')}`;
}
const diasDelMes = mes => { const [a, m] = mes.split('-').map(Number); return new Date(a, m, 0).getDate(); };
const finDeMes = mes => `${mes}-${String(diasDelMes(mes)).padStart(2, '0')}`;
const fechaValida = f => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f);
const normalizar = texto => String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// --- AJUSTES ---

export function modoCiclo() {
    return leer('cicloCuentas') === 'nomina' ? 'nomina' : 'mes';
}
export const esModoNomina = () => modoCiclo() === 'nomina';

export function diaCobro() {
    const dia = parseInt(leer('diaCobro'), 10);
    return dia >= 1 && dia <= 31 ? dia : DIA_COBRO_DEFECTO;
}

// La categoría de ingreso que abre los ciclos: la elegida (si sigue existiendo) o la que se llame "Nómina"
export function categoriaNomina() {
    const categorias = fuente.categoriasIngreso() || [];
    const elegida = leer('categoriaNomina');
    if (elegida && categorias.includes(elegida)) return elegida;
    return categorias.find(c => normalizar(c) === 'nomina') || '';
}
export const categoriaNominaElegida = () => leer('categoriaNomina') || '';

export function fechaCambioCiclo() {
    const fecha = leer('cicloDesde');
    return fechaValida(fecha) ? fecha : '';
}

// Para el texto de la app: "mes" o "ciclo"
export const palabraPeriodo = () => (esModoNomina() ? 'ciclo' : 'mes');

// gastos.js da los movimientos y configuracion.js las categorías (así este módulo no depende de ellos)
export function registrarFuentePeriodos(nueva) {
    fuente = { ...fuente, ...nueva };
    cache = null;
    lecturas = null;
}

// Cuando cambian los movimientos (al guardar), los ciclos pueden moverse
export function invalidarPeriodos() {
    cache = null;
    lecturas = null;
}

export function alCambiarPeriodos(funcion) {
    oyentes.push(funcion);
}

// Cambia los ajustes. anterior: el modo que había (para que cada pantalla salte al periodo equivalente)
export function cambiarAjustesPeriodo({ modo, dia, categoria } = {}) {
    const antes = { modo: modoCiclo(), dia: diaCobro(), categoria: categoriaNomina(), actual: periodoActual() };
    if (modo !== undefined) {
        const nuevo = modo === 'nomina' ? 'nomina' : 'mes';
        if (nuevo !== antes.modo) {
            escribir('cicloCuentas', nuevo === 'nomina' ? 'nomina' : null);
            escribir('cicloDesde', hoy());
        }
    }
    if (dia !== undefined) {
        const valor = parseInt(dia, 10);
        escribir('diaCobro', valor >= 1 && valor <= 31 && valor !== DIA_COBRO_DEFECTO ? valor : null);
    }
    if (categoria !== undefined) escribir('categoriaNomina', categoria || null);
    avisarCambio(antes);
}

// Tras restaurar una copia (las preferencias ya están en localStorage)
export function recargarAjustesPeriodo() {
    avisarCambio({ modo: null, actual: null });
}

function avisarCambio(antes) {
    cache = null;
    lecturas = null;
    oyentes.forEach(funcion => { try { funcion(antes); } catch (error) { console.error(error); } });
}

// --- CICLOS DE NÓMINA ---

function fechasNomina() {
    const categoria = categoriaNomina();
    if (!categoria) return [];
    const fechas = new Set();
    (fuente.movimientos() || []).forEach(m => {
        if (m && m.tipo === 'ingreso' && m.categoria === categoria && fechaValida(m.fecha)) fechas.add(m.fecha);
    });
    return [...fechas].sort();
}

// Inicio aproximado del ciclo en un mes: el día de cobro (o el último día del mes si no existe)
const inicioAproximado = (mes, dia) => `${mes}-${String(Math.min(dia, diasDelMes(mes))).padStart(2, '0')}`;

// Mes en el que cae la mayoría de los días (si empatan, el último: el ciclo es para gastar en él)
function mesMayoritario(inicio, fin) {
    const cuenta = new Map();
    for (let f = inicio; f <= fin; f = sumarDias(f, 1)) {
        const mes = f.substring(0, 7);
        cuenta.set(mes, (cuenta.get(mes) || 0) + 1);
    }
    let mejor = null;
    cuenta.forEach((n, mes) => { if (!mejor || n >= cuenta.get(mejor)) mejor = mes; });
    return mejor;
}

function calcularCiclos(desdeMes, hastaMes) {
    const dia = diaCobro();
    // Nóminas reales: la primera de cada grupo de menos de 20 días
    const reales = [];
    fechasNomina().forEach(f => {
        if (!reales.length || diasEntre(reales[reales.length - 1], f) >= DIAS_MINIMOS) reales.push(f);
    });
    // Inicios aproximados donde no hay una nómina real a menos de 20 días
    const inicios = reales.filter(f => f.substring(0, 7) >= desdeMes && f.substring(0, 7) <= hastaMes);
    let r = 0;
    for (let mes = desdeMes; mes <= hastaMes; mes = mesMas(mes, 1)) {
        const aprox = inicioAproximado(mes, dia);
        while (r < reales.length && reales[r] < aprox) r++;
        const cerca = [reales[r - 1], reales[r]].some(x => x && Math.abs(diasEntre(x, aprox)) < DIAS_MINIMOS);
        if (!cerca) inicios.push(aprox);
    }
    inicios.sort();
    const ciclos = [];
    for (let i = 0; i < inicios.length - 1; i++) {
        const inicio = inicios[i];
        const fin = sumarDias(inicios[i + 1], -1);
        let clave = mesMayoritario(inicio, fin);
        // Dos ciclos no pueden llamarse igual: si pasara (nóminas muy irregulares), el segundo toma el mes siguiente
        if (ciclos.length && clave <= ciclos[ciclos.length - 1].clave) clave = mesMas(ciclos[ciclos.length - 1].clave, 1);
        ciclos.push({ clave, inicio, fin });
    }
    return ciclos;
}

// Los ciclos se calculan para una ventana amplia (3 años antes del primer movimiento y 3 después de hoy) y se
// guardan hasta que cambian los movimientos, los ajustes o el día. Si hace falta una fecha de fuera, se amplía.
function obtenerCiclos(fechaNecesaria = null) {
    const ahora = Date.now();
    if (cache && ahora - cache.comprobado > 1000) {
        if (cache.firma !== firmaActual()) cache = null; else cache.comprobado = ahora;
    }
    const cubre = f => !f || (cache.ciclos.length && f >= cache.ciclos[0].inicio && f <= cache.ciclos[cache.ciclos.length - 1].fin);
    if (cache && cubre(fechaNecesaria)) return cache;
    const actual = hoy();
    let primero = actual, ultimo = actual;
    (fuente.movimientos() || []).forEach(m => { if (m && fechaValida(m.fecha) && m.fecha < primero) primero = m.fecha; });
    if (fechaNecesaria && fechaNecesaria < primero) primero = fechaNecesaria;
    if (fechaNecesaria && fechaNecesaria > ultimo) ultimo = fechaNecesaria;
    let desde = mesMas(primero.substring(0, 7), -36);
    let hasta = mesMas(ultimo.substring(0, 7), 36);
    if (cache) { if (cache.desde < desde) desde = cache.desde; if (cache.hasta > hasta) hasta = cache.hasta; }
    const ciclos = calcularCiclos(desde, hasta);
    cache = { firma: firmaActual(), comprobado: ahora, desde, hasta, ciclos, porClave: new Map(ciclos.map((c, i) => [c.clave, i])) };
    return cache;
}

const firmaActual = () => `${diaCobro()}|${categoriaNomina()}|${hoy()}`;

function cicloDeFecha(fecha) {
    const { ciclos } = obtenerCiclos(fecha);
    let bajo = 0, alto = ciclos.length - 1;
    while (bajo <= alto) {
        const medio = (bajo + alto) >> 1;
        if (fecha < ciclos[medio].inicio) alto = medio - 1;
        else if (fecha > ciclos[medio].fin) bajo = medio + 1;
        else return ciclos[medio];
    }
    return null;
}

// --- CONSULTAS (las dos formas) ---

// Clave del periodo de una fecha 'AAAA-MM-DD' ('' si no hay fecha)
export function periodoDeFecha(fecha) {
    if (!fechaValida(fecha)) return (fecha || '').substring(0, 7);
    if (!esModoNomina()) return fecha.substring(0, 7);
    const ciclo = cicloDeFecha(fecha);
    return ciclo ? ciclo.clave : fecha.substring(0, 7);
}

export function periodoActual() {
    return periodoDeFecha(hoy());
}

// { inicio, fin } 'AAAA-MM-DD' del periodo, o null si no existe (un nombre que ningún ciclo usa)
export function rangoPeriodo(clave) {
    if (!/^\d{4}-\d{2}$/.test(clave || '')) return null;
    if (!esModoNomina()) return { inicio: `${clave}-01`, fin: finDeMes(clave) };
    let datos = obtenerCiclos();
    if (!datos.porClave.has(clave)) datos = obtenerCiclos(`${clave}-15`);
    const indice = datos.porClave.get(clave);
    return indice === undefined ? null : { inicio: datos.ciclos[indice].inicio, fin: datos.ciclos[indice].fin };
}

export const existePeriodo = clave => !!rangoPeriodo(clave);

// El periodo n pasos antes (n < 0) o después (n > 0)
export function periodoDesplazado(clave, n) {
    if (!esModoNomina()) return mesMas(clave, n);
    let datos = obtenerCiclos(`${clave}-15`);
    let indice = datos.porClave.get(clave);
    if (indice === undefined) {
        // Un nombre sin ciclo: se parte del ciclo que contiene ese mes
        const ciclo = cicloDeFecha(`${clave}-15`);
        datos = obtenerCiclos();
        indice = ciclo ? datos.porClave.get(ciclo.clave) : undefined;
        if (indice === undefined) return mesMas(clave, n);
    }
    const destino = indice + n;
    if (destino < 0 || destino >= datos.ciclos.length) {
        const extremo = datos.ciclos[destino < 0 ? 0 : datos.ciclos.length - 1];
        obtenerCiclos(sumarDias(destino < 0 ? extremo.inicio : extremo.fin, destino < 0 ? -400 : 400));
        return periodoDesplazado(clave, n);
    }
    return datos.ciclos[destino].clave;
}

// ¿Son seguidos? (cada uno es el siguiente del anterior)
export function periodosSeguidos(claves) {
    return claves.every((c, i) => i === 0 || periodoDesplazado(claves[i - 1], 1) === c);
}

// Claves de los periodos que tocan un rango de fechas, en orden
export function periodosEntreFechas(desde, hasta) {
    const claves = [];
    let clave = periodoDeFecha(desde);
    for (let i = 0; i < 2000; i++) {
        const rango = rangoPeriodo(clave);
        if (!rango || rango.inicio > hasta) break;
        claves.push(clave);
        clave = periodoDesplazado(clave, 1);
    }
    return claves;
}

// Días del periodo ya vividos (hasta hoy)
export function diasVividos(clave) {
    const rango = rangoPeriodo(clave);
    if (!rango) return 0;
    const actual = hoy();
    if (rango.inicio > actual) return 0;
    return diasEntre(rango.inicio, rango.fin < actual ? rango.fin : actual) + 1;
}

// --- NOMBRES ---

const mayuscula = texto => texto.charAt(0).toUpperCase() + texto.slice(1);
export const nombreMesDeClave = clave => MESES_LARGOS[Number(clave.substring(5, 7)) - 1];
export const cortoMesDeClave = clave => MESES_CORTOS[Number(clave.substring(5, 7)) - 1];

// "27 nov – 26 dic" (con el año si el rango cruza de año y no acaba este año)

// Rango de varios periodos seguidos: del inicio del primero al final del último ("27 sep–26 dic")
export function textoRangoDe(claves, separador = '–') {
    if (!claves.length) return '';
    const primero = textoRango(claves[0], '|').split('|')[0];
    const ultimo = textoRango(claves[claves.length - 1], '|').split('|')[1];
    return primero && ultimo ? `${primero}${separador}${ultimo}` : '';
}
export function textoRango(clave, separador = ' – ') {
    const rango = rangoPeriodo(clave);
    if (!rango) return '';
    const corto = f => `${Number(f.substring(8, 10))} ${MESES_CORTOS[Number(f.substring(5, 7)) - 1]}`;
    const anioHoy = hoy().substring(0, 4);
    const conAnio = rango.inicio.substring(0, 4) !== rango.fin.substring(0, 4) && rango.fin.substring(0, 4) !== anioHoy;
    const fin = conAnio ? `${corto(rango.fin)} ${rango.fin.substring(0, 4)}` : corto(rango.fin);
    return `${corto(rango.inicio)}${separador}${fin}`;
}

// "Diciembre" (con el año si no es el del periodo actual)
export function nombrePeriodo(clave, { conAnio = 'auto' } = {}) {
    const nombre = mayuscula(nombreMesDeClave(clave));
    const anio = clave.substring(0, 4);
    const ponerAnio = conAnio === true || (conAnio === 'auto' && anio !== periodoActual().substring(0, 4));
    return ponerAnio ? `${nombre} ${anio}` : nombre;
}
