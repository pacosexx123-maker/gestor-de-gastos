// Gastos divididos: pagas tú todo y los demás te deben su parte.
//
// El gasto se guarda en Gastos como siempre, pero solo con TU parte (es lo que cuenta en los totales y los límites).
// El reparto va en un registro aparte, enlazado con el movimiento (movimiento.divididoId = registro.id):
//   { id, movimientoId, fecha, concepto, categoria, cuentaId, total, personas, porPersona, tuParte,
//     nombres: ['Ana', '', …]            una por cada persona que no eres tú (personas − 1), '' si no tiene nombre
//     pagos:   [{ fecha, importe, cuentaId } | null, …]   lo mismo: null = aún no te ha pagado }
// Datos (localStorage "divididos"): { opcion: 'Dividir', cuentaCobro: '' (= la del gasto), lista: [registros] }
//
// Saldo de las cuentas (resumen.js): la cuenta del gasto baja el TOTAL pagado (el movimiento resta tu parte y aquí se
// resta el resto) y cada pago marcado la sube con lo pagado, en la cuenta donde llegó. No son ingresos del periodo.

import { leerDato, guardarDato, nuevoId } from './datos.js?v=85';
import { escaparHTML, obtenerFechaHoy, etiquetaDia, formatoNumero } from './utils.js?v=85';
import { eurosCortos } from './grupos.js?v=85';
import { capturarCifras, animarCifras } from './animar-cifras.js?v=85';

export const ICONO_PERSONAS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
const ICONO_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const ICONO_COMPARTIR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/><line x1="15.4" y1="6.5" x2="8.6" y2="10.5"/></svg>';
export const MIN_PERSONAS = 2;
export const MAX_PERSONAS = 20;
const DIAS_AVISO = 14;
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const $ = id => document.getElementById(id);
const redondear = v => Math.round((Number(v) || 0) * 100) / 100;
const esFecha = f => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f);
const limitar = n => Math.min(MAX_PERSONAS, Math.max(MIN_PERSONAS, Math.round(Number(n)) || MIN_PERSONAS));

let ayudas = {}; // obtenerMovimientos, abrirFormularioGasto, alCambiar, abrirModal, cerrarModal, mostrarToast
let datos = limpiar(leerDato('divididos'));
// Tarjetas que se acaban de cobrar del todo: enseñan "¡Todos han pagado!" ~2 s y luego se desvanecen y se pliegan.
// id -> { fase: 'mensaje' | 'plegando', temporizadores: [] }
const completando = new Map();
const apareciendo = new Set(); // vueltas a mostrar con "Deshacer" después de desaparecer
const MENSAJE_MS = 2000;
const PLEGAR_MS = 400;
const sinMovimiento = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- REPARTO ---

// A partes iguales; los céntimos que sobran van a tu parte (10 € entre 3: tú 3,34 €, los demás 3,33 €)
export function repartir(total, personas) {
    const n = limitar(personas);
    const centimos = Math.max(0, Math.round((Number(total) || 0) * 100));
    const cada = Math.floor(centimos / n);
    return { porPersona: cada / 100, tuParte: (centimos - cada * (n - 1)) / 100, teDeben: cada * (n - 1) / 100 };
}

// --- DATOS ---

function limpiarPago(p, porPersona) {
    if (!p || typeof p !== 'object') return null;
    const importe = redondear(p.importe);
    return { fecha: esFecha(p.fecha) ? p.fecha : obtenerFechaHoy(), importe: importe > 0 ? importe : porPersona, cuentaId: typeof p.cuentaId === 'string' ? p.cuentaId : '' };
}

function limpiarRegistro(r) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || typeof r.movimientoId !== 'string') return null;
    const total = redondear(r.total);
    if (!(total > 0)) return null;
    const personas = limitar(r.personas);
    const { porPersona, tuParte } = repartir(total, personas);
    const otros = personas - 1;
    const nombres = Array.from({ length: otros }, (_, i) => (Array.isArray(r.nombres) && typeof r.nombres[i] === 'string' ? r.nombres[i].trim().slice(0, 30) : ''));
    const pagos = Array.from({ length: otros }, (_, i) => limpiarPago(Array.isArray(r.pagos) ? r.pagos[i] : null, porPersona));
    return {
        id: r.id, movimientoId: r.movimientoId, fecha: esFecha(r.fecha) ? r.fecha : obtenerFechaHoy(),
        concepto: typeof r.concepto === 'string' ? r.concepto : '', categoria: typeof r.categoria === 'string' ? r.categoria : '',
        cuentaId: typeof r.cuentaId === 'string' ? r.cuentaId : '', total, personas, porPersona, tuParte, nombres, pagos
    };
}

