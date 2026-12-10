// Grupos de gasto: cada categoría de gasto pertenece a un grupo (Fijos, Día a día, Caprichos…).
// Un grupo puede tener un límite por periodo (mes natural o ciclo de nómina, ver periodos.js); la app avisa al
// llegar al 80 % y cuando se pasa.
// Las categorías de ingreso no tienen grupo. Los movimientos de tipo "inversion" van siempre al grupo Inversión.
//
// Se guarda en localStorage ('grupos'):
//   { lista: [{ id, nombre, color, icono (clave de ICONOS_GRUPO, iconos-grupo.js), limite (número o null), limiteDesde: 'AAAA-MM' (clave del periodo), orden }],
//     categorias: { 'Comida': 'dia', … },   // categoría de gasto -> id del grupo
//     aviso80: true, sobrante: 'pierde' | 'acumula',
//     combinadas: [{ id, nombre, grupos: [ids] (2 o más), limite (número o null), limiteDesde, destacar, enResumen }],
//     orden: [ids] }   // orden de la vista Grupos de Gastos: grupos y combinadas mezclados
// Los grupos, los límites y los avisos se calculan sobre el gasto personal (sin apartados), como el resto de la app.
// Una tarjeta combinada solo suma el gasto de sus grupos (un grupo puede estar en varias): no cambia ni los grupos
// ni las categorías. Las copias anteriores no traen combinadas ni orden: se restauran sin ellas.
//
// Grupos de cuentas independientes (cuentas-independientes.js): uno por cada cuenta con "Saldo independiente",
// con cuenta: id de la cuenta. Se crean, renombran y quitan solos con la cuenta (sincronizarGruposDeCuentas).
// Todos los movimientos de la cuenta van a su grupo. No tienen categorías, no entran en las combinadas ni en
// lo general (obtenerGrupos solo da los generales); sí tienen color, límite, aviso del 80 % y orden.

import { leerDato, guardarDato, guardarTexto, nuevoId } from './datos.js?v=97';
import { escaparHTML, formatoNumero, modoDiscreto, IMPORTE_OCULTO, leerImporte } from './utils.js?v=97';
import { periodoDeFecha, periodoActual, periodoDesplazado, fechaCambioCiclo, palabraPeriodo, esModoNomina, alCambiarPeriodos } from './periodos.js?v=97';
import { esPersonal, cuentaIndependienteDe, cuentasIndependientes } from './cuentas-independientes.js?v=97';
import { ICONOS_GRUPO, iconoPorDefecto, iconoValido, htmlIcono } from './iconos-grupo.js?v=97';
import { obtenerApartados, apartadoPorId, actualizarApartado } from './configuracion.js?v=97';

export const COLORES_GRUPO = ['#1d5c3f', '#5aa784', '#c4572f', '#1d6a8a', '#6a47b8', '#b88a1e'];
export const ID_INVERSION = 'inversion';
// Las tarjetas de los apartados (Hogar) van en la misma cuadrícula: su id en "orden" y "anchas" es 'apartado-' + id
export const PREFIJO_APARTADO = 'apartado-';
const esIdApartado = id => String(id).startsWith(PREFIJO_APARTADO);
export const ICONO_CARTERA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><path d="M16 14h.01"/></svg>';
const ID_DIA = 'dia';

const GRUPOS_INICIALES = [
    { id: 'fijos', nombre: 'Fijos', color: '#1d5c3f' },
    { id: ID_DIA, nombre: 'Día a día', color: '#5aa784' },
    { id: 'caprichos', nombre: 'Caprichos', color: '#c4572f' },
    { id: ID_INVERSION, nombre: 'Inversión', color: '#1d6a8a' }
];

// Reparto la primera vez: por palabras del nombre de la categoría. Lo que no encaja va a Día a día.
const PALABRAS = {
    fijos: ['alquiler', 'vivienda', 'hipoteca', 'luz', 'electric', 'agua', 'internet', 'fibra', 'movil', 'telefon', 'suscrip', 'gimnas', 'gym', 'seguro'],
    caprichos: ['restaur', 'ropa', 'ocio', 'plan', 'regalo', 'viaje', 'vacacion'],
    dia: ['supermerc', 'super', 'comida', 'aliment', 'transporte', 'gasolina', 'combustible', 'farmacia', 'salud', 'medic']
};

const normalizar = texto => String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function grupoSugerido(categoria) {
    const palabras = normalizar(categoria).split(/[^a-z0-9]+/).filter(Boolean);
    for (const id of ['fijos', 'caprichos', 'dia']) {
        if (palabras.some(p => PALABRAS[id].some(clave => p.startsWith(clave)))) return id;
    }
    return ID_DIA;
}

let datos = cargar();
let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, obtenerMovimientos, obtenerCategorias, alCambiar

function gruposPorDefecto(categoriasGasto) {
    const lista = GRUPOS_INICIALES.map((g, orden) => ({ ...g, icono: iconoPorDefecto(g), limite: null, limiteDesde: '', orden }));
    const categorias = {};
    (categoriasGasto || []).forEach(c => { categorias[c] = grupoSugerido(c); });
    return { lista, categorias, aviso80: true, sobrante: 'pierde', combinadas: [], orden: lista.map(g => g.id), anchas: [] };
}

function limpiarCombinadas(valor, ids) {
    return (Array.isArray(valor) ? valor : [])
        .filter(c => c && c.id && c.nombre && Array.isArray(c.grupos))
        .map(c => ({
            id: String(c.id), nombre: String(c.nombre), grupos: [...new Set(c.grupos.map(String))].filter(id => ids.has(id)),
            limite: Number(c.limite) > 0 ? Number(c.limite) : null, limiteDesde: typeof c.limiteDesde === 'string' ? c.limiteDesde : '',
            destacar: c.destacar === true, enResumen: c.enResumen === true
        }))
        .filter(c => c.grupos.length);
}

// Orden de la vista Grupos: los que falten van al final (los grupos en su orden), sin repetir ni ids que ya no existan
function limpiarOrden(orden, lista, combinadas) {
    const validos = new Set([...lista.map(g => g.id), ...combinadas.map(c => c.id)]);
    const resultado = [...new Set((Array.isArray(orden) ? orden : []).map(String))].filter(id => validos.has(id) || esIdApartado(id));
    lista.forEach(g => { if (!resultado.includes(g.id)) resultado.push(g.id); });
    combinadas.forEach(c => { if (!resultado.includes(c.id)) resultado.push(c.id); });
    return resultado;
}

