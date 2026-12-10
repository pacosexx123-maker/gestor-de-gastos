// Patrimonio y cuentas visuales del Resumen.
//
// Cada cuenta puede llevar (todo opcional; las cuentas de antes toman los valores por defecto):
//   color: uno de COLORES_CUENTA · tipo: 'corriente' | 'ahorro' | 'efectivo' | 'inversion' | 'independiente'
//   enPatrimonio: false para no contarla (por defecto cuenta, salvo las de saldo independiente)
// Las de "Saldo independiente" son siempre de tipo Independiente.
// Cada operación de Inversiones puede llevar cuentaId (la cuenta donde está, cualquiera). Si no la tiene, vale la
// de su cartera (cuentaId de la cartera); si tampoco, está "sin cuenta" y sale aparte como "Inversiones" (y en
// Inversiones hay un aviso para asignarla). Una cuenta vale lo que tiene en efectivo (su saldo) más lo que valen
// las inversiones que tiene (con el último precio; lo no valorado cuenta por lo invertido). Un activo con
// operaciones en varias cuentas se reparte entre ellas según lo invertido en cada una: cuenta una sola vez.
//
// El patrimonio es la suma de las cuentas incluidas (y de lo que no está en ninguna cuenta). No depende del
// periodo elegido. Cada mes se guarda una foto del total ('patrimonioMensual': { 'AAAA-MM': total }, la última
// vista de ese mes, que queda como la del último día); los meses sin foto se reconstruyen con los movimientos.

import { leerDato, guardarDato, ahorradoObjetivo } from './datos.js?v=97';
import { formatoNumero, modoDiscreto, IMPORTE_OCULTO, escaparHTML, obtenerFechaHoy, calcularPosiciones, claveActivo } from './utils.js?v=97';
import { obtenerInversiones, obtenerHistoricoValor } from './inversiones.js?v=97';
import { obtenerCarteras, carteraDeActivo } from './carteras.js?v=97';
import { valorActual, fechaValoracion } from './valoraciones.js?v=97';

export const COLORES_CUENTA = [
    { color: '#1f4e99', nombre: 'Azul' }, { color: '#2f7d5b', nombre: 'Verde' }, { color: '#5b3fa3', nombre: 'Morado' },
    { color: '#8a6512', nombre: 'Ocre' }, { color: '#b6522d', nombre: 'Teja' }, { color: '#1c2420', nombre: 'Grafito' }
];
export const TIPOS_CUENTA = [
    { id: 'corriente', nombre: 'Corriente' }, { id: 'ahorro', nombre: 'Ahorro' }, { id: 'efectivo', nombre: 'Efectivo' },
    { id: 'inversion', nombre: 'Inversión' }, { id: 'independiente', nombre: 'Independiente' }
];

const ICONOS_TIPO = {
    corriente: '<svg viewBox="0 0 24 24"><path d="M3 10l9-6 9 6"/><line x1="5" y1="10" x2="5" y2="18"/><line x1="10" y1="10" x2="10" y2="18"/><line x1="14" y1="10" x2="14" y2="18"/><line x1="19" y1="10" x2="19" y2="18"/><line x1="3" y1="21" x2="21" y2="21"/></svg>',
    ahorro: '<svg viewBox="0 0 24 24"><path d="M19 9a7 6 0 1 0-3 8.5V20h3v-3.2A6 6 0 0 0 21 12h1"/><circle cx="15" cy="10" r="0.6"/><path d="M8 6.5a4 4 0 0 1 5-1"/></svg>',
    efectivo: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><line x1="6" y1="12" x2="6.01" y2="12"/><line x1="18" y1="12" x2="18.01" y2="12"/></svg>',
    inversion: '<svg viewBox="0 0 24 24"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/></svg>',
    independiente: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/></svg>'
};
export const iconoTipo = tipo => ICONOS_TIPO[tipo] || ICONOS_TIPO.corriente;
export const nombreTipo = tipo => (TIPOS_CUENTA.find(t => t.id === tipo) || TIPOS_CUENTA[0]).nombre;

// cuentas(), movimientos(), saldoActual(cuenta), saldoEnFecha(cuenta, 'AAAA-MM-DD'), objetivos(),
// ahorradoEnFecha(objetivo, 'AAAA-MM-DD') (vienen de resumen.js, que es quien los calcula)
let fuentes = null;
export function registrarPatrimonio(funciones) {
    fuentes = funciones;
}