function limpiar(valor) {
    const v = valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : {};
    return {
        opcion: typeof v.opcion === 'string' && v.opcion.trim() ? v.opcion.trim().slice(0, 16) : 'Dividir',
        cuentaCobro: typeof v.cuentaCobro === 'string' ? v.cuentaCobro : '',
        lista: Array.isArray(v.lista) ? v.lista.map(limpiarRegistro).filter(Boolean) : []
    };
}

function guardar() {
    guardarDato('divididos', datos);
}

// Copias de seguridad: las anteriores a los gastos divididos no los traen y se restauran sin ninguno
export function obtenerDatosDivididos() {
    return datos;
}

export function reemplazarDivididos(valor) {
    datos = limpiar(valor);
    olvidarCobrados();
    guardar();
}

export const nombreOpcion = () => datos.opcion;
export const registroPorId = id => datos.lista.find(r => r.id === id) || null;
export const divisionDe = m => (m && m.divididoId ? registroPorId(m.divididoId) : null);
export const sinPagar = r => r.pagos.filter(p => !p).length;
export const pagados = r => r.pagos.filter(Boolean).length;
export const cobrado = r => redondear(r.pagos.reduce((s, p) => s + (p ? p.importe : 0), 0));
export const pendiente = r => redondear(sinPagar(r) * r.porPersona);
export const nombrePersona = (r, i) => r.nombres[i] || `Persona ${i + 2}`;

const cuentas = () => { const l = leerDato('cuentas'); return Array.isArray(l) ? l : []; };
const cuentaPorId = id => cuentas().find(c => c.id === id) || null;
const movimientos = () => (ayudas.obtenerMovimientos ? ayudas.obtenerMovimientos() : leerDato('movimientos'));
const movimientoDe = r => movimientos().find(m => m && m.divididoId === r.id) || null;

// Solo cuentan los registros cuyo movimiento sigue existiendo
function registrosVivos() {
    const vivos = new Set(movimientos().filter(m => m && m.divididoId).map(m => m.divididoId));
    return datos.lista.filter(r => vivos.has(r.id));
}

// Lo que mueven los gastos divididos en el saldo de una cuenta desde una fecha (resumen.js lo suma al saldo)
export function ajusteSaldoDivididos(cuentaId, desde, lista) {
    if (!cuentaId || !datos.lista.length) return 0;
    let total = 0;
    lista.forEach(m => {
        if (!m || !m.divididoId) return;
        const r = registroPorId(m.divididoId);
        if (!r) return;
        // Lo que pagaste por los demás (el movimiento ya resta tu parte)
        if (m.cuentaId === cuentaId && (m.fecha || '') >= desde) total -= redondear(r.total - (parseFloat(m.cantidad) || 0));
        r.pagos.forEach(p => { if (p && p.cuentaId === cuentaId && p.fecha >= desde) total += p.importe; });
    });
    return total;
}

// --- GUARDAR DESDE EL FORMULARIO ---
// division: { personas, nombres }. total: lo que pagaste. El movimiento lleva ya tu parte en cantidad.

function copiarDelMovimiento(r, movimiento) {
    r.movimientoId = movimiento.id;
    r.fecha = movimiento.fecha;
    r.concepto = movimiento.concepto || '';
    r.categoria = movimiento.categoria || '';
    r.cuentaId = movimiento.cuentaId || '';
}

export function crearDivision(movimiento, division, total) {
    if (!movimiento.id) movimiento.id = nuevoId();
    const r = limpiarRegistro({ id: nuevoId(), movimientoId: movimiento.id, total, personas: division.personas, nombres: division.nombres, pagos: [] });
    copiarDelMovimiento(r, movimiento);
    datos.lista.push(r);
    movimiento.divididoId = r.id;
    guardar();
    return r;
}

export function actualizarDivision(r, movimiento, division, total) {
    const nuevo = limpiarRegistro({ ...r, total, personas: division.personas, nombres: division.nombres, pagos: r.pagos });
    Object.assign(r, nuevo);
    copiarDelMovimiento(r, movimiento);
    movimiento.divididoId = r.id;
    guardar();
}