function limpiar(valor, categoriasGasto) {
    if (!valor || !Array.isArray(valor.lista) || !valor.lista.length) return gruposPorDefecto(categoriasGasto);
    const lista = valor.lista
        .filter(g => g && g.id && g.nombre)
        .map((g, i) => ({
            id: String(g.id), nombre: String(g.nombre), color: /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : COLORES_GRUPO[i % COLORES_GRUPO.length],
            // Las copias de antes no traen icono: el de siempre de cada grupo
            icono: iconoValido(g.icono) ? g.icono : iconoPorDefecto(g),
            limite: Number(g.limite) > 0 ? Number(g.limite) : null, limiteDesde: typeof g.limiteDesde === 'string' ? g.limiteDesde : '',
            orden: Number.isFinite(Number(g.orden)) ? Number(g.orden) : i,
            ...(g.cuenta ? { cuenta: String(g.cuenta) } : {})
        }))
        .sort((a, b) => a.orden - b.orden);
    if (!lista.length) return gruposPorDefecto(categoriasGasto);
    lista.forEach((g, i) => { g.orden = i; });
    // Los grupos de cuentas no tienen categorías ni entran en las combinadas
    const ids = new Set(lista.filter(g => !g.cuenta).map(g => g.id));
    const categorias = {};
    Object.entries(valor.categorias && typeof valor.categorias === 'object' ? valor.categorias : {}).forEach(([c, id]) => { if (ids.has(id)) categorias[c] = id; });
    const combinadas = limpiarCombinadas(valor.combinadas, ids);
    // Tamaño de las tarjetas de Gastos > Grupos: las que están en "anchas" ocupan las 2 columnas. Las combinadas que
    // estaban en "Destacar arriba" (copias y datos de antes) pasan a ser anchas.
    const validas = new Set([...lista.map(g => g.id), ...combinadas.map(c => c.id)]);
    const anchas = [...new Set([...(Array.isArray(valor.anchas) ? valor.anchas.map(String) : []),
        ...combinadas.filter(c => c.destacar).map(c => c.id)])].filter(id => validas.has(id) || esIdApartado(id));
    combinadas.forEach(c => { c.destacar = false; });
    return { lista, categorias, aviso80: valor.aviso80 !== false, sobrante: valor.sobrante === 'acumula' ? 'acumula' : 'pierde',
        combinadas, orden: limpiarOrden(valor.orden, lista, combinadas), anchas };
}

function cargar() {
    const guardado = leerDato('grupos');
    const nuevo = !Array.isArray(guardado.lista);
    const categoriasGasto = (leerDato('categorias').gasto) || [];
    const resultado = limpiar(nuevo ? null : guardado, categoriasGasto);
    // La primera vez con esta versión se crean los grupos y se reparten las categorías que ya hay
    if (nuevo) guardarDato('grupos', resultado);
    return resultado;
}

function guardar() {
    guardarDato('grupos', datos);
}

// --- CONSULTAS ---

// Los grupos generales (sin los de cuentas independientes)
export function obtenerGrupos() {
    return datos.lista.filter(g => !g.cuenta);
}

export function gruposDeCuentas() {
    return datos.lista.filter(g => g.cuenta);
}

export const esGrupoDeCuenta = id => !!(grupoPorId(id) || {}).cuenta;
export const grupoDeCuenta = cuentaId => datos.lista.find(g => g.cuenta === cuentaId) || null;

// Crea, renombra o quita los grupos de las cuentas independientes para que sean uno por cuenta, con su nombre.
// Si se ha quitado su tarjeta de Gastos (tarjetaGastos: false en la cuenta), no se vuelve a crear sola: sus
// movimientos siguen siendo de la cuenta y no cuentan en lo general. Devuelve si ha cambiado algo.
export function sincronizarGruposDeCuentas() {
    const cuentas = cuentasIndependientes().filter(c => c.tarjetaGastos !== false);
    const ids = new Set(cuentas.map(c => c.id));
    let cambiado = false;
    const sobran = datos.lista.filter(g => g.cuenta && !ids.has(g.cuenta)).map(g => g.id);
    if (sobran.length) {
        datos.lista = datos.lista.filter(g => !sobran.includes(g.id));
        datos.orden = datos.orden.filter(id => !sobran.includes(id));
        datos.anchas = datos.anchas.filter(id => !sobran.includes(id));
        cambiado = true;
    }
    cuentas.forEach(c => {
        const g = grupoDeCuenta(c.id);
        if (g) {
            if (g.nombre !== c.nombre) { g.nombre = c.nombre; cambiado = true; }
            return;
        }
        const usados = new Set(datos.lista.map(x => x.color));
        const color = COLORES_GRUPO.find(x => !usados.has(x)) || COLORES_GRUPO[datos.lista.length % COLORES_GRUPO.length];
        const nuevo = { id: `cuenta-${c.id}`, nombre: c.nombre, color, icono: 'cartera', limite: null, limiteDesde: '', orden: datos.lista.length, cuenta: c.id };
        datos.lista.push(nuevo);
        datos.orden.push(nuevo.id);
        cambiado = true;
    });
    if (cambiado) {
        datos.lista.forEach((g, i) => { g.orden = i; });
        guardar();
        if (!pantalla.classList.contains('oculto')) renderizarPantallaGrupos();
    }
    return cambiado;
}

// Antes de quitar el grupo de una cuenta (al eliminarla o pasarla a dinero general): cómo volver a ponerlo igual
export function copiaGrupoDeCuenta(cuentaId) {
    const g = grupoDeCuenta(cuentaId);
    if (!g) return () => {};
    const grupo = { ...g }, posicionLista = datos.lista.indexOf(g), posicionOrden = datos.orden.indexOf(g.id);
    return () => {
        if (grupoDeCuenta(cuentaId)) return;
        datos.lista.splice(Math.min(posicionLista, datos.lista.length), 0, grupo);
        datos.lista.forEach((x, i) => { x.orden = i; });
        datos.orden.splice(posicionOrden < 0 ? datos.orden.length : Math.min(posicionOrden, datos.orden.length), 0, grupo.id);
        guardar();
    };
}

export function grupoPorId(id) {
    return datos.lista.find(g => g.id === id) || null;
}

export function obtenerDatosGrupos() {
    return datos;
}

// Copia de seguridad. Las copias anteriores no traen grupos: se crean los de siempre con las categorías de la copia.
export function reemplazarGrupos(valor, categoriasGasto) {
    datos = limpiar(valor, categoriasGasto);
    guardar();
    try { localStorage.removeItem('avisosGrupos'); } catch (error) { /* sin acceso */ }
    if (!pantalla.classList.contains('oculto')) renderizarPantallaGrupos();
}

// --- TARJETAS COMBINADAS ---

export function obtenerCombinadas() {
    return datos.combinadas;
}

export function combinadaPorId(id) {
    return datos.combinadas.find(c => c.id === id) || null;
}

// Los grupos (que siguen existiendo) que suma una combinada
export function gruposDeCombinada(c) {
    return c ? c.grupos.map(grupoPorId).filter(Boolean) : [];
}

export const formulaCombinada = c => gruposDeCombinada(c).map(g => g.nombre).join(' + ');