const numero = v => parseFloat(v) || 0;
const redondear = v => Math.round(v * 100) / 100;

// --- TIPO, COLOR E INCLUSIÓN DE CADA CUENTA ---

export function tipoCuenta(c) {
    if (!c) return 'corriente';
    if (c.uso === 'independiente') return 'independiente';
    if (TIPOS_CUENTA.some(t => t.id === c.tipo) && c.tipo !== 'independiente') return c.tipo;
    // Las de antes: por lo que se ve en ellas
    const usos = { gastos: c.paraGastos !== false, inversiones: c.paraInversiones !== false };
    if (usos.inversiones && !usos.gastos) return 'inversion';
    const nombre = String(c.nombre || '').toLowerCase();
    if (/efectivo|cash|met[aá]lico|cartera f[ií]sica/.test(nombre)) return 'efectivo';
    if (/ahorro|remunerada|hucha|dep[oó]sito/.test(nombre)) return 'ahorro';
    return 'corriente';
}

export function colorCuenta(c) {
    if (c && COLORES_CUENTA.some(x => x.color === c.color)) return c.color;
    const lista = fuentes ? fuentes.cuentas() : [];
    const indice = Math.max(0, lista.indexOf(c));
    return COLORES_CUENTA[indice % COLORES_CUENTA.length].color;
}

export function enPatrimonio(c) {
    if (!c) return false;
    if (typeof c.enPatrimonio === 'boolean') return c.enPatrimonio;
    return tipoCuenta(c) !== 'independiente';
}

export function cuentasDeInversion() {
    return (fuentes ? fuentes.cuentas() : []).filter(c => tipoCuenta(c) === 'inversion');
}

// La cuenta de una cartera: la suya, si existe (sin ella, sus activos quedan sin cuenta)
const listaCuentas = () => { const l = fuentes ? fuentes.cuentas() : leerDato('cuentas'); return Array.isArray(l) ? l.filter(c => c && c.id) : []; };
export function cuentaDeCartera(cartera) {
    return (cartera && cartera.cuentaId && listaCuentas().find(c => c.id === cartera.cuentaId)) || null;
}

// El id de la cuenta de una operación ('' si no tiene ninguna): la suya o la de su cartera
export function cuentaDeOperacion(op, cuentas = listaCuentas()) {
    if (op && op.cuentaId && cuentas.some(c => c.id === op.cuentaId)) return op.cuentaId;
    const cartera = op ? carteraDeActivo(claveActivo(op)) : null;
    return cartera && cartera.cuentaId && cuentas.some(c => c.id === cartera.cuentaId) ? cartera.cuentaId : '';
}

// Cómo se reparte cada activo abierto entre cuentas: Map(clave -> [{ id, peso }]) con pesos que suman 1
// (según lo invertido que queda en cada cuenta; si no se puede saber, todo a la cuenta de su última operación)
function repartoPorCuenta(lista) {
    const cuentas = listaCuentas();
    const porCuenta = new Map();
    const ultima = new Map();
    lista.forEach(op => {
        const id = cuentaDeOperacion(op, cuentas);
        if (!porCuenta.has(id)) porCuenta.set(id, []);
        porCuenta.get(id).push(op);
        ultima.set(claveActivo(op), id);
    });
    const pesos = new Map();
    porCuenta.forEach((ops, id) => {
        calcularPosiciones(ops).forEach(p => {
            if (!(p.total > 0.005)) return;
            if (!pesos.has(p.clave)) pesos.set(p.clave, []);
            pesos.get(p.clave).push({ id, total: p.total });
        });
    });
    const reparto = new Map();
    pesos.forEach((partes, clave) => {
        const suma = partes.reduce((s, x) => s + x.total, 0);
        reparto.set(clave, partes.map(x => ({ id: x.id, peso: x.total / suma })));
    });
    return clave => reparto.get(clave) || [{ id: ultima.get(clave) || '', peso: 1 }];
}

// --- INVERSIONES DE CADA CUENTA ---