// Quita el registro y devuelve la función que lo vuelve a poner (para "Deshacer")
export function quitarDivision(id) {
    const indice = datos.lista.findIndex(r => r.id === id);
    if (indice < 0) return () => {};
    const [quitado] = datos.lista.splice(indice, 1);
    cancelarCompletado(id);
    guardar();
    return () => { if (!registroPorId(quitado.id)) { datos.lista.splice(Math.min(indice, datos.lista.length), 0, quitado); guardar(); } };
}

// Al cambiar el importe o las personas con pagos ya marcados, se pregunta antes
export function confirmarCambioDivision(r, total, personas) {
    if (!r || !pagados(r) || (redondear(total) === r.total && limitar(personas) === r.personas)) return true;
    const n = pagados(r);
    return confirm(`Ya te ${n === 1 ? 'ha pagado 1 persona' : `han pagado ${n} personas`}.\n\nLo que ya te pagaron se queda como está y lo que falta se reparte con el importe nuevo. ¿Seguir?`);
}

export function confirmarQuitarDivision(r) {
    if (!r || !pagados(r)) return true;
    const n = pagados(r);
    return confirm(`Ya te ${n === 1 ? 'ha pagado 1 persona' : `han pagado ${n} personas`} (${eurosCortos(cobrado(r), true)}).\n\nSi dejas de dividir el gasto, esos pagos dejan de sumar al saldo de la cuenta. ¿Seguir?`);
}

// Texto para confirmar al eliminar un movimiento (Lista y formulario)
export function textoEliminarMovimiento(m) {
    const r = divisionDe(m);
    if (!r || !pagados(r)) return r ? '¿Eliminar este gasto? Se borra también su división.' : '¿Eliminar este movimiento?';
    const n = pagados(r);
    return `Ya te ${n === 1 ? 'ha pagado 1 persona' : `han pagado ${n} personas`} (${eurosCortos(cobrado(r), true)}) de este gasto dividido.\n\nSi lo eliminas, se borra también la división y esos pagos dejan de sumar al saldo. ¿Eliminar?`;
}

// --- MARCAR PAGOS ---

function cuentaDelPago(r) {
    if (datos.cuentaCobro && cuentaPorId(datos.cuentaCobro)) return datos.cuentaCobro;
    const m = movimientoDe(r);
    return (m && m.cuentaId) || r.cuentaId || '';
}

function vibrar(ms = 15) {
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (error) { /* sin vibración */ }
}

function cambiarPago(id, indice, pagar) {
    const r = registroPorId(id);
    if (!r || indice < 0 || indice >= r.pagos.length || !!r.pagos[indice] === pagar) return;
    const antes = capturarCifras();
    const previo = r.pagos[indice];
    const alturaAntes = alturaDe(tarjetaDe(id));
    r.pagos[indice] = pagar ? { fecha: obtenerFechaHoy(), importe: r.porPersona, cuentaId: cuentaDelPago(r) } : null;
    const completa = pagar && !sinPagar(r);
    if (completa) completando.set(id, { fase: 'mensaje', temporizadores: [] });
    guardar();
    vibrar();
    ayudas.alCambiar();
    animarCifras(antes);
    if (completa) {
        transicionAltura(tarjetaDe(id), alturaAntes);
        completando.get(id).temporizadores.push(setTimeout(() => plegar(id), MENSAJE_MS));
    }
    const nombre = nombrePersona(r, indice);
    const importe = pagar ? r.pagos[indice].importe : previo.importe;
    ayudas.mostrarToast(pagar ? `${nombre} te ha pagado ${eurosCortos(importe)}` : `Quitado el pago de ${nombre}`, {
        accion: 'Deshacer', duracion: 5000,
        deshacer: () => {
            const actual = registroPorId(id);
            if (!actual) return;
            const previoCifras = capturarCifras();
            // Durante el mensaje o mientras se pliega: se cancela y la tarjeta vuelve a su estado normal.
            // Si ya había desaparecido, vuelve a aparecer suavemente (y la sección, si se había ido con ella).
            const enCurso = completando.has(id);
            const desaparecida = completa && !enCurso;
            const seccion = $('r-te-deben');
            const seccionOculta = !seccion || seccion.classList.contains('oculto');
            const alturaPrevia = alturaDe(tarjetaDe(id));
            cancelarCompletado(id);
            actual.pagos[indice] = previo;
            guardar();
            if (desaparecida) apareciendo.add(id);
            ayudas.alCambiar();
            animarCifras(previoCifras);
            if (enCurso) transicionAltura(tarjetaDe(id), alturaPrevia);
            if (desaparecida) aparecer(seccionOculta ? seccion : tarjetaDe(id), id);
        }
    });
}