// Lo gastado por una tarjeta (grupo o combinada) en unos periodos. porGrupo: gastoPorGrupo ya calculado (opcional)
export function gastoDeTarjeta(tarjeta, movimientos, meses, porGrupo = null) {
    const totales = porGrupo || gastoPorGrupo(movimientos, meses, !!(tarjeta && tarjeta.cuenta));
    if (tarjeta && Array.isArray(tarjeta.grupos)) return tarjeta.grupos.reduce((s, id) => s + (totales[id] || 0), 0);
    return tarjeta ? totales[tarjeta.id] || 0 : 0;
}

// Las tarjetas de la vista Grupos en su orden: [{ tipo: 'grupo' | 'cuenta' | 'combinada', tarjeta, ancha }]
// Orden en que se ven las tarjetas en la cuadrícula de 2 columnas: si una ancha llega cuando una pequeña está sola en
// su fila, la siguiente pequeña sube a rellenar el hueco y la ancha va detrás (las pequeñas no cambian su orden entre
// ellas). Las tarjetas se pintan en este orden, así el orden de la página es el que se ve (y arrastrar funciona igual).
export function ordenVisual(lista, esAncha) {
    const fuera = [], esperando = [];
    let sola = null;
    lista.forEach(x => {
        if (esAncha(x)) { if (sola) esperando.push(x); else fuera.push(x); return; }
        if (!sola) { sola = x; return; }
        fuera.push(sola, x, ...esperando);
        sola = null; esperando.length = 0;
    });
    if (sola) fuera.push(sola);
    return [...fuera, ...esperando];
}

// La tarjeta de un apartado: { id: 'apartado-hogar', apartado: 'hogar', nombre, icono, limite, limiteDesde, acumulado }
export function tarjetaApartado(id) {
    const a = esIdApartado(id) ? apartadoPorId(String(id).slice(PREFIJO_APARTADO.length)) : null;
    if (!a) return null;
    const t = { id: PREFIJO_APARTADO + a.id, apartado: a.id, nombre: a.nombre, acumulado: !!a.acumulado,
        limite: a.limite > 0 ? a.limite : null, limiteDesde: a.limiteDesde || '' };
    t.icono = iconoValido(a.icono) ? a.icono : iconoPorDefecto(t);
    return t;
}
const idsApartados = () => obtenerApartados().map(a => PREFIJO_APARTADO + a.id);

export function tarjetasEnOrden() {
    const apartados = idsApartados();
    const ids = [...datos.orden.filter(id => !esIdApartado(id) || apartados.includes(id)), ...apartados.filter(id => !datos.orden.includes(id))];
    return ordenVisual(ids.map(id => {
        const ancha = datos.anchas.includes(id);
        const g = grupoPorId(id);
        if (g) return { tipo: g.cuenta ? 'cuenta' : 'grupo', tarjeta: g, ancha };
        const c = combinadaPorId(id);
        if (c) return { tipo: 'combinada', tarjeta: c, ancha };
        const a = tarjetaApartado(id);
        return a ? { tipo: 'apartado', tarjeta: a, ancha } : null;
    }).filter(Boolean), x => x.ancha);
}

// El límite de un apartado, por periodo (sin lo sobrante de antes); null lo quita
export function fijarLimiteApartado(id, limite) {
    const t = tarjetaApartado(id);
    if (!t) return;
    actualizarApartado(t.apartado, { limite: limite || null, limiteDesde: limite ? periodoActual() : '' });
}

// Tamaño de una tarjeta: 'ancho' (las 2 columnas) o 'pequeno' (un cuadrado de la cuadrícula)
export const tamanoTarjeta = id => (datos.anchas.includes(id) ? 'ancho' : 'pequeno');
export function fijarTamanoTarjeta(id, tamano) {
    datos.anchas = datos.anchas.filter(x => x !== id);
    if (tamano === 'ancho') datos.anchas.push(id);
    guardar();
}

// Pone las tarjetas en este orden (el que queda tras arrastrar una). Los que falten siguen detrás.
export function fijarOrdenTarjetas(ids) {
    const validos = new Set([...datos.orden, ...idsApartados()]);
    const orden = [...new Set(ids)].filter(id => validos.has(id));
    datos.orden.forEach(id => { if (!orden.includes(id)) orden.push(id); });
    datos.orden = orden;
    const posicion = new Map(orden.map((x, i) => [x, i]));
    datos.lista.sort((a, b) => posicion.get(a.id) - posicion.get(b.id));
    datos.lista.forEach((g, i) => { g.orden = i; });
    guardar();
}

// Crea o actualiza una combinada. Devuelve la combinada guardada.
export function guardarCombinada({ id = null, nombre, grupos, limite, enResumen }) {
    let c = id ? combinadaPorId(id) : null;
    if (!c) {
        c = { id: nuevoId(), nombre, grupos: [], limite: null, limiteDesde: '', destacar: false, enResumen: false };
        datos.combinadas.push(c);
        datos.orden.push(c.id);
    }
    if ((limite || null) !== (c.limite || null)) c.limiteDesde = limite ? periodoActual() : '';
    Object.assign(c, { nombre, grupos: [...new Set(grupos)].filter(g => grupoPorId(g)), limite: limite || null, destacar: false, enResumen: !!enResumen });
    guardar();
    try { localStorage.removeItem('avisosGrupos'); } catch (error) { /* sin acceso */ }
    return c;
}

// Elimina una combinada. Devuelve cómo deshacerlo.
export function eliminarCombinada(id) {
    const antes = JSON.parse(JSON.stringify({ combinadas: datos.combinadas, orden: datos.orden, anchas: datos.anchas }));
    datos.combinadas = datos.combinadas.filter(c => c.id !== id);
    datos.orden = datos.orden.filter(x => x !== id);
    datos.anchas = datos.anchas.filter(x => x !== id);
    guardar();
    return () => { datos.combinadas = antes.combinadas; datos.orden = antes.orden; datos.anchas = antes.anchas; guardar(); };
}

const grupoPorDefecto = () => (grupoPorId(ID_DIA) || obtenerGrupos().find(g => g.id !== ID_INVERSION) || obtenerGrupos()[0] || datos.lista[0]).id;

export function grupoDeCategoria(categoria) {
    const id = datos.categorias[categoria];
    return id && grupoPorId(id) && !esGrupoDeCuenta(id) ? id : grupoPorDefecto();
}

export function asignarGrupo(categoria, id) {
    if (!categoria || !grupoPorId(id) || esGrupoDeCuenta(id)) return;
    datos.categorias[categoria] = id;
    guardar();
}

export function renombrarCategoriaEnGrupos(anterior, nueva) {
    if (anterior === nueva) return;
    if (datos.categorias[anterior] !== undefined) {
        if (datos.categorias[nueva] === undefined) datos.categorias[nueva] = datos.categorias[anterior];
        delete datos.categorias[anterior];
        guardar();
    }
}