// Lo que valen ahora las inversiones, por cuenta: Map(cuentaId | '' -> { valor, invertido, filas: [{ nombre, valor }] })
// (las carteras cuentan como una sola fila, igual que en Inversiones)
function inversionesPorCuenta() {
    const porCuenta = new Map();
    const de = id => {
        if (!porCuenta.has(id)) porCuenta.set(id, { valor: 0, invertido: 0, filas: [] });
        return porCuenta.get(id);
    };
    // Suma a cada cuenta su parte (una fila por nombre en cada cuenta)
    const repartir = (partes, nombre, valor, invertido) => {
        const filas = new Map();
        partes.forEach(({ id, peso }) => {
            const destino = de(id);
            destino.valor += valor * peso;
            destino.invertido += invertido * peso;
            const fila = filas.get(id) || { nombre, valor: 0 };
            if (!filas.has(id)) { filas.set(id, fila); destino.filas.push(fila); }
            fila.valor += valor * peso;
        });
    };
    const lista = obtenerInversiones();
    const repartoDe = repartoPorCuenta(lista);
    const posiciones = calcularPosiciones(lista).filter(p => !p.cerrada && p.total > 0.005);
    const porCartera = new Map();
    posiciones.forEach(p => {
        const cartera = carteraDeActivo(p.clave);
        if (cartera) {
            if (!porCartera.has(cartera.id)) porCartera.set(cartera.id, { cartera, hijos: [] });
            porCartera.get(cartera.id).hijos.push(p);
            return;
        }
        const valor = valorActual(p.clave, p.participaciones, p.total);
        repartir(repartoDe(p.clave), p.nombre || p.isin || 'Sin nombre', valor === null ? p.total : valor, p.total);
    });
    porCartera.forEach(({ cartera, hijos }) => {
        const total = hijos.reduce((s, h) => s + h.total, 0);
        // Una cartera se valora entera o sumando sus activos (todos deben estar valorados)
        let valor = valorActual(`cartera:${cartera.id}`, 0, total);
        if (valor === null) {
            const valores = hijos.map(h => valorActual(h.clave, h.participaciones, h.total));
            valor = valores.every(v => v !== null) ? valores.reduce((s, v) => s + v, 0) : total;
        }
        // Se reparte según lo invertido de cada activo en cada cuenta
        const pesos = new Map();
        hijos.forEach(h => repartoDe(h.clave).forEach(({ id, peso }) => pesos.set(id, (pesos.get(id) || 0) + h.total * peso)));
        repartir([...pesos].map(([id, t]) => ({ id, peso: total > 0 ? t / total : 0 })), cartera.nombre, valor, total);
    });
    porCuenta.forEach(x => x.filas.sort((a, b) => b.valor - a.valor));
    return porCuenta;
}

// Fecha del último precio usado (la más reciente de las valoraciones de lo que hay ahora)
function fechaUltimoPrecio() {
    let ultima = '';
    const posiciones = calcularPosiciones(obtenerInversiones()).filter(p => !p.cerrada && p.total > 0.005);
    const claves = new Set(posiciones.map(p => p.clave));
    posiciones.forEach(p => { const c = carteraDeActivo(p.clave); if (c) claves.add(`cartera:${c.id}`); });
    claves.forEach(clave => { const f = fechaValoracion(clave); if (f && f > ultima) ultima = f; });
    return ultima ? ultima.substring(0, 10) : '';
}

// Lo invertido en cada cuenta en una fecha pasada, llevado a valor con la proporción valor/invertido de ese día
// (del histórico de Inversiones; si no hay, cuenta por lo invertido)
function inversionesEnFecha(fecha) {
    const lista = obtenerInversiones().filter(inv => (inv.fecha || '') <= fecha);
    const posiciones = calcularPosiciones(lista).filter(p => !p.cerrada && p.total > 0.005);
    const historico = (obtenerHistoricoValor() || []).filter(p => p && p.fecha && p.fecha <= fecha && numero(p.invertido) > 0 && p.valor !== null && p.valor !== undefined);
    const ultimo = historico.length ? historico.reduce((a, b) => (b.fecha > a.fecha ? b : a)) : null;
    const proporcion = ultimo ? numero(ultimo.valor) / numero(ultimo.invertido) : 1;
    const repartoDe = repartoPorCuenta(lista);
    const porCuenta = new Map();
    posiciones.forEach(p => repartoDe(p.clave).forEach(({ id, peso }) => {
        porCuenta.set(id, (porCuenta.get(id) || 0) + p.total * proporcion * peso);
    }));
    return porCuenta;
}

// --- PATRIMONIO ---