// --- COMPARTIR ---

function fechaCorta(fecha) {
    const [, mes, dia] = fecha.split('-').map(Number);
    return `${dia} ${MESES_CORTOS[mes - 1]}`;
}

export function textoRecordatorio(r, indice) {
    const nombre = indice >= 0 ? r.nombres[indice] : '';
    const que = r.concepto || r.categoria || 'gasto';
    const importe = `${formatoNumero(r.porPersona, Number.isInteger(r.porPersona) ? 0 : 2)} €`;
    return `¡Hola${nombre ? `, ${nombre}` : ''}! Me debes ${importe} del ${que} (${fechaCorta(r.fecha)}). Bizum a este número cuando puedas 🙂`;
}

async function compartir(id) {
    const r = registroPorId(id);
    if (!r) return;
    const texto = textoRecordatorio(r, r.pagos.findIndex(p => !p));
    if (navigator.share) {
        try { await navigator.share({ text: texto }); return; } catch (error) { if (error && error.name === 'AbortError') return; }
    }
    try {
        await navigator.clipboard.writeText(texto);
        ayudas.mostrarToast('Mensaje copiado: pégalo donde quieras');
    } catch (error) {
        // Sin portapapeles: un campo de texto con el mensaje seleccionado (en iPhone hace falta setSelectionRange
        // y que el campo se pueda editar; con 16px no se acerca la pantalla)
        const campo = document.createElement('textarea');
        campo.value = texto;
        campo.style.cssText = 'position:fixed;opacity:0;top:0;left:0;font-size:16px';
        document.body.appendChild(campo);
        campo.focus({ preventScroll: true });
        campo.select();
        try { campo.setSelectionRange(0, texto.length); } catch (e) { /* sin selección */ }
        let copiado = false;
        try { copiado = document.execCommand('copy'); } catch (e) { /* sin copiar */ }
        campo.remove();
        ayudas.mostrarToast(copiado ? 'Mensaje copiado: pégalo donde quieras' : texto, { duracion: 6000 });
    }
}

// --- RESUMEN: "TE DEBEN" ---

const diasDesde = fecha => {
    const [a, m, d] = fecha.split('-').map(Number);
    const hoy = new Date();
    return Math.floor((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - new Date(a, m - 1, d)) / 86400000);
};

function htmlTarjeta(r) {
    const faltan = sinPagar(r);
    const otros = r.pagos.length;
    const clave = `r:td:${r.id}`;
    const progreso = r.total - r.tuParte > 0 ? Math.min(100, cobrado(r) / (r.total - r.tuParte) * 100) : 100;
    const viejo = diasDesde(r.fecha) > DIAS_AVISO;
    const personas = r.pagos.map((p, i) => {
        const nombre = nombrePersona(r, i);
        const aviso = !p && viejo ? `<i class="td-aviso" title="Más de ${DIAS_AVISO} días sin pagar"></i>` : '';
        return `<button type="button" class="td-persona${p ? ' pagado' : ''}" data-td="${escaparHTML(r.id)}" data-persona="${i}" aria-pressed="${!!p}"
            aria-label="${escaparHTML(nombre)}: ${p ? 'pagado' : 'sin pagar'}${!p && viejo ? `, más de ${DIAS_AVISO} días` : ''}">${p ? ICONO_CHECK : ''}<span>${escaparHTML(nombre)}</span>${aviso}</button>`;
    }).join('');
    const pie = faltan
        ? `<div class="td-acciones">
            <button type="button" class="td-mas" data-td-mas="${escaparHTML(r.id)}">+1 pagado · ${eurosCortos(r.porPersona)}</button>
            <button type="button" class="td-compartir" data-td-compartir="${escaparHTML(r.id)}" aria-label="Compartir recordatorio" title="Compartir recordatorio">${ICONO_COMPARTIR}</button>
        </div>`
        : `<p class="td-cobrado"><span>Todo cobrado</span>${ICONO_CHECK}</p>`;
    if (completando.has(r.id)) return htmlMensaje(r);
    return `<article class="r-tarjeta td-tarjeta${faltan ? '' : ' completo'}" data-td-tarjeta="${escaparHTML(r.id)}">
        <div class="td-cabecera">
            <button type="button" class="td-nombre" data-td-abrir="${escaparHTML(r.id)}">${escaparHTML(r.concepto || r.categoria || 'Gasto dividido')}</button>
            <b class="td-importe" data-cifra="${clave}" data-valor="${pendiente(r)}">${eurosCortos(pendiente(r))}</b>
        </div>
        <div class="td-linea">
            <span>${etiquetaDia(r.fecha, true)} · pagaste ${eurosCortos(r.total)} entre ${r.personas}</span>
            <small>${faltan ? `${faltan} de ${otros} sin pagar` : `${otros} de ${otros} pagado`}</small>
        </div>
        <span class="td-pista" aria-hidden="true"><i data-barra="${clave}" style="width:${progreso}%"></i></span>
        <div class="td-personas" role="group" aria-label="Quién te ha pagado">${personas}</div>
        ${pie}
    </article>`;
}