export function quitarCategoriaDeGrupos(categoria) {
    if (datos.categorias[categoria] === undefined) return;
    delete datos.categorias[categoria];
    guardar();
}

// Gasto personal general: sin apartado, que no sea de una cuenta independiente y que no sea ingreso
export const esSalidaPersonal = m => esPersonal(m) && m.tipo !== 'ingreso';

// El grupo de un movimiento: el de su cuenta independiente (lo decide la cuenta) o el de su categoría
export function grupoDeMovimiento(m) {
    const cuenta = cuentaIndependienteDe(m);
    const deCuenta = cuenta && grupoDeCuenta(cuenta.id);
    if (deCuenta) return deCuenta.id;
    if (m.tipo === 'inversion') return grupoPorId(ID_INVERSION) ? ID_INVERSION : grupoPorDefecto();
    return grupoDeCategoria(m.categoria || 'Otros');
}

// { idGrupo: total } de las salidas personales de los periodos dados (claves 'AAAA-MM' de periodos.js).
// Solo los grupos generales; conCuentas: también los de las cuentas independientes (lo que sale de ellas).
export function gastoPorGrupo(movimientos, meses, conCuentas = false) {
    const elegidos = new Set(meses);
    const totales = {};
    movimientos.forEach(m => {
        const vale = esSalidaPersonal(m) || (conCuentas && m.tipo !== 'ingreso' && !!cuentaIndependienteDe(m) && !!grupoDeCuenta(cuentaIndependienteDe(m).id));
        if (!vale || !elegidos.has(periodoDeFecha(m.fecha))) return;
        const id = grupoDeMovimiento(m);
        totales[id] = (totales[id] || 0) + (parseFloat(m.cantidad) || 0);
    });
    return totales;
}

// Lo mismo para varios periodos por separado, recorriendo los movimientos una sola vez: { periodo: { grupo: total } }
export function gastoPorGrupoDeCadaPeriodo(movimientos, meses, conCuentas = false) {
    const resultado = {};
    meses.forEach(mes => { resultado[mes] = {}; });
    movimientos.forEach(m => {
        const vale = esSalidaPersonal(m) || (conCuentas && m.tipo !== 'ingreso' && !!cuentaIndependienteDe(m) && !!grupoDeCuenta(cuentaIndependienteDe(m).id));
        if (!vale) return;
        const clave = periodoDeFecha(m.fecha);
        if (!Object.prototype.hasOwnProperty.call(resultado, clave)) return;
        const totales = resultado[clave];
        const id = grupoDeMovimiento(m);
        totales[id] = (totales[id] || 0) + (parseFloat(m.cantidad) || 0);
    });
    return resultado;
}

// Límite de un grupo o de una combinada en un periodo. Si lo que sobra pasa al siguiente, el límite de cada
// periodo es el límite más lo que sobró el anterior (desde el periodo en que se puso el límite), y nunca menos
// que el límite. Al cambiar entre mes natural y ciclos de nómina, lo sobrante empieza de cero en el periodo del cambio.
export function limiteDelMes(grupo, mes, movimientos) {
    if (!grupo || !(grupo.limite > 0)) return null;
    if (datos.sobrante !== 'acumula') return grupo.limite;
    let inicio = grupo.limiteDesde && grupo.limiteDesde <= mes ? grupo.limiteDesde : mes;
    const cambio = fechaCambioCiclo() ? periodoDeFecha(fechaCambioCiclo()) : '';
    if (cambio && cambio > inicio) inicio = cambio <= mes ? cambio : mes;
    const tope = periodoDesplazado(mes, -36); // hasta 3 años atrás
    if (inicio < tope) inicio = tope;
    let limite = grupo.limite;
    for (let m = inicio; m < mes; m = periodoDesplazado(m, 1)) {
        const gastado = gastoDeTarjeta(grupo, movimientos, [m]);
        limite = grupo.limite + Math.max(0, limite - gastado);
    }
    return limite;
}

// Varios periodos: el límite por el número de periodos
export function limiteDePeriodo(grupo, meses, movimientos) {
    if (!grupo || !(grupo.limite > 0)) return null;
    if (meses.length === 1) return limiteDelMes(grupo, meses[0], movimientos);
    return grupo.limite * meses.length;
}

// Importe corto: "100 €" o "12,50 €" (oculto en modo discreto)
export function eurosCortos(numero, visible = false) {
    if (!visible && modoDiscreto()) return `${IMPORTE_OCULTO} €`;
    const valor = Math.round((Number(numero) || 0) * 100) / 100;
    return `${formatoNumero(valor, Number.isInteger(valor) ? 0 : 2)} €`;
}

// --- TARJETAS DE GASTOS > GRUPOS: botón "⋯" y texto del límite (tarjetas-gastos.js abre el menú) ---

const ICONO_PUNTOS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

export function htmlBotonMenuTarjeta(id, nombre) {
    return `<button type="button" class="g-tarjeta-mas" data-menu-tarjeta="${escaparHTML(id)}" aria-label="${escaparHTML(`Opciones de ${nombre}`)}" title="Opciones">${ICONO_PUNTOS}</button>`;
}

// Texto del límite ("Te quedan 13 € de 100 €" o "Te has pasado 5 €"). Sin límite, nada: el límite se pone desde el menú.
export function htmlPieLimite(texto, clase = 'g-grupo-pie') {
    return texto ? `<span class="${clase}">${escaparHTML(texto)}</span>` : '';
}

// Cambia solo el límite de un grupo (también el de una cuenta independiente); null lo quita
export function fijarLimiteGrupo(id, limite) {
    const g = grupoPorId(id);
    if (!g) return;
    if ((limite || null) !== (g.limite || null)) g.limiteDesde = limite ? periodoActual() : '';
    g.limite = limite || null;
    guardar();
    try { localStorage.removeItem('avisosGrupos'); } catch (error) { /* sin acceso */ }
    renderizarPantallaGrupos();
}

export const puedeEliminarGrupo = id => { const g = grupoPorId(id); return !!g && !g.cuenta && g.id !== ID_INVERSION && obtenerGrupos().length > 1; };

// --- AVISOS DEL 80 % ---
// Una vez por grupo y periodo (mes o ciclo) al llegar al 80 % y otra si se pasa. Se comprueba al abrir la app y al guardar un gasto.

function leerAvisos(mes) {
    try {
        const guardado = JSON.parse(localStorage.getItem('avisosGrupos') || '{}');
        return guardado && guardado.mes === mes && guardado.avisados && typeof guardado.avisados === 'object' ? guardado.avisados : {};
    } catch (error) {
        return {};
    }
}