function objetivosDe(id) {
    return (fuentes ? fuentes.objetivos() : []).filter(o => o && o.cuentaId && o.cuentaId === id);
}
function objetivosSinCuenta() {
    const ids = new Set((fuentes ? fuentes.cuentas() : []).map(c => c.id));
    return (fuentes ? fuentes.objetivos() : []).filter(o => o && !(o.cuentaId && ids.has(o.cuentaId)));
}

// Datos de cada cuenta para su tarjeta y para el patrimonio
export function datosCuenta(c, inversiones = inversionesPorCuenta()) {
    const efectivo = fuentes.saldoActual(c);
    const inv = inversiones.get(c.id) || null;
    const invertido = inv ? inv.valor : 0;
    const objetivos = objetivosDe(c.id);
    const enObjetivos = objetivos.reduce((s, o) => s + Math.max(0, ahorradoObjetivo(o, fuentes.movimientos())), 0);
    return {
        cuenta: c, tipo: tipoCuenta(c), color: colorCuenta(c), incluida: enPatrimonio(c),
        efectivo, invertido, total: redondear(efectivo + invertido), filasInversion: inv ? inv.filas : [],
        objetivos, enObjetivos: redondear(enObjetivos), disponible: redondear(efectivo - enObjetivos)
    };
}

export function datosPatrimonio() {
    const inversiones = inversionesPorCuenta();
    const cuentas = fuentes.cuentas().map(c => datosCuenta(c, inversiones));
    const filas = cuentas.filter(d => d.incluida);
    const sueltas = inversiones.get('') || null; // inversiones sin cuenta
    const sinCuenta = objetivosSinCuenta().filter(o => ahorradoObjetivo(o, fuentes.movimientos()) > 0.005);
    const extra = [];
    if (sueltas && sueltas.valor > 0.005) extra.push({ id: 'inversiones', nombre: 'Inversiones', total: redondear(sueltas.valor), sub: sueltas.filas });
    if (sinCuenta.length) extra.push({ id: 'objetivos', nombre: 'Objetivos', total: redondear(sinCuenta.reduce((s, o) => s + ahorradoObjetivo(o, fuentes.movimientos()), 0)), sub: sinCuenta.map(o => ({ nombre: o.nombre, valor: ahorradoObjetivo(o, fuentes.movimientos()), objetivo: true })) });
    const total = redondear(filas.reduce((s, d) => s + d.total, 0) + extra.reduce((s, x) => s + x.total, 0));
    return { total, filas, extra, excluidas: cuentas.filter(d => !d.incluida), fechaPrecio: fechaUltimoPrecio(), cuentas, hayInversiones: inversiones.size > 0 };
}

// Patrimonio a final de un día pasado (con los movimientos hasta ese día)
function patrimonioEnFecha(fecha) {
    const inversiones = inversionesEnFecha(fecha);
    let total = 0;
    fuentes.cuentas().forEach(c => {
        if (!enPatrimonio(c)) return;
        total += fuentes.saldoEnFecha(c, fecha) + (inversiones.get(c.id) || 0);
    });
    total += inversiones.get('') || 0;
    objetivosSinCuenta().forEach(o => { total += Math.max(0, fuentes.ahorradoEnFecha(o, fecha)); });
    return redondear(total);
}

// --- FOTOS DE CADA MES ---