export function pintarTeDeben() {
    const seccion = $('r-te-deben');
    if (!seccion) return;
    const lista = registrosVivos().filter(r => sinPagar(r) > 0 || completando.has(r.id))
        .sort((a, b) => b.fecha.localeCompare(a.fecha));
    seccion.classList.toggle('oculto', !lista.length);
    if (!lista.length) { $('r-te-deben-lista').innerHTML = ''; return; }
    const total = redondear(lista.reduce((s, r) => s + pendiente(r), 0));
    $('r-te-deben-total').innerHTML = `<b data-cifra="r:tedeben" data-valor="${total}">${eurosCortos(total)}</b>`;
    $('r-te-deben-lista').innerHTML = lista.map(htmlTarjeta).join('');
    // Dónde suman los pagos
    const destinos = [...new Set(lista.map(cuentaDelPago))];
    const nombres = destinos.map(id => (cuentaPorId(id) || {}).nombre).filter(Boolean);
    $('r-te-deben-nota').textContent = !nombres.length
        ? 'Cada pago que marques queda apuntado aquí. No cuenta como ingreso.'
        : `Cada pago que marques se suma al saldo de ${nombres.length === 1 ? nombres[0] : 'la cuenta del gasto'}. No cuenta como ingreso.`;
}

// --- TRANSICIÓN AL COBRARLO TODO ---

const PLEGADA = 'height:0;opacity:0;margin-bottom:0;padding-top:0;padding-bottom:0;overflow:hidden';

function htmlMensaje(r) {
    const plegando = completando.get(r.id).fase === 'plegando';
    return `<article class="r-tarjeta td-tarjeta td-hecho" data-td-tarjeta="${escaparHTML(r.id)}"${plegando ? ` style="${PLEGADA}"` : ''}>
        <div class="td-mensaje" role="status">
            <span class="td-mensaje-check">${ICONO_CHECK}</span>
            <b>¡Todos han pagado!</b>
            <small>${escaparHTML(r.concepto || r.categoria || 'Gasto dividido')} · ${eurosCortos(r.total)} cobrados</small>
        </div>
    </article>`;
}

const tarjetaDe = id => document.querySelector(`#r-te-deben-lista [data-td-tarjeta="${CSS.escape(id)}"]`);
const alturaDe = el => (el ? el.getBoundingClientRect().height : 0);

function limpiarEstilos(el) {
    if (!el) return;
    ['height', 'opacity', 'overflow', 'transition', 'marginTop', 'marginBottom', 'paddingTop', 'paddingBottom'].forEach(p => { el.style[p] = ''; });
}

// El contenido de la tarjeta cambia (normal <-> mensaje): su alto pasa del anterior al nuevo sin saltos
function transicionAltura(el, desde) {
    if (!el || !desde || sinMovimiento()) return;
    const hasta = el.getBoundingClientRect().height;
    if (Math.abs(hasta - desde) < 1) return;
    el.style.overflow = 'hidden';
    el.style.height = `${desde}px`;
    void el.offsetHeight;
    el.style.transition = 'height 0.3s ease';
    el.style.height = `${hasta}px`;
    setTimeout(() => { if (el.isConnected) limpiarEstilos(el); }, 320);
}

// ¿Es la última tarjeta que queda? Entonces se va la sección entera (título y total)
function esLaUltima(id) {
    if (registrosVivos().some(r => sinPagar(r) > 0)) return false;
    return [...completando.entries()].every(([otro, e]) => otro === id || e.fase === 'plegando');
}