export function comprobarAvisosGrupos() {
    if (!datos.aviso80 || !ayudas.obtenerMovimientos) return;
    const mes = periodoActual();
    const movimientos = ayudas.obtenerMovimientos();
    const avisados = leerAvisos(mes);
    const gastado = gastoPorGrupo(movimientos, [mes], true); // también los grupos de cuentas independientes
    const mensajes = [];
    [...datos.lista, ...datos.combinadas].forEach(g => {
        const limite = limiteDelMes(g, mes, movimientos);
        if (!limite) return;
        const total = gastoDeTarjeta(g, movimientos, [mes], gastado);
        const nivel = total > limite + 0.005 ? 2 : total >= limite * 0.8 ? 1 : 0;
        if (nivel <= (avisados[g.id] || 0)) return;
        avisados[g.id] = nivel;
        mensajes.push(nivel === 2
            ? `Te has pasado ${eurosCortos(total - limite)} en ${g.nombre}`
            : `Llevas ${eurosCortos(total)} de ${eurosCortos(limite)} en ${g.nombre}`);
    });
    if (!mensajes.length) return;
    guardarTexto('avisosGrupos', JSON.stringify({ mes, avisados }));
    mensajes.forEach(texto => ayudas.mostrarToast(texto, { arriba: true, cola: true, duracion: 4000 }));
}

// --- PANTALLA DE AJUSTES > GRUPOS DE GASTO ---

const $ = id => document.getElementById(id);
const pantalla = document.querySelector('.ajustes-apartado[data-apartado="grupos"]');
const listaPantalla = $('lista-grupos');
const modalGrupo = $('modal-grupo');
const ICONO_ASA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>';
const ICONO_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

// Categorías de gasto de un grupo (también para la configuración inicial)
export function categoriasDeGrupo(id) {
    return ayudas.obtenerCategorias('gasto').filter(c => grupoDeCategoria(c) === id);
}

function textoLimite(g) {
    return g.limite > 0 ? `${eurosCortos(g.limite)}/${palabraPeriodo()}` : 'Sin límite';
}

// Los textos de la pantalla dicen "mes" o "ciclo" según Ajustes > Periodo
function pintarTextosPeriodo() {
    const ciclo = esModoNomina();
    $('grupos-ayuda').textContent = `Cada categoría pertenece a un grupo. Ponle un límite ${ciclo ? 'por ciclo' : 'al mes'} a los grupos que quieras vigilar. Arrastra para cambiar el orden.`;
    $('grupos-aviso-texto').textContent = `Un aviso al llegar al 80 % y otro si te pasas, una vez ${ciclo ? 'por ciclo' : 'al mes'} por grupo`;
    $('grupos-sobrante-texto').textContent = `Si pasa al ${ciclo ? 'ciclo' : 'mes'} siguiente, el límite de ese ${ciclo ? 'ciclo' : 'mes'} será el límite más lo que sobró`;
    $('grupos-sobrante-acumula').textContent = `Pasa al ${ciclo ? 'ciclo' : 'mes'} siguiente`;
    $('grupo-limite-etiqueta').textContent = `Límite ${ciclo ? 'por ciclo' : 'al mes'}`;
    $('grupo-con-limite').setAttribute('aria-label', `Límite ${ciclo ? 'por ciclo' : 'al mes'}`);
    $('grupo-limite-otro').placeholder = `Importe ${ciclo ? 'por ciclo' : 'al mes'}`;
    $('grupo-limite-otro').setAttribute('aria-label', `Límite ${ciclo ? 'por ciclo' : 'al mes'} en euros`);
}

// La sección "Tarjetas combinadas" (combinadas.js) se pinta a la vez que la pantalla
let pintarExtra = null;
export function alPintarPantallaGrupos(funcion) { pintarExtra = funcion; }