const mesDe = fecha => fecha.substring(0, 7);
function finDeMes(mes) {
    const [a, m] = mes.split('-').map(Number);
    const d = new Date(a, m, 0);
    return `${mes}-${String(d.getDate()).padStart(2, '0')}`;
}
function mesAnterior(mes, n = 1) {
    const [a, m] = mes.split('-').map(Number);
    const d = new Date(a, m - 1 - n, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function leerFotos() {
    const guardadas = leerDato('patrimonioMensual');
    return guardadas && typeof guardadas === 'object' && !Array.isArray(guardadas) ? guardadas : {};
}

// La del mes actual se va poniendo al día: al acabar el mes queda la del último día
function guardarFoto(total) {
    const fotos = leerFotos();
    const mes = mesDe(obtenerFechaHoy());
    if (fotos[mes] === total) return;
    fotos[mes] = total;
    guardarDato('patrimonioMensual', fotos);
}

// Total a final de un mes pasado: su foto o, si no la hay, reconstruido
function totalDeMes(mes, fotos = leerFotos()) {
    return typeof fotos[mes] === 'number' && isFinite(fotos[mes]) ? fotos[mes] : patrimonioEnFecha(finDeMes(mes));
}

// Primer mes con datos (movimientos, inversiones, traspasos o el saldo inicial de una cuenta)
function primerMes() {
    let primero = mesDe(obtenerFechaHoy());
    const mirar = f => { if (f && /^\d{4}-\d{2}/.test(f) && f.substring(0, 7) < primero) primero = f.substring(0, 7); };
    fuentes.movimientos().forEach(m => mirar(m && m.fecha));
    obtenerInversiones().forEach(i => mirar(i && i.fecha));
    fuentes.cuentas().forEach(c => mirar(c.fechaSaldoInicial));
    Object.keys(leerFotos()).forEach(mirar);
    return primero;
}

// Evolución: un punto por mes (los pasados, de su foto o reconstruidos; el último, el de ahora)
export function evolucionPatrimonio(maximo = 24) {
    const ahora = datosPatrimonio().total;
    const actual = mesDe(obtenerFechaHoy());
    const desde = primerMes();
    const fotos = leerFotos();
    const puntos = [];
    for (let mes = actual, n = 0; mes >= desde && n < maximo; mes = mesAnterior(mes), n++) {
        puntos.unshift({ mes, total: mes === actual ? ahora : totalDeMes(mes, fotos), foto: mes !== actual && typeof fotos[mes] === 'number' });
    }
    return puntos;
}

// --- FORMATO ---

function euros(valor) {
    if (modoDiscreto()) return `${IMPORTE_OCULTO} €`;
    const r = redondear(valor);
    return `${formatoNumero(r, Number.isInteger(r) ? 0 : 2).replace('-', '−')} €`;
}
const conSigno = valor => (modoDiscreto() ? `${IMPORTE_OCULTO} €` : `${valor >= 0 ? '+' : '−'}${euros(Math.abs(valor))}`);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fechaLarga(fecha) {
    const [a, m, d] = fecha.split('-').map(Number);
    return `${d} de ${MESES[m - 1]}${String(a) === obtenerFechaHoy().substring(0, 4) ? '' : ` de ${a}`}`;
}
const porcentaje = (parte, total) => (total > 0 ? `${formatoNumero((parte / total) * 100, 0)} %` : '');

// Mini gráfico de los últimos 6 meses (saldo a final de cada mes y el de ahora)
function miniGrafico(valores) {
    if (valores.length < 2) return '';
    const ancho = 84, alto = 34;
    const min = Math.min(...valores), max = Math.max(...valores);
    const rango = max - min || 1;
    const puntos = valores.map((v, i) => `${((i / (valores.length - 1)) * (ancho - 4) + 2).toFixed(1)},${(alto - 3 - ((v - min) / rango) * (alto - 6)).toFixed(1)}`);
    const [ux, uy] = puntos[puntos.length - 1].split(',');
    return `<svg class="cta-grafico" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true"><polyline points="${puntos.join(' ')}"/><circle cx="${ux}" cy="${uy}" r="2.6"/></svg>`;
}

// --- TARJETAS DE LAS CUENTAS ---

export function htmlTarjetasCuentas() {
    const inversiones = inversionesPorCuenta();
    const actual = mesDe(obtenerFechaHoy());
    const meses = [5, 4, 3, 2, 1].map(n => finDeMes(mesAnterior(actual, n)));
    const inversionesMes = new Map(meses.map(f => [f, inversionesEnFecha(f)]));
    const tarjetas = fuentes.cuentas().map(c => {
        const d = datosCuenta(c, inversiones);
        const historia = meses.map(f => fuentes.saldoEnFecha(c, f) + (inversionesMes.get(f).get(c.id) || 0));
        historia.push(d.total);
        const cambioMes = redondear(d.total - historia[historia.length - 2]);
        const lineas = [`<small class="cta-linea">${Math.abs(cambioMes) < 0.005 ? 'Sin cambios este mes' : `${conSigno(cambioMes)} este mes`}</small>`];
        if (d.tipo === 'inversion' && (d.invertido > 0.005 || inversiones.has(c.id))) lineas.push(`<small class="cta-linea">Invertido ${euros(d.invertido)} · Efectivo ${euros(d.efectivo)}</small>`);
        else if (d.objetivos.length) lineas.push(`<small class="cta-linea">Disponible ${euros(d.disponible)} · En objetivos ${euros(d.enObjetivos)}</small>`);
        if (!d.incluida) lineas.push('<small class="cta-linea">No cuenta en el patrimonio</small>');
        return `<button type="button" class="cta" data-cuenta="${escaparHTML(c.id)}" style="--cta-color: ${d.color}" aria-label="${escaparHTML(c.nombre)}: ${euros(d.total)}. Editar cuenta">
            <span class="cta-cabecera">
                <span class="cta-icono" aria-hidden="true">${iconoTipo(d.tipo)}</span>
                <span class="cta-nombre"><b>${escaparHTML(c.nombre)}</b><span class="cta-tipo">${nombreTipo(d.tipo)}</span></span>
            </span>
            ${miniGrafico(historia)}
            <b class="cta-saldo" data-cifra="r:cuenta:${escaparHTML(c.id)}" data-valor="${d.total}">${euros(d.total)}</b>
            ${lineas.slice(0, 2).join('')}
        </button>`;
    });
    tarjetas.push(`<button type="button" class="cta cta-nueva" id="btn-nueva-cuenta"><span class="cta-mas" aria-hidden="true">+</span><b>Añadir cuenta</b></button>`);
    return tarjetas.join('');
}

// --- TARJETA DEL PATRIMONIO ---

export function htmlPatrimonio() {
    const p = datosPatrimonio();
    guardarFoto(p.total);
    const actual = mesDe(obtenerFechaHoy());
    const anterior = totalDeMes(mesAnterior(actual));
    const cambio = redondear(p.total - anterior);
    const hayAnterior = Math.abs(anterior) > 0.005;
    const variacion = hayAnterior ? (cambio / Math.abs(anterior)) * 100 : null;
    const baja = cambio < -0.005;
    const textoVariacion = variacion === null ? (Math.abs(cambio) > 0.005 ? `${conSigno(cambio)} este mes` : 'Sin cambios este mes')
        : `${variacion >= 0 ? '+' : '−'}${formatoNumero(Math.abs(variacion), 1)} % este mes`;

    const positivas = [...p.filas.map(d => ({ id: d.cuenta.id, nombre: d.cuenta.nombre, total: d.total, color: d.color })),
        ...p.extra.map((x, i) => ({ id: x.id, nombre: x.nombre, total: x.total, color: i ? 'var(--r-texto-3)' : 'var(--r-acento)' }))];
    const suma = positivas.reduce((s, x) => s + Math.max(0, x.total), 0);
    const barra = suma > 0 ? positivas.filter(x => x.total > 0.005)
        .map(x => `<span style="width: ${((x.total / suma) * 100).toFixed(2)}%; background: ${x.color}" title="${escaparHTML(x.nombre)}"></span>`).join('') : '';

    const subfila = (nombre, valor, objetivo = false) => `<li class="pat-sub"><span>${objetivo ? '<i aria-hidden="true">◎</i> ' : ''}${escaparHTML(nombre)}</span><span>${euros(valor)}</span></li>`;
    const filas = p.filas.map(d => {
        const sub = [];
        if (d.tipo === 'inversion' && d.filasInversion.length) {
            d.filasInversion.forEach(f => sub.push(subfila(f.nombre, f.valor)));
            sub.push(subfila('Efectivo', d.efectivo));
        } else if (d.objetivos.length) {
            sub.push(subfila('Disponible', d.disponible));
            d.objetivos.forEach(o => sub.push(subfila(o.nombre, ahorradoObjetivo(o, fuentes.movimientos()), true)));
        }
        return `<li class="pat-fila"><span class="pat-punto" style="background: ${d.color}"></span><span class="pat-nombre">${escaparHTML(d.cuenta.nombre)}</span><span class="pat-importe">${euros(d.total)}</span><span class="pat-pct">${porcentaje(Math.max(0, d.total), suma)}</span></li>${sub.length ? `<ul class="pat-subs">${sub.join('')}</ul>` : ''}`;
    });
    p.extra.forEach((x, i) => {
        const sub = x.sub.map(f => subfila(f.nombre, f.valor, !!f.objetivo)).join('');
        filas.push(`<li class="pat-fila"><span class="pat-punto" style="background: ${i ? 'var(--r-texto-3)' : 'var(--r-acento)'}"></span><span class="pat-nombre">${escaparHTML(x.nombre)}</span><span class="pat-importe">${euros(x.total)}</span><span class="pat-pct">${porcentaje(Math.max(0, x.total), suma)}</span></li>${sub ? `<ul class="pat-subs">${sub}</ul>` : ''}`);
    });

    const pie = [];
    if (p.hayInversiones && p.fechaPrecio) pie.push(`Inversiones con el último precio (${fechaLarga(p.fechaPrecio)})`);
    else if (p.hayInversiones) pie.push('Inversiones por lo invertido (sin precio actual)');
    if (p.excluidas.length) pie.push(`No incluye: ${p.excluidas.map(d => escaparHTML(d.cuenta.nombre)).join(', ')}`);

    return `
        <div class="pat-cabecera">
            <h2 class="r-titulo">Patrimonio</h2>
            <span class="pat-variacion${baja ? ' baja' : ''}">${textoVariacion}</span>
        </div>
        <b class="pat-total" data-cifra="r:patrimonio" data-valor="${p.total}">${euros(p.total)}</b>
        ${barra ? `<div class="pat-barra" aria-hidden="true">${barra}</div>` : ''}
        ${filas.length ? `<ul class="pat-filas">${filas.join('')}</ul>` : '<p class="texto-ayuda">Añade tus cuentas para ver aquí todo lo que tienes.</p>'}
        ${pie.length ? `<p class="pat-pie">${pie.join('<br>')}</p>` : ''}`;
}

// --- DETALLE: EVOLUCIÓN MES A MES ---

export function htmlEvolucionPatrimonio() {
    const puntos = evolucionPatrimonio(12);
    if (puntos.length < 2) return '<p class="texto-ayuda">La evolución se irá dibujando mes a mes.</p>';
    const max = Math.max(...puntos.map(p => p.total), 0);
    const min = Math.min(...puntos.map(p => p.total), 0);
    const rango = max - min || 1;
    const barras = puntos.map((p, i) => {
        const alto = Math.max(3, (Math.abs(p.total) / rango) * 100);
        const anterior = i ? puntos[i - 1].total : null;
        const [a, m] = p.mes.split('-').map(Number);
        const etiqueta = `${MESES_CORTOS[m - 1]}${m === 1 || i === 0 ? ` ${String(a).slice(2)}` : ''}`;
        return `<button type="button" class="pat-col${i === puntos.length - 1 ? ' actual' : ''}${p.total < 0 ? ' negativa' : ''}" data-pat-mes="${i}"
            aria-label="${MESES[m - 1]} de ${a}: ${euros(p.total)}${anterior !== null ? `, ${conSigno(p.total - anterior)} respecto al mes anterior` : ''}">
            <span class="pat-col-barra" style="height: ${alto.toFixed(1)}%"></span><small>${etiqueta}</small></button>`;
    }).join('');
    const ultimo = puntos[puntos.length - 1], primero = puntos[0];
    return `<div class="pat-evo-info" aria-live="polite"><small id="pat-evo-mes">Ahora</small><b id="pat-evo-valor">${euros(ultimo.total)}</b>
            <small id="pat-evo-cambio">${conSigno(ultimo.total - primero.total)} desde ${MESES[Number(primero.mes.substring(5, 7)) - 1]} de ${primero.mes.substring(0, 4)}</small></div>
        <div class="pat-evo">${barras}</div>
        <p class="texto-ayuda">Cada barra es el patrimonio al acabar el mes (la última, el de ahora). Toca una para ver su importe.</p>`;
}

// Al tocar una barra del detalle: su mes y su importe arriba
export function elegirMesEvolucion(i) {
    const puntos = evolucionPatrimonio(12);
    const p = puntos[i];
    if (!p) return;
    const [a, m] = p.mes.split('-').map(Number);
    const ultimo = i === puntos.length - 1;
    document.getElementById('pat-evo-mes').textContent = ultimo ? 'Ahora' : `Final de ${MESES[m - 1]} de ${a}`;
    document.getElementById('pat-evo-valor').textContent = euros(p.total);
    document.getElementById('pat-evo-cambio').textContent = i ? `${conSigno(p.total - puntos[i - 1].total)} respecto al mes anterior` : 'Primer mes con datos';
    document.querySelectorAll('.pat-col').forEach((b, j) => b.classList.toggle('elegida', j === i));
}