function plegar(id) {
    const entrada = completando.get(id);
    if (!entrada) return;
    entrada.fase = 'plegando';
    const seccion = $('r-te-deben');
    const ultima = esLaUltima(id);
    const el = ultima ? seccion : tarjetaDe(id);
    if (!el || sinMovimiento()) return terminarCompletado(id);
    el.style.height = `${el.getBoundingClientRect().height}px`;
    el.style.overflow = 'hidden';
    void el.offsetHeight;
    el.style.transition = `height ${PLEGAR_MS}ms ease, opacity ${PLEGAR_MS}ms ease, margin ${PLEGAR_MS}ms ease, padding ${PLEGAR_MS}ms ease`;
    el.style.height = '0px';
    el.style.opacity = '0';
    if (ultima) el.style.marginTop = '0px';
    else { el.style.marginBottom = '0px'; el.style.paddingTop = '0px'; el.style.paddingBottom = '0px'; }
    entrada.temporizadores.push(setTimeout(() => terminarCompletado(id), PLEGAR_MS + 30));
}

function terminarCompletado(id) {
    const entrada = completando.get(id);
    if (entrada) entrada.temporizadores.forEach(clearTimeout);
    completando.delete(id);
    pintarTeDeben();
    // La sección ya está oculta (o sigue con otras tarjetas): se le quitan los estilos del plegado
    if (!completando.size) limpiarEstilos($('r-te-deben'));
}

function cancelarCompletado(id) {
    const entrada = completando.get(id);
    if (!entrada) return;
    entrada.temporizadores.forEach(clearTimeout);
    completando.delete(id);
    limpiarEstilos($('r-te-deben'));
}

// Vuelve a aparecer (tras "Deshacer"): de alto 0 y transparente a su tamaño
function aparecer(el, id) {
    apareciendo.delete(id);
    if (!el || sinMovimiento()) return;
    const alto = el.getBoundingClientRect().height;
    const esSeccion = el.id === 'r-te-deben';
    el.style.overflow = 'hidden';
    el.style.height = '0px';
    el.style.opacity = '0';
    if (esSeccion) el.style.marginTop = '0px'; else el.style.marginBottom = '0px';
    void el.offsetHeight;
    el.style.transition = `height ${PLEGAR_MS}ms ease, opacity ${PLEGAR_MS}ms ease, margin ${PLEGAR_MS}ms ease`;
    el.style.height = `${alto}px`;
    el.style.opacity = '1';
    el.style.marginTop = '';
    el.style.marginBottom = '';
    setTimeout(() => { if (el.isConnected) limpiarEstilos(el); }, PLEGAR_MS + 30);
}

// Al salir de Resumen, lo que se estaba cobrando termina sin animación
export function olvidarCobrados() {
    completando.forEach(e => e.temporizadores.forEach(clearTimeout));
    completando.clear();
    apareciendo.clear();
    limpiarEstilos($('r-te-deben'));
}

// --- LISTA DE GASTOS ---

export function etiquetaLista(m) {
    const r = divisionDe(m);
    if (!r) return '';
    const texto = sinPagar(r) ? `te deben ${eurosCortos(pendiente(r))}` : 'cobrado ✓';
    return `<span class="pildora pildora-dividido" title="Gasto dividido entre ${r.personas}">${ICONO_PERSONAS}<span>${texto}</span></span>`;
}

// --- PANEL "DIVIDIR EL GASTO" (desde el formulario de movimiento) ---

let panel = null; // { personas, nombres, minimo, total, categoria, existente, alHecho }

function nombresUsados() {
    const vistos = new Map();
    datos.lista.forEach(r => r.nombres.forEach(n => {
        const clave = n.toLowerCase();
        if (n && (!vistos.has(clave) || vistos.get(clave).fecha < r.fecha)) vistos.set(clave, { n, fecha: r.fecha });
    }));
    return [...vistos.values()].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(v => v.n);
}

function leerNombres() {
    $('dividir-nombres').querySelectorAll('input[data-persona]').forEach(campo => {
        panel.nombres[Number(campo.getAttribute('data-persona'))] = campo.value.trim();
    });
}

function pintarNombres() {
    const campos = Array.from({ length: panel.personas - 1 }, (_, i) =>
        `<input type="text" data-persona="${i}" value="${escaparHTML(panel.nombres[i] || '')}" placeholder="Persona ${i + 2}" maxlength="30" autocomplete="off" list="dividir-sugerencias" aria-label="Nombre de la persona ${i + 2} (opcional)" enterkeyhint="next">`);
    $('dividir-nombres').innerHTML = `<span class="dividir-tu">Tú</span>${campos.join('')}`;
}