export function renderizarPantallaGrupos() {
    if (!listaPantalla) return;
    if (pintarExtra) pintarExtra();
    pintarTextosPeriodo();
    listaPantalla.innerHTML = obtenerGrupos().map((g, i) => {
        const categorias = g.id === ID_INVERSION && !categoriasDeGrupo(g.id).length ? ['Movimientos de inversión'] : categoriasDeGrupo(g.id);
        return `<div class="grupo-fila" data-grupo="${escaparHTML(g.id)}" data-indice="${i}">
            <button type="button" class="grupo-asa" aria-label="Mover ${escaparHTML(g.nombre)} (usa las flechas arriba y abajo)" title="Arrastra para cambiar el orden">${ICONO_ASA}</button>
            <button type="button" class="grupo-abrir" data-editar-grupo="${escaparHTML(g.id)}">
                <span class="grupo-color" style="background:${g.color}" aria-hidden="true"></span>
                <span class="grupo-texto"><b>${escaparHTML(g.nombre)}</b><small>${escaparHTML(categorias.join(', ') || 'Sin categorías')}</small></span>
                <span class="grupo-limite${g.limite > 0 ? '' : ' sin-limite'}">${textoLimite(g)}</span>
            </button>
        </div>`;
    }).join('');
    // Grupos de cuentas independientes: se gestionan desde la cuenta (aquí, color y límite)
    const deCuentas = gruposDeCuentas();
    $('grupos-cuentas-bloque').classList.toggle('oculto', !deCuentas.length);
    $('lista-grupos-cuentas').innerHTML = deCuentas.map(g => `<div class="grupo-fila grupo-fila-cuenta">
            <button type="button" class="grupo-abrir" data-editar-grupo="${escaparHTML(g.id)}">
                <span class="grupo-color grupo-color-cuenta" style="--color-grupo:${g.color}" aria-hidden="true">${ICONO_CARTERA}</span>
                <span class="grupo-texto"><b>${escaparHTML(g.nombre)}</b><small>Todos los movimientos de la cuenta</small></span>
                <span class="grupo-limite${g.limite > 0 ? '' : ' sin-limite'}">${textoLimite(g)}</span>
            </button>
        </div>`).join('');
    $('check-aviso-grupos').checked = datos.aviso80;
    pantalla.querySelectorAll('[data-grupo-sobrante] button').forEach(b => {
        const activo = b.getAttribute('data-valor') === datos.sobrante;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
}

export function resumenGruposAjustes() {
    const conLimite = datos.lista.filter(g => g.limite > 0).length;
    return `${datos.lista.length} grupos${conLimite ? ` · ${conLimite} con límite` : ''}`;
}

// Ordena los grupos generales (los de cuentas se quedan en su sitio)
function cambiarOrden(desde, hasta) {
    const generales = obtenerGrupos();
    if (desde === hasta || hasta < 0 || hasta >= generales.length) return false;
    const [grupo] = generales.splice(desde, 1);
    generales.splice(hasta, 0, grupo);
    let k = 0;
    datos.lista = datos.lista.map(g => (g.cuenta ? g : generales[k++]));
    datos.lista.forEach((g, i) => { g.orden = i; });
    // En la vista Grupos de Gastos, los grupos ocupan los mismos huecos en su nuevo orden (las combinadas no se mueven)
    let n = 0;
    datos.orden = datos.orden.map(id => (grupoPorId(id) && !esGrupoDeCuenta(id) ? generales[n++].id : id));
    guardar();
    renderizarPantallaGrupos();
    ayudas.alCambiar();
    return true;
}

// Arrastrar por el asa (dedo o ratón) para cambiar el orden
function conectarArrastre() {
    let arrastre = null;
    listaPantalla.addEventListener('pointerdown', e => {
        const asa = e.target.closest('.grupo-asa');
        if (!asa) return;
        const fila = asa.closest('.grupo-fila');
        const filas = [...listaPantalla.querySelectorAll('.grupo-fila')];
        arrastre = { fila, filas, inicio: e.clientY, indice: filas.indexOf(fila), alto: fila.offsetHeight, destino: filas.indexOf(fila), id: e.pointerId };
        asa.setPointerCapture(e.pointerId);
        fila.classList.add('arrastrando');
        e.preventDefault();
    });
    listaPantalla.addEventListener('pointermove', e => {
        if (!arrastre || e.pointerId !== arrastre.id) return;
        const dy = e.clientY - arrastre.inicio;
        arrastre.fila.style.transform = `translateY(${dy}px)`;
        const destino = Math.max(0, Math.min(arrastre.filas.length - 1, arrastre.indice + Math.round(dy / arrastre.alto)));
        arrastre.destino = destino;
        arrastre.filas.forEach((f, i) => {
            if (f === arrastre.fila) return;
            let mover = 0;
            if (destino > arrastre.indice && i > arrastre.indice && i <= destino) mover = -arrastre.alto;
            if (destino < arrastre.indice && i < arrastre.indice && i >= destino) mover = arrastre.alto;
            f.style.transform = mover ? `translateY(${mover}px)` : '';
        });
    });
    const soltar = e => {
        if (!arrastre || e.pointerId !== arrastre.id) return;
        const { indice, destino, filas } = arrastre;
        arrastre = null;
        filas.forEach(f => { f.style.transform = ''; f.classList.remove('arrastrando'); });
        cambiarOrden(indice, destino);
    };
    listaPantalla.addEventListener('pointerup', soltar);
    listaPantalla.addEventListener('pointercancel', soltar);
    listaPantalla.addEventListener('keydown', e => {
        const asa = e.target.closest('.grupo-asa');
        if (!asa || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        const indice = Number(asa.closest('.grupo-fila').getAttribute('data-indice'));
        const hasta = indice + (e.key === 'ArrowUp' ? -1 : 1);
        if (cambiarOrden(indice, hasta)) listaPantalla.querySelectorAll('.grupo-asa')[hasta].focus();
    });
}

// --- PANEL DE EDITAR / CREAR GRUPO ---

let edicion = null; // { id (o null si es nuevo), nombre, color, conLimite, limite, otro, categorias: Set, origen: { categoría: grupo } }

// borrar: abre directamente la pregunta de a qué grupo pasan sus categorías (Eliminar desde Gastos)
export function abrirGrupo(id = null, { borrar = false } = {}) {
    const apartado = id ? tarjetaApartado(id) : null;
    const g = apartado || (id ? grupoPorId(id) : null);
    const usados = new Set(datos.lista.map(x => x.color));
    edicion = {
        id: g ? g.id : null,
        nombre: g ? g.nombre : '',
        color: g ? g.color : (COLORES_GRUPO.find(c => !usados.has(c)) || COLORES_GRUPO[0]),
        icono: g ? (g.icono || iconoPorDefecto(g)) : 'otros', // los nuevos empiezan con "otros"
        conLimite: !!(g && g.limite > 0),
        limite: g && g.limite > 0 ? g.limite : 100,
        otro: !!(g && g.limite > 0 && ![50, 100, 150].includes(g.limite)),
        categorias: new Set(g ? categoriasDeGrupo(g.id) : []),
        propias: new Set(g ? categoriasDeGrupo(g.id) : []),
        borrando: borrar && !!g && puedeEliminarGrupo(g.id)
    };
    edicion.cuenta = !!(g && g.cuenta);
    // Un apartado (Hogar): nombre, icono y límite; sin color (el suyo), categorías ni eliminar
    edicion.apartado = apartado ? apartado.apartado : null;
    if (apartado) Object.assign(edicion, { categorias: new Set(), propias: new Set(), borrando: false });
    $('titulo-modal-grupo').textContent = apartado ? 'Editar apartado' : g ? 'Editar grupo' : 'Nuevo grupo';
    $('etiqueta-grupo-colores').classList.toggle('oculto', !!apartado);
    $('grupo-colores').classList.toggle('oculto', !!apartado);
    $('grupo-nombre').value = edicion.nombre;
    // El de una cuenta independiente lleva el nombre de la cuenta y todos sus movimientos: sin categorías ni eliminar
    $('grupo-nombre').readOnly = edicion.cuenta;
    $('grupo-bloque-categorias').classList.toggle('oculto', edicion.cuenta || !!apartado);
    $('grupo-nota-cuenta').classList.toggle('oculto', !edicion.cuenta);
    $('grupo-limite-otro').value = edicion.otro ? String(edicion.limite).replace('.', ',') : '';
    pintarPanel();
    ayudas.abrirModal(modalGrupo);
    // Eliminar desde Gastos: a la vista la pregunta de a qué grupo pasan sus categorías
    if (edicion.borrando) setTimeout(() => { const caja = $('grupo-borrar'); if (caja.scrollIntoView) caja.scrollIntoView({ block: 'center' }); }, 60);
}

function pintarPanel() {
    $('grupo-colores').innerHTML = COLORES_GRUPO.map((c, i) => {
        const activo = c === edicion.color;
        return `<button type="button" class="grupo-color-opcion${activo ? ' activo' : ''}" data-color="${c}" style="--color:${c}" role="radio" aria-checked="${activo}" aria-label="Color ${i + 1}"></button>`;
    }).join('');
    $('grupo-iconos').innerHTML = Object.entries(ICONOS_GRUPO).map(([clave, { nombre }]) => {
        const activo = clave === edicion.icono;
        return `<button type="button" class="grupo-icono-opcion${activo ? ' activo' : ''}" data-icono="${clave}" role="radio" aria-checked="${activo}" aria-label="${nombre}">${htmlIcono(clave)}</button>`;
    }).join('');

    $('grupo-con-limite').checked = edicion.conLimite;
    $('grupo-limite-opciones').classList.toggle('oculto', !edicion.conLimite);
    $('grupo-limite-atajos').innerHTML = [50, 100, 150].map(v => {
        const activo = !edicion.otro && edicion.limite === v;
        return `<button type="button" class="grupo-atajo${activo ? ' activo' : ''}" data-limite="${v}" aria-pressed="${activo}">${v} €</button>`;
    }).join('') + `<button type="button" class="grupo-atajo${edicion.otro ? ' activo' : ''}" data-limite="otro" aria-pressed="${edicion.otro}">Otro</button>`;
    $('grupo-limite-otro-campo').classList.toggle('oculto', !edicion.otro);

    const nombreGrupo = id => (grupoPorId(id) || {}).nombre || '';
    $('grupo-categorias').innerHTML = ayudas.obtenerCategorias('gasto').map(c => {
        const marcada = edicion.categorias.has(c);
        const actual = grupoDeCategoria(c);
        const enOtro = !marcada && actual !== edicion.id;
        return `<button type="button" class="grupo-pildora${marcada ? ' activo' : ''}" data-categoria="${escaparHTML(c)}" aria-pressed="${marcada}">
            ${marcada ? `<span class="grupo-pildora-check">${ICONO_CHECK}</span>` : ''}<span>${escaparHTML(c)}</span>${enOtro ? ` <small>· ${escaparHTML(nombreGrupo(actual))}</small>` : ''}
        </button>`;
    }).join('') || '<p class="texto-ayuda">Aún no tienes categorías de gasto.</p>';

    const puedeBorrar = edicion.id && !edicion.cuenta && !edicion.apartado && obtenerGrupos().length > 1 && edicion.id !== ID_INVERSION;
    $('btn-eliminar-grupo').classList.toggle('oculto', !puedeBorrar || edicion.borrando);
    $('grupo-borrar').classList.toggle('oculto', !edicion.borrando);
    if (edicion.borrando) {
        const otros = obtenerGrupos().filter(g => g.id !== edicion.id && g.id !== ID_INVERSION);
        const destinos = otros.length ? otros : obtenerGrupos().filter(g => g.id !== edicion.id);
        $('grupo-borrar-destinos').innerHTML = destinos.map(g =>
            `<button type="button" class="grupo-pildora" data-destino="${escaparHTML(g.id)}"><span class="chip-punto" style="background:${g.color}"></span><span>${escaparHTML(g.nombre)}</span></button>`).join('');
    }
    pintarBotonGuardar();
}

function leerLimite() {
    if (!edicion.conLimite) return null;
    if (edicion.otro) {
        const valor = leerImporte($('grupo-limite-otro').value);
        return valor > 0 ? Math.round(valor * 100) / 100 : NaN;
    }
    return edicion.limite;
}

function pintarBotonGuardar() {
    const nombre = $('grupo-nombre').value.trim();
    const limite = leerLimite();
    $('btn-guardar-grupo').disabled = !nombre || Number.isNaN(limite);
}

function guardarGrupo() {
    const nombre = $('grupo-nombre').value.trim();
    const limite = leerLimite();
    if (!nombre) return $('grupo-nombre').focus();
    if (Number.isNaN(limite)) return $('grupo-limite-otro').focus();
    if (edicion.apartado) {
        const antes = tarjetaApartado(edicion.id);
        const cambioLimite = (limite || null) !== (antes.limite || null);
        actualizarApartado(edicion.apartado, { nombre, icono: edicion.icono, limite: limite || null,
            limiteDesde: cambioLimite ? (limite ? periodoActual() : '') : antes.limiteDesde });
        ayudas.cerrarModal(modalGrupo);
        ayudas.alCambiar();
        return ayudas.mostrarToast('Apartado guardado');
    }
    let grupo = edicion.id ? grupoPorId(edicion.id) : null;
    const mes = periodoActual();
    if (!grupo) {
        grupo = { id: nuevoId(), nombre, color: edicion.color, icono: edicion.icono, limite: null, limiteDesde: '', orden: datos.lista.length };
        datos.lista.push(grupo);
        datos.orden.push(grupo.id);
    }
    if ((limite || null) !== (grupo.limite || null)) grupo.limiteDesde = limite ? mes : '';
    Object.assign(grupo, { nombre: grupo.cuenta ? grupo.nombre : nombre, color: edicion.color, icono: edicion.icono, limite: limite || null });
    if (!grupo.cuenta) edicion.categorias.forEach(c => { datos.categorias[c] = grupo.id; });
    guardar();
    try { localStorage.removeItem('avisosGrupos'); } catch (error) { /* sin acceso */ }
    ayudas.cerrarModal(modalGrupo);
    renderizarPantallaGrupos();
    ayudas.alCambiar();
    ayudas.mostrarToast(edicion.id ? 'Grupo guardado' : 'Grupo creado');
}

function eliminarGrupo(destino) {
    const id = edicion.id;
    const indice = datos.lista.findIndex(g => g.id === id);
    if (indice < 0 || datos.lista[indice].cuenta || obtenerGrupos().length <= 1) return;
    const nombre = datos.lista[indice].nombre;
    const antes = JSON.parse(JSON.stringify(datos));
    Object.keys(datos.categorias).forEach(c => { if (datos.categorias[c] === id) datos.categorias[c] = destino; });
    ayudas.obtenerCategorias('gasto').forEach(c => { if (datos.categorias[c] === undefined && grupoDeCategoria(c) === id) datos.categorias[c] = destino; });
    datos.lista.splice(indice, 1);
    datos.lista.forEach((g, i) => { g.orden = i; });
    datos.orden = datos.orden.filter(x => x !== id);
    // Se quita de las combinadas; si alguna se queda con un solo grupo, se pregunta si eliminarla
    const afectadas = datos.combinadas.filter(c => c.grupos.includes(id));
    afectadas.forEach(c => { c.grupos = c.grupos.filter(g => g !== id); });
    afectadas.filter(c => c.grupos.length < 2).forEach(c => {
        const queda = gruposDeCombinada(c).map(g => g.nombre)[0];
        const borrar = !c.grupos.length || confirm(`La tarjeta combinada "${c.nombre}" se queda solo con ${queda}.\n\n¿Quieres eliminarla?`);
        if (borrar) { datos.combinadas = datos.combinadas.filter(x => x !== c); datos.orden = datos.orden.filter(x => x !== c.id); }
    });
    guardar();
    ayudas.cerrarModal(modalGrupo);
    renderizarPantallaGrupos();
    ayudas.alCambiar();
    ayudas.mostrarToast(`Grupo "${nombre}" eliminado`, {
        deshacer: () => { datos = antes; guardar(); renderizarPantallaGrupos(); ayudas.alCambiar(); }
    });
}

// --- NUEVA CATEGORÍA (con su grupo) ---
// Lo usan la ventana de categorías y el formulario de movimiento. Devuelve el nombre o null.

let resolverCategoria = null;
let grupoNuevaCategoria = ID_DIA;

export function pedirCategoriaNueva(tipo) {
    const modal = $('modal-nueva-categoria');
    modal.setAttribute('data-tipo', tipo);
    $('titulo-nueva-categoria').textContent = tipo === 'gasto' ? 'Nueva categoría de gasto' : 'Nueva categoría de ingreso';
    $('nueva-categoria-nombre').value = '';
    grupoNuevaCategoria = grupoPorDefecto();
    $('nueva-categoria-grupo').classList.toggle('oculto', tipo !== 'gasto');
    pintarGruposNuevaCategoria();
    $('btn-guardar-nueva-categoria').disabled = true;
    ayudas.abrirModal(modal);
    return new Promise(resolver => { resolverCategoria = resolver; });
}

function pintarGruposNuevaCategoria() {
    $('nueva-categoria-grupos').innerHTML = obtenerGrupos().map(g => {
        const activo = g.id === grupoNuevaCategoria;
        return `<button type="button" class="grupo-pildora${activo ? ' activo' : ''}" data-grupo-nueva="${escaparHTML(g.id)}" aria-pressed="${activo}"><span class="chip-punto" style="background:${g.color}"></span><span>${escaparHTML(g.nombre)}</span></button>`;
    }).join('');
}

function guardarCategoriaNueva() {
    const modal = $('modal-nueva-categoria');
    const nombre = $('nueva-categoria-nombre').value.trim();
    if (!nombre) return $('nueva-categoria-nombre').focus();
    const tipo = modal.getAttribute('data-tipo');
    const existente = ayudas.obtenerCategorias(tipo).find(c => c.toLowerCase() === nombre.toLowerCase());
    const final = existente || nombre;
    if (tipo === 'gasto' && !existente) asignarGrupo(final, grupoNuevaCategoria);
    ayudas.cerrarModal(modal);
    const resolver = resolverCategoria;
    resolverCategoria = null;
    if (resolver) resolver({ nombre: final, existente: !!existente });
}

// --- ARRANQUE ---

export function iniciarGrupos(funcionesAyuda) {
    ayudas = funcionesAyuda;
    sincronizarGruposDeCuentas(); // por si las cuentas cambiaron fuera (p. ej. al restaurar una copia)
    // Al cambiar de periodo (mes natural o nómina), los avisos del 80 % empiezan de nuevo y los textos cambian
    alCambiarPeriodos(antes => {
        if (antes && antes.modo) { try { localStorage.removeItem('avisosGrupos'); } catch (error) { /* sin acceso */ } }
        renderizarPantallaGrupos();
    });
    // Categorías de gasto que aún no tienen grupo (p. ej. creadas al importar): van a Día a día
    renderizarPantallaGrupos();
    conectarArrastre();

    [listaPantalla, $('lista-grupos-cuentas')].forEach(lista => lista.addEventListener('click', e => {
        const boton = e.target.closest('[data-editar-grupo]');
        if (boton) abrirGrupo(boton.getAttribute('data-editar-grupo'));
    }));
    $('btn-nuevo-grupo').addEventListener('click', () => abrirGrupo(null));
    $('check-aviso-grupos').addEventListener('change', e => {
        datos.aviso80 = e.target.checked;
        guardar();
    });
    pantalla.querySelectorAll('[data-grupo-sobrante] button').forEach(b => b.addEventListener('click', () => {
        datos.sobrante = b.getAttribute('data-valor') === 'acumula' ? 'acumula' : 'pierde';
        guardar();
        renderizarPantallaGrupos();
        ayudas.alCambiar();
    }));

    // Panel del grupo
    $('grupo-nombre').addEventListener('input', pintarBotonGuardar);
    $('grupo-colores').addEventListener('click', e => {
        const b = e.target.closest('[data-color]');
        if (!b) return;
        edicion.color = b.getAttribute('data-color');
        pintarPanel();
    });
    $('grupo-iconos').addEventListener('click', e => {
        const b = e.target.closest('[data-icono]');
        if (!b) return;
        edicion.icono = b.getAttribute('data-icono');
        pintarPanel();
    });
    $('grupo-con-limite').addEventListener('change', e => {
        edicion.conLimite = e.target.checked;
        pintarPanel();
    });
    $('grupo-limite-atajos').addEventListener('click', e => {
        const b = e.target.closest('[data-limite]');
        if (!b) return;
        const valor = b.getAttribute('data-limite');
        edicion.otro = valor === 'otro';
        if (!edicion.otro) edicion.limite = Number(valor);
        pintarPanel();
        if (edicion.otro) $('grupo-limite-otro').focus();
    });
    $('grupo-limite-otro').addEventListener('input', pintarBotonGuardar);
    $('grupo-categorias').addEventListener('click', e => {
        const b = e.target.closest('[data-categoria]');
        if (!b) return;
        const c = b.getAttribute('data-categoria');
        if (edicion.categorias.has(c)) {
            // Una categoría que ya era de este grupo solo sale eligiéndola desde otro grupo
            if (edicion.propias.has(c)) return ayudas.mostrarToast('Para sacarla de aquí, elígela desde otro grupo', { arriba: true });
            edicion.categorias.delete(c);
        } else {
            edicion.categorias.add(c);
        }
        pintarPanel();
    });
    $('btn-eliminar-grupo').addEventListener('click', () => { edicion.borrando = true; pintarPanel(); });
    $('btn-cancelar-borrar-grupo').addEventListener('click', () => { edicion.borrando = false; pintarPanel(); });
    $('grupo-borrar-destinos').addEventListener('click', e => {
        const b = e.target.closest('[data-destino]');
        if (b) eliminarGrupo(b.getAttribute('data-destino'));
    });
    $('formulario-grupo').addEventListener('submit', e => { e.preventDefault(); guardarGrupo(); });
    modalGrupo.querySelector('.btn-cerrar').addEventListener('click', () => ayudas.cerrarModal(modalGrupo));
    modalGrupo.addEventListener('click', e => { if (e.target === modalGrupo) ayudas.cerrarModal(modalGrupo); });

    // Nueva categoría
    const modalCategoria = $('modal-nueva-categoria');
    $('nueva-categoria-nombre').addEventListener('input', () => { $('btn-guardar-nueva-categoria').disabled = !$('nueva-categoria-nombre').value.trim(); });
    $('nueva-categoria-grupos').addEventListener('click', e => {
        const b = e.target.closest('[data-grupo-nueva]');
        if (!b) return;
        grupoNuevaCategoria = b.getAttribute('data-grupo-nueva');
        pintarGruposNuevaCategoria();
    });
    $('formulario-nueva-categoria').addEventListener('submit', e => { e.preventDefault(); guardarCategoriaNueva(); });
    modalCategoria.querySelector('.btn-cerrar').addEventListener('click', () => ayudas.cerrarModal(modalCategoria));
    modalCategoria.addEventListener('click', e => { if (e.target === modalCategoria) ayudas.cerrarModal(modalCategoria); });
}