function pintarCifras() {
    const { porPersona, tuParte, teDeben } = repartir(panel.total, panel.personas);
    const euros = v => `${formatoNumero(v, Number.isInteger(v) ? 0 : 2)} €`;
    const otros = panel.personas - 1;
    $('dividir-pagado').textContent = euros(panel.total);
    $('dividir-personas').textContent = `${panel.personas} personas`;
    $('dividir-menos').disabled = panel.personas <= panel.minimo;
    $('dividir-mas').disabled = panel.personas >= MAX_PERSONAS;
    $('dividir-tu-parte').textContent = euros(tuParte);
    $('dividir-va-a').textContent = panel.categoria ? `va a ${panel.categoria}` : 'es tu gasto';
    $('dividir-te-deben').textContent = euros(teDeben);
    $('dividir-cuantos').textContent = `${otros} ${otros === 1 ? 'persona' : 'personas'} · ${euros(porPersona)} cada una`;
    $('dividir-nota').textContent = panel.minimo > MIN_PERSONAS ? `Ya te han pagado: no puedes quitar a quien ya ha pagado (mínimo ${panel.minimo}).` : '';
    $('dividir-nota').classList.toggle('oculto', panel.minimo <= MIN_PERSONAS);
}

// opciones: { total, categoria, division: { personas, nombres } | null, pagos: [] (los ya marcados), alHecho(division | null) }
export function abrirPanelDividir({ total, categoria, division, pagos = [], alHecho }) {
    const ultimoPagado = pagos.reduce((u, p, i) => (p ? i : u), -1);
    panel = {
        personas: division ? limitar(division.personas) : 2,
        nombres: division ? [...division.nombres] : [],
        minimo: Math.max(MIN_PERSONAS, ultimoPagado + 2),
        total: redondear(total), categoria, existente: !!division, alHecho
    };
    panel.personas = Math.max(panel.personas, panel.minimo);
    $('dividir-sugerencias').innerHTML = nombresUsados().map(n => `<option value="${escaparHTML(n)}"></option>`).join('');
    $('btn-dividir-quitar').classList.toggle('oculto', !panel.existente);
    pintarNombres();
    pintarCifras();
    ayudas.abrirModal($('modal-dividir'));
}

function cambiarPersonas(delta) {
    leerNombres();
    const nuevas = Math.min(MAX_PERSONAS, Math.max(panel.minimo, panel.personas + delta));
    if (nuevas === panel.personas) return;
    panel.personas = nuevas;
    pintarNombres();
    pintarCifras();
    vibrar(8);
}

function terminarPanel(quitar) {
    if (!panel) return;
    leerNombres();
    const division = quitar ? null : { personas: panel.personas, nombres: panel.nombres.slice(0, panel.personas - 1).map(n => n || '') };
    const alHecho = panel.alHecho;
    ayudas.cerrarModal($('modal-dividir'));
    panel = null;
    alHecho(division);
}

// --- AJUSTES > GASTOS DIVIDIDOS ---

function estadoRegistro(r) {
    if (sinPagar(r)) return `Te deben ${eurosCortos(pendiente(r))} · ${sinPagar(r)} de ${r.pagos.length} sin pagar`;
    const ultimo = r.pagos.reduce((u, p) => (p && p.fecha > u ? p.fecha : u), '');
    return `Cobrado ✓${ultimo ? ` · ${fechaCorta(ultimo)}` : ''}`;
}

export function pintarAjustesDivididos() {
    const vivos = registrosVivos();
    const total = redondear(vivos.reduce((s, r) => s + pendiente(r), 0));
    const menu = $('menu-resumen-divididos');
    if (menu) menu.textContent = total > 0 ? `Te deben ${eurosCortos(total)}` : vivos.length ? 'Todo cobrado' : `Opción "${datos.opcion}" al apuntar un gasto`;
    const nombre = $('ajuste-divididos-nombre');
    if (!nombre) return;
    if (document.activeElement !== nombre) nombre.value = datos.opcion;
    const lista = cuentas();
    const select = $('ajuste-divididos-cuenta');
    select.innerHTML = '<option value="">La cuenta del gasto</option>' + lista.map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`).join('');
    select.value = lista.some(c => c.id === datos.cuentaCobro) ? datos.cuentaCobro : '';
    $('ajuste-divididos-cuenta-fila').classList.toggle('oculto', !lista.length);
    const historial = [...vivos].sort((a, b) => b.fecha.localeCompare(a.fecha));
    $('lista-divididos').innerHTML = historial.length ? historial.map(r => `
        <button type="button" class="dividido-fila${sinPagar(r) ? '' : ' cobrado'}" data-td-abrir="${escaparHTML(r.id)}">
            <span class="dividido-texto"><b>${escaparHTML(r.concepto || r.categoria || 'Gasto dividido')}</b>
                <small>${etiquetaDia(r.fecha, true)} · ${eurosCortos(r.total)} entre ${r.personas}</small></span>
            <span class="dividido-estado">${estadoRegistro(r)}</span>
        </button>`).join('')
        : '<p class="comb-vacio">Aún no has dividido ningún gasto. Al apuntar un gasto, toca la opción del mismo nombre en la fila "Para".</p>';
}

// Abre el gasto en el formulario (para cambiar el reparto o eliminarlo)
function abrirGasto(id) {
    const r = registroPorId(id);
    const lista = movimientos();
    const indice = r ? lista.findIndex(m => m && m.divididoId === r.id) : -1;
    if (indice >= 0) ayudas.abrirFormularioGasto({ indice });
}

// --- CONEXIONES ---

export function iniciarDivididos(funcionesAyuda) {
    ayudas = funcionesAyuda;
    const modal = $('modal-dividir');
    modal.querySelector('.btn-cerrar').addEventListener('click', () => { panel = null; ayudas.cerrarModal(modal); });
    modal.addEventListener('click', e => { if (e.target === modal) { panel = null; ayudas.cerrarModal(modal); } });
    $('dividir-menos').addEventListener('click', () => cambiarPersonas(-1));
    $('dividir-mas').addEventListener('click', () => cambiarPersonas(1));
    $('btn-dividir-hecho').addEventListener('click', () => terminarPanel(false));
    $('btn-dividir-quitar').addEventListener('click', () => terminarPanel(true));
    $('dividir-nombres').addEventListener('keydown', e => {
        if (e.key !== 'Enter' || !e.target.matches('input')) return;
        e.preventDefault();
        const siguiente = e.target.nextElementSibling;
        if (siguiente && siguiente.matches('input')) siguiente.focus(); else e.target.blur();
    });

    // Resumen: marcar pagos, "+1 pagado", compartir y abrir el gasto
    $('r-te-deben-lista').addEventListener('click', e => {
        const persona = e.target.closest('[data-persona][data-td]');
        if (persona) return cambiarPago(persona.getAttribute('data-td'), Number(persona.getAttribute('data-persona')), persona.getAttribute('aria-pressed') !== 'true');
        const mas = e.target.closest('[data-td-mas]');
        if (mas) {
            const r = registroPorId(mas.getAttribute('data-td-mas'));
            if (r) cambiarPago(r.id, r.pagos.findIndex(p => !p), true);
            return;
        }
        const boton = e.target.closest('[data-td-compartir]');
        if (boton) return compartir(boton.getAttribute('data-td-compartir'));
        const abrir = e.target.closest('[data-td-abrir]');
        if (abrir) abrirGasto(abrir.getAttribute('data-td-abrir'));
    });

    // Ajustes
    const nombre = $('ajuste-divididos-nombre');
    const guardarNombre = () => {
        const valor = nombre.value.trim().slice(0, 16) || 'Dividir';
        if (valor === datos.opcion) { nombre.value = valor; return; }
        datos.opcion = valor;
        nombre.value = valor;
        guardar();
        pintarAjustesDivididos();
        ayudas.mostrarToast(`La opción se llamará "${valor}"`);
        if (ayudas.alCambiarOpcion) ayudas.alCambiarOpcion();
    };
    nombre.addEventListener('change', guardarNombre);
    nombre.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nombre.blur(); } });
    $('ajuste-divididos-cuenta').addEventListener('change', e => {
        datos.cuentaCobro = e.target.value;
        guardar();
        pintarAjustesDivididos();
        ayudas.alCambiar();
    });
    $('lista-divididos').addEventListener('click', e => {
        const fila = e.target.closest('[data-td-abrir]');
        if (fila) abrirGasto(fila.getAttribute('data-td-abrir'));
    });
    pintarAjustesDivididos();
}
