// Formulario "Nuevo movimiento" (gasto / ingreso / inversión) a pantalla completa. El importe se escribe con el teclado
// del móvil (campo con inputmode="decimal", campo-importe.js) o, si se elige en Ajustes > Apariencia, con el teclado
// propio de la app. Al abrirlo con "+" el importe recibe el foco en el mismo toque (si no, iOS no abre el teclado).
//
// Guarda el movimiento con el formato de siempre:
//   { tipo: 'gasto' | 'ingreso', cantidad, concepto, categoria, subcategoria?, apartado?, cuentaId?, fecha, nota?, recurrenteId? }
// Una inversión es una salida del mes (resta de su cuenta como un gasto) que queda pendiente en Inversiones:
//   { tipo: 'inversion', id, cantidad, concepto, categoria: 'Inversión', cuentaId?, fecha, nota?, recurrenteId? }
// Un gasto dividido (divididos.js) se guarda con TU parte en cantidad y divididoId, el registro con el total y el reparto.
// Un gasto pagado con un objetivo lleva objetivoId y la cuenta del objetivo: sale de esa cuenta y de lo que hay en el
// objetivo (ahorradoObjetivo en datos.js); cuenta como gasto como cualquier otro.
// cuentaId (opcional) es la cuenta de Resumen de la que sale o a la que llega el dinero: desde la fecha del
// saldo inicial de la cuenta, el movimiento suma o resta a su saldo (resumen.js calcula el saldo). Los movimientos y su historial los lleva gastos.js, que pasa las
// funciones para leerlos, añadirlos, cambiarlos y borrarlos (iniciarFormularioMovimiento).

import { abrirCalendario } from './calendario.js?v=90';
import { campoImporte, ponerImporte, pulsarTeclaImporte, formatoImporte } from './campo-importe.js?v=90';
import { cerrarTecladoMovil } from './teclado-movil.js?v=90';
import { leerDato, nuevoId, valeParaTipo, ahorradoObjetivo } from './datos.js?v=90';
import { obtenerFechaHoy, formatoNumero, escaparHTML, avisarPista } from './utils.js?v=90';
import { obtenerCategorias, obtenerApartados, apartadoPorId, asegurarCategoria, abrirConfiguracion } from './configuracion.js?v=90';
import { pedirCategoriaNueva, grupoDeCuenta } from './grupos.js?v=90';
import { esCuentaIndependiente } from './cuentas-independientes.js?v=90';
import { crearRecurrente, eliminarRecurrente } from './recurrentes.js?v=90';
import { buscarRegla, aprenderRegla } from './reglas.js?v=90';
import { iconoCategoria } from './iconos-categoria.js?v=90';
import { capturarCifras, animarCifras } from './animar-cifras.js?v=90';
import {
    ICONO_PERSONAS, nombreOpcion, repartir, divisionDe, crearDivision, actualizarDivision, quitarDivision,
    confirmarCambioDivision, confirmarQuitarDivision, abrirPanelDividir, textoEliminarMovimiento
} from './divididos.js?v=90';

const CIERRE = 220; // lo que tarda la ventana en bajar: los totales se animan después

const $ = id => document.getElementById(id);
const ventana = $('contenedor-formulario');
const pantalla = ventana.querySelector('.mf');

const ICONO = {
    persona: '<svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    casa: '<svg viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    carpeta: '<svg viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    cuadricula: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    mas: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    check: '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>'
};
const NUM_FILA_CATEGORIAS = 5;
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

let ayudas = {}; // saldoCuenta, obtenerMovimientos, anadirMovimiento, actualizarMovimiento, quitarMovimiento, eliminarMovimiento, abrirModal, cerrarModal, mostrarToast, alGuardar

// Estado del formulario abierto
let estado = null;
let indiceEditando = null;
let instantanea = ''; // estado al abrir o tras guardar: si cambia, hay algo escrito que se perdería al cerrar
let categoriaTocada = false; // si se elige categoría o "Para" a mano, el concepto ya no los cambia
let paraTocado = false;

function estadoVacio() {
    // division: null o { personas, nombres } (gasto dividido); pagos: los ya marcados del gasto que se edita
    return { tipo: 'gasto', importe: '', concepto: '', categoria: '', subcategoria: '', apartado: '', cuentaId: cuentaPorDefecto(), objetivoId: '', fecha: obtenerFechaHoy(), nota: '', repetir: false, notaAbierta: false, division: null, pagos: [] };
}

const instantaneaDe = e => JSON.stringify([e.tipo, e.importe, e.concepto, e.categoria, e.subcategoria, e.apartado, e.cuentaId, e.objetivoId, e.fecha, e.nota, e.repetir, e.division]);
// El gasto se divide solo si es de tipo Gasto
const divisionActiva = () => (estado.tipo === 'gasto' && estado.division ? estado.division : null);
const reparto = () => repartir(importeNumero(), divisionActiva().personas);

// --- DATOS ---

function cuentas() {
    const lista = leerDato('cuentas');
    return Array.isArray(lista) ? lista : [];
}

// Cuentas que salen para cada tipo: Gasto, Ingreso y dividir usan las de "Gastos e ingresos";
// Inversión, las de "Inversiones" (cada cuenta elige en Resumen dónde aparece)
const cuentasDeTipo = tipo => cuentas().filter(c => valeParaTipo(c, tipo));

// Objetivos con los que se puede pagar un gasto (los que están en una cuenta)
function objetivos() {
    const lista = leerDato('objetivos');
    const ids = new Set(cuentas().map(c => c.id));
    return (Array.isArray(lista) ? lista : []).filter(o => o && o.id && ids.has(o.cuentaId));
}
// El objetivo elegido, si el gasto se paga con él
const objetivoElegido = () => (estado.tipo === 'gasto' && estado.objetivoId ? objetivos().find(o => o.id === estado.objetivoId) || null : null);

// La última cuenta usada para cada tipo (en este dispositivo)
const CLAVE_ULTIMA_CUENTA = 'ultimaCuentaPorTipo';
function ultimasCuentas() {
    try { const v = JSON.parse(localStorage.getItem(CLAVE_ULTIMA_CUENTA)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
}
function recordarCuenta(tipo, id) {
    if (!id) return;
    const v = ultimasCuentas();
    v[tipo] = id;
    try { localStorage.setItem(CLAVE_ULTIMA_CUENTA, JSON.stringify(v)); } catch (e) { /* sin espacio: no pasa nada */ }
}

// Por defecto: la última usada para ese tipo; si no vale, la primera válida de la lista de Resumen
function cuentaPorDefecto(tipo = 'gasto') {
    const lista = cuentasDeTipo(tipo);
    const ultima = ultimasCuentas()[tipo];
    if (ultima && lista.some(c => c.id === ultima)) return ultima;
    return lista.length ? lista[0].id : '';
}

const esIngreso = m => m.tipo === 'ingreso';
const esInversion = m => m.tipo === 'inversion';
// ¿El movimiento es del mismo tipo que el que se está escribiendo? (para sugerencias y categorías)
const delTipo = (m, tipo) => tipo === 'inversion' ? esInversion(m) : !esInversion(m) && (tipo === 'ingreso') === esIngreso(m);

// Categorías del tipo, de la más usada a la menos (las que nunca se usaron, en su orden de Ajustes)
function categoriasPorUso(tipo) {
    if (tipo === 'inversion') return [];
    const lista = obtenerCategorias(tipo);
    const usos = {};
    ayudas.obtenerMovimientos().forEach(m => {
        if (delTipo(m, tipo) && m.categoria) usos[m.categoria] = (usos[m.categoria] || 0) + 1;
    });
    return [...lista].sort((a, b) => (usos[b] || 0) - (usos[a] || 0) || lista.indexOf(a) - lista.indexOf(b));
}

// Subcategorías ya usadas en esa categoría (las más usadas primero), más las creadas en este formulario
let subcategoriasNuevas = [];
function subcategoriasDe(categoria) {
    const usos = {};
    ayudas.obtenerMovimientos().forEach(m => {
        if (m.categoria === categoria && m.subcategoria) usos[m.subcategoria] = (usos[m.subcategoria] || 0) + 1;
    });
    const lista = Object.keys(usos).sort((a, b) => usos[b] - usos[a] || a.localeCompare(b, 'es'));
    subcategoriasNuevas.forEach(s => { if (!lista.includes(s)) lista.push(s); });
    if (estado.subcategoria && estado.categoria === categoria && !lista.includes(estado.subcategoria)) lista.push(estado.subcategoria);
    return lista;
}

// Último movimiento del mismo tipo con ese concepto (sin distinguir mayúsculas)
function ultimoConConcepto(texto) {
    const buscado = texto.trim().toLowerCase();
    if (!buscado) return null;
    const lista = ayudas.obtenerMovimientos();
    let mejor = null;
    lista.forEach(m => {
        if (!delTipo(m, estado.tipo) || (m.concepto || '').trim().toLowerCase() !== buscado) return;
        if (!mejor || (m.fecha || '') >= (mejor.fecha || '')) mejor = m;
    });
    return mejor;
}

// Hasta 3 conceptos ya usados que empiezan (o, si no, contienen) lo escrito; los más recientes primero
function sugerenciasConcepto(texto) {
    const buscado = texto.trim().toLowerCase();
    if (!buscado) return [];
    const vistos = new Map(); // minúsculas -> { texto, fecha, empieza }
    ayudas.obtenerMovimientos().forEach(m => {
        const concepto = (m.concepto || '').trim();
        const clave = concepto.toLowerCase();
        if (!concepto || !delTipo(m, estado.tipo) || clave === buscado || !clave.includes(buscado)) return;
        const anterior = vistos.get(clave);
        if (!anterior || (m.fecha || '') > anterior.fecha) vistos.set(clave, { texto: concepto, fecha: m.fecha || '', empieza: clave.startsWith(buscado) });
    });
    return [...vistos.values()]
        .sort((a, b) => (b.empieza - a.empieza) || b.fecha.localeCompare(a.fecha))
        .slice(0, 3)
        .map(s => s.texto);
}

// --- IMPORTE ---

const importeNumero = () => parseFloat((estado.importe || '0').replace(',', '.')) || 0;

// ¿Teclado propio de la app? (Ajustes > Apariencia > Teclado para el importe; por defecto, el del móvil)
export const conTecladoDeLaApp = () => { try { return localStorage.getItem('tecladoImporte') === 'app'; } catch (e) { return false; } };
const campo = () => $('mf-campo-importe');

// Euros para los textos del formulario (siempre visibles, también en modo discreto): sin céntimos si son ,00
function euros(valor) {
    return `${formatoNumero(valor, Number.isInteger(valor) ? 0 : 2)} €`;
}

// Teclado propio (y el teclado físico del ordenador)
function pulsarTecla(tecla) {
    const texto = pulsarTeclaImporte(estado.importe, tecla);
    if (texto === null) return vibrar();
    estado.importe = texto;
    vibrar();
    pintarImporte();
}

// navigator.vibrate no existe en iPhone: se comprueba antes
function vibrar(ms = 8) {
    try { if (typeof navigator.vibrate === 'function') navigator.vibrate(ms); } catch (error) { /* sin vibración */ }
}

// --- FECHAS ---

function fechaRelativa(dias) {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + dias);
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

function textoFecha(fecha) {
    if (fecha === fechaRelativa(0)) return 'Hoy';
    if (fecha === fechaRelativa(-1)) return 'Ayer';
    if (fecha === fechaRelativa(-2)) return 'Anteayer';
    const [anio, mes, dia] = fecha.split('-').map(Number);
    const texto = `${dia} ${MESES_CORTOS[mes - 1]}`;
    return anio === new Date().getFullYear() ? texto : `${texto} ${anio}`;
}

// --- PINTAR ---

function pintarTipo() {
    pantalla.querySelectorAll('[data-tipo]').forEach(boton => {
        const activo = boton.getAttribute('data-tipo') === estado.tipo;
        boton.classList.toggle('activo', activo);
        boton.setAttribute('aria-pressed', activo);
    });
}

function pintarImporte() {
    const texto = formatoImporte(estado.importe);
    // Mientras se escribe en el campo ya tiene este texto (y el cursor en su sitio): solo se pone si cambia
    if (campo().value !== texto) ponerImporte(campo(), estado.importe);
    $('mf-cifra').textContent = texto || '0';
    const caja = $('mf-importe');
    caja.classList.toggle('vacio', !estado.importe);
    caja.classList.toggle('ingreso', estado.tipo === 'ingreso');
    $('mf-signo').textContent = estado.tipo === 'ingreso' ? '+' : '';
    pintarDivision();
    pintarGuardar();
}

// Bajo el importe: "Tu parte 15 € · te deben 45 € ✎" (se recalcula al cambiar el importe; tocarla abre el reparto)
function pintarDivision() {
    const boton = $('mf-division');
    const division = divisionActiva();
    boton.classList.toggle('oculto', !division);
    if (!division) return;
    const { tuParte, teDeben } = reparto();
    const cobrado = estado.pagos.length && !estado.pagos.some(p => !p) && estado.pagos.length === division.personas - 1;
    boton.innerHTML = `${ICONO_PERSONAS}<span>Tu parte <b>${euros(tuParte)}</b> · ${cobrado ? 'todo cobrado ✓' : `te deben ${euros(teDeben)}`}</span><span class="mf-division-editar" aria-hidden="true">✎</span>`;
    boton.setAttribute('aria-label', `Gasto dividido entre ${division.personas}: tu parte ${euros(tuParte)}, te deben ${euros(teDeben)}. Cambiar el reparto`);
}

// Cuenta con saldo independiente: el movimiento va a su grupo y no cuenta en lo general
function pintarAvisoIndependiente(cuenta) {
    const aviso = $('mf-aviso-independiente');
    const grupo = esCuentaIndependiente(cuenta) ? grupoDeCuenta(cuenta.id) : null;
    const texto = esCuentaIndependiente(cuenta)
        ? `Va al grupo ${grupo ? grupo.nombre : cuenta.nombre} · no cuenta en tus ${estado.tipo === 'ingreso' ? 'ingresos' : 'gastos'} generales`
        : '';
    aviso.textContent = texto;
    aviso.classList.toggle('oculto', !texto);
}

// Aviso discreto (no bloquea): un gasto o inversión que deja la cuenta elegida por debajo de 0
function pintarAvisoSaldo() {
    const aviso = $('mf-aviso-saldo');
    const cuenta = cuentas().find(c => c.id === estado.cuentaId);
    const valor = importeNumero(); // dividido: la cuenta paga el total
    let texto = '';
    if (cuenta && valor > 0 && estado.tipo !== 'ingreso' && ayudas.saldoCuenta) {
        let saldo = ayudas.saldoCuenta(cuenta.id);
        // Al editar, el saldo ya cuenta el movimiento de antes: se devuelve para no restarlo dos veces
        const anterior = indiceEditando !== null ? ayudas.obtenerMovimientos()[indiceEditando] : null;
        if (anterior && anterior.cuentaId === cuenta.id && (anterior.fecha || '') >= (cuenta.fechaSaldoInicial || '')) {
            const registro = divisionDe(anterior);
            const cantidad = parseFloat(anterior.cantidad) || 0;
            saldo += esIngreso(anterior) ? -cantidad : registro ? registro.total : cantidad;
        }
        const queda = Math.round((saldo - valor) * 100) / 100;
        if (queda < 0) texto = `${cuenta.nombre} se quedará en ${euros(queda).replace('-', '−')}`;
    }
    // Pagado con un objetivo: aviso si se gasta más de lo que hay en él
    const objetivo = objetivoElegido();
    if (objetivo && valor > 0) {
        const movimientos = ayudas.obtenerMovimientos ? ayudas.obtenerMovimientos() : undefined;
        let hay = ahorradoObjetivo(objetivo, movimientos);
        const anterior = indiceEditando !== null && movimientos ? movimientos[indiceEditando] : null;
        if (anterior && anterior.objetivoId === objetivo.id && anterior.tipo === 'gasto') hay += parseFloat(anterior.cantidad) || 0;
        const queda = Math.round((hay - valor) * 100) / 100;
        if (queda < 0) texto = [texto, `En el objetivo ${objetivo.nombre} solo hay ${euros(hay)}`].filter(Boolean).join(' · ');
    }
    aviso.textContent = texto;
    aviso.classList.toggle('oculto', !texto);
}

function pintarGuardar() {
    pintarAvisoSaldo();
    const boton = $('btn-guardar-gasto');
    const valor = importeNumero();
    boton.disabled = !(valor > 0);
    // "Guardar y añadir otro" está siempre (desactivado sin importe) para que la zona de abajo no cambie de alto
    // al escribir la primera cifra; al editar no tiene sentido y se oculta sin dejar de ocupar su sitio
    const otro = $('btn-guardar-otro');
    otro.disabled = !(valor > 0) || indiceEditando !== null;
    otro.classList.toggle('mf-sin-uso', indiceEditando !== null);
    if (!(valor > 0)) { boton.textContent = 'Escribe un importe'; return; }
    if (indiceEditando !== null) { boton.textContent = 'Guardar cambios'; return; }
    if (divisionActiva()) { boton.textContent = `Guardar · tu parte ${euros(reparto().tuParte)}`; return; }
    if (estado.tipo === 'inversion') { boton.textContent = `Guardar inversión · ${euros(valor)}`; return; }
    const apartado = apartadoPorId(estado.apartado);
    boton.textContent = `Guardar ${estado.tipo}${apartado ? ` de ${apartado.nombre}` : ''} · ${euros(valor)}`;
}

// Personal, los apartados y, en los gastos, "Dividir" (su nombre se cambia en Ajustes > Gastos divididos)
function pintarPara() {
    const apartados = obtenerApartados();
    const gasto = estado.tipo === 'gasto';
    $('mf-para').classList.toggle('oculto', estado.tipo === 'inversion' || (!apartados.length && !gasto));
    if (!apartados.length && !gasto) return;
    const opciones = [{ id: '', nombre: 'Personal', icono: ICONO.persona },
        ...apartados.map(a => ({ id: a.id, nombre: a.nombre, icono: /hogar|casa/i.test(a.nombre) ? ICONO.casa : ICONO.carpeta }))];
    const dividido = !!divisionActiva();
    $('mf-para-opciones').innerHTML = opciones.map(o => {
        const activo = o.id === estado.apartado;
        return `<button type="button" class="mf-pildora${activo ? ' activo' : ''}" data-para="${escaparHTML(o.id)}" aria-pressed="${activo}">${o.icono}<span>${escaparHTML(o.nombre)}</span></button>`;
    }).join('') + (gasto
        ? `<button type="button" class="mf-pildora mf-pildora-dividir${dividido ? ' activo' : ''}" data-dividir aria-pressed="${dividido}" aria-haspopup="dialog">${ICONO_PERSONAS}<span>${escaparHTML(nombreOpcion())}</span></button>`
        : '');
}

function abrirDivision() {
    abrirPanelDividir({
        total: importeNumero(),
        categoria: estado.categoria || categoriasPorUso('gasto')[0] || '',
        division: estado.division,
        pagos: estado.pagos,
        alHecho: division => {
            estado.division = division;
            vibrar();
            pintarPara();
            pintarImporte();
        }
    });
}

function botonCategoria(nombre, extra = '') {
    const activo = nombre === estado.categoria;
    return `<button type="button" class="mf-cat${activo ? ' activo' : ''}${extra}" data-categoria="${escaparHTML(nombre)}" aria-pressed="${activo}" title="${escaparHTML(nombre)}">
        <span class="mf-cat-icono" aria-hidden="true">${iconoCategoria(nombre)}</span><span class="mf-cat-nombre">${escaparHTML(nombre)}</span></button>`;
}

// Fila: las 5 más usadas; si la elegida no está entre ellas, va la primera
let filaCategorias = [];
function pintarCategorias() {
    const porUso = categoriasPorUso(estado.tipo);
    if (!filaCategorias.length || filaCategorias.tipo !== estado.tipo) {
        filaCategorias = porUso.slice(0, NUM_FILA_CATEGORIAS);
        filaCategorias.tipo = estado.tipo;
    }
    filaCategorias = filaCategorias.filter(c => porUso.includes(c) || c === estado.categoria);
    if (estado.categoria && !filaCategorias.includes(estado.categoria)) {
        const tipo = filaCategorias.tipo;
        filaCategorias = [estado.categoria, ...filaCategorias].slice(0, NUM_FILA_CATEGORIAS);
        filaCategorias.tipo = tipo;
    }
    $('mf-categorias').innerHTML = filaCategorias.map(c => botonCategoria(c)).join('') +
        `<button type="button" class="mf-cat mf-cat-todas" id="mf-todas" aria-haspopup="dialog">
            <span class="mf-cat-icono" aria-hidden="true">${ICONO.cuadricula}</span><span class="mf-cat-nombre">Todas</span></button>`;
    pintarSubcategorias();
}

function pintarSubcategorias() {
    // Siempre que haya categoría (aunque aún no tenga subcategorías), para poder crear la primera
    const fila = $('mf-subcategorias');
    if (estado.tipo === 'inversion') { fila.classList.add('oculto'); fila.innerHTML = ''; return; }
    fila.classList.toggle('oculto', !estado.categoria);
    if (!estado.categoria) { fila.innerHTML = ''; return; }
    const lista = subcategoriasDe(estado.categoria);
    fila.innerHTML = `<span class="mf-etiqueta mf-sub-titulo">${escaparHTML(estado.categoria)} ›</span>` +
        lista.map(s => {
            const activo = s === estado.subcategoria;
            return `<button type="button" class="mf-pildora mf-pildora-pequena${activo ? ' activo' : ''}" data-subcategoria="${escaparHTML(s)}" aria-pressed="${activo}">${escaparHTML(s)}</button>`;
        }).join('') +
        '<button type="button" class="mf-pildora mf-pildora-pequena mf-pildora-nueva" data-nueva-subcategoria>+ Subcategoría</button>';
}

function pintarSugerencias() {
    const caja = $('mf-sugerencias');
    const lista = document.activeElement === $('mf-concepto') ? sugerenciasConcepto(estado.concepto) : [];
    caja.innerHTML = lista.map(s => `<button type="button" class="mf-pildora mf-pildora-pequena" data-sugerencia="${escaparHTML(s)}">${escaparHTML(s)}</button>`).join('');
    caja.classList.toggle('oculto', !lista.length);
}

function pintarOpciones() {
    const lista = cuentas();
    const cuenta = lista.find(c => c.id === estado.cuentaId);
    const opcion = (id, texto, marcada, deshabilitada = false) => {
        const boton = $(id);
        boton.querySelector('.mf-op-texto').textContent = texto;
        boton.classList.toggle('marcada', marcada);
        boton.disabled = deshabilitada;
    };
    const objetivo = objetivoElegido();
    opcion('mf-op-cuenta', objetivo ? `Objetivo ${objetivo.nombre}` : cuenta ? cuenta.nombre : 'Sin cuenta', !!objetivo || estado.cuentaId !== cuentaPorDefecto(estado.tipo));
    pintarAvisoSaldo();
    pintarAvisoIndependiente(cuenta);
    opcion('mf-op-fecha', textoFecha(estado.fecha), estado.fecha !== obtenerFechaHoy());
    const editando = indiceEditando !== null;
    const recurrente = editando && !!ayudas.obtenerMovimientos()[indiceEditando].recurrenteId;
    opcion('mf-op-repetir', estado.repetir || recurrente ? 'Cada mes' : 'Repetir', estado.repetir || recurrente, editando);
    $('mf-op-repetir').setAttribute('aria-pressed', estado.repetir);
    opcion('mf-op-nota', estado.nota.trim() ? 'Nota ✓' : 'Nota', !!estado.nota.trim());
    $('mf-op-nota').setAttribute('aria-expanded', estado.notaAbierta);
    $('mf-nota-grupo').classList.toggle('oculto', !estado.notaAbierta);
}

function pintarTodo() {
    pintarTipo();
    pintarModoInversion();
    pintarImporte();
    $('mf-concepto').value = estado.concepto;
    pintarSugerencias();
    pintarPara();
    pintarCategorias();
    $('mf-nota').value = estado.nota;
    pintarOpciones();
    const editando = indiceEditando !== null;
    $('mf-enlaces').classList.toggle('oculto', !editando);
    $('mf-titulo').textContent = editando ? 'Editar movimiento' : 'Nuevo movimiento';
}

// Inversión: sin "Para", categorías ni subcategorías; en su lugar, una tarjeta que explica qué pasa con el dinero
function pintarModoInversion() {
    const inversion = estado.tipo === 'inversion';
    pantalla.classList.toggle('es-inversion', inversion);
    $('mf-aviso-inversion').classList.toggle('oculto', !inversion);
}

// --- ACCIONES ---

function elegirCategoria(nombre) {
    if (nombre !== estado.categoria) estado.subcategoria = '';
    estado.categoria = nombre;
    categoriaTocada = true;
    pintarCategorias();
}

function cambiarTipo(tipo) {
    if (tipo === estado.tipo) return;
    // La cuenta: si era la de por defecto, pasa a la de por defecto del tipo nuevo; si no vale para él, a la primera válida
    const cuenta = cuentas().find(c => c.id === estado.cuentaId);
    if (estado.cuentaId === cuentaPorDefecto(estado.tipo)) estado.cuentaId = cuentaPorDefecto(tipo);
    else if (!cuenta || !valeParaTipo(cuenta, tipo)) estado.cuentaId = (cuentasDeTipo(tipo)[0] || { id: '' }).id;
    estado.tipo = tipo;
    if (tipo !== 'gasto') estado.division = null; // solo los gastos se dividen
    estado.categoria = categoriasPorUso(tipo)[0] || '';
    estado.subcategoria = '';
    categoriaTocada = false;
    filaCategorias = [];
    pintarTipo();
    pintarModoInversion();
    pintarImporte();
    pintarPara();
    pintarCategorias();
    pintarSugerencias();
    pintarOpciones();
}

// Copia la categoría, la subcategoría y el "Para" de la última vez que se usó ese concepto
// (o de una regla aprendida al importar del banco)
function aplicarConcepto(forzar) {
    if (estado.tipo === 'inversion') return;
    const anterior = ultimoConConcepto(estado.concepto);
    const origen = anterior || buscarRegla(estado.concepto.trim().toLowerCase(), estado.tipo);
    if (!origen) return;
    if ((forzar || !categoriaTocada) && origen.categoria) {
        estado.categoria = origen.categoria;
        estado.subcategoria = anterior ? anterior.subcategoria || '' : '';
    }
    if ((forzar || !paraTocado) && (!origen.apartado || apartadoPorId(origen.apartado))) estado.apartado = origen.apartado || '';
    pintarPara();
    pintarCategorias();
    pintarGuardar();
}

function nuevaSubcategoria(boton) {
    const campo = document.createElement('input');
    campo.type = 'text';
    campo.className = 'mf-sub-campo';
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
            const existente = subcategoriasDe(estado.categoria).find(s => s.toLowerCase() === nombre.toLowerCase());
            if (!existente) subcategoriasNuevas.push(nombre);
            estado.subcategoria = existente || nombre;
        }
        pintarSubcategorias();
    };
    campo.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); terminar(true); }
        if (e.key === 'Escape') { e.preventDefault(); terminar(false); }
    });
    campo.addEventListener('blur', () => terminar(true));
}

function movimientoDelFormulario() {
    if (estado.tipo === 'inversion') {
        const inversion = {
            tipo: 'inversion',
            concepto: estado.concepto.trim(),
            cantidad: Math.round(importeNumero() * 100) / 100,
            fecha: estado.fecha,
            categoria: 'Inversión'
        };
        if (estado.cuentaId && cuentas().some(c => c.id === estado.cuentaId)) inversion.cuentaId = estado.cuentaId;
        if (estado.nota.trim()) inversion.nota = estado.nota.trim();
        return inversion;
    }
    const movimiento = {
        tipo: estado.tipo,
        concepto: estado.concepto.trim(),
        // Dividido: en Gastos cuenta solo tu parte
        cantidad: divisionActiva() ? reparto().tuParte : Math.round(importeNumero() * 100) / 100,
        fecha: estado.fecha,
        categoria: estado.categoria || categoriasPorUso(estado.tipo)[0] || 'Otros'
    };
    if (estado.subcategoria && estado.subcategoria.trim()) movimiento.subcategoria = estado.subcategoria;
    if (estado.apartado && apartadoPorId(estado.apartado)) movimiento.apartado = estado.apartado;
    if (estado.cuentaId && cuentas().some(c => c.id === estado.cuentaId)) movimiento.cuentaId = estado.cuentaId;
    const objetivo = objetivoElegido();
    if (objetivo) { movimiento.objetivoId = objetivo.id; movimiento.cuentaId = objetivo.cuentaId; }
    if (estado.nota.trim()) movimiento.nota = estado.nota.trim();
    return movimiento;
}

// Guardar: se cierra el formulario y se animan los totales de la pantalla a la que se vuelve.
// otro = true ("Guardar y añadir otro"): se queda abierto y vacío, con el tipo, el "Para", la cuenta y la fecha.
function guardarFormulario(otro = false) {
    if (!(importeNumero() > 0)) return;
    const antes = capturarCifras();
    const movimiento = movimientoDelFormulario();
    recordarCuenta(movimiento.tipo, movimiento.cuentaId);
    if (movimiento.tipo !== 'inversion') aprenderRegla(movimiento.concepto, movimiento.tipo, movimiento.categoria, movimiento.apartado);

    const division = divisionActiva();
    const total = Math.round(importeNumero() * 100) / 100;

    if (indiceEditando !== null) {
        const anterior = ayudas.obtenerMovimientos()[indiceEditando];
        if (anterior.recurrenteId) movimiento.recurrenteId = anterior.recurrenteId;
        if (anterior.id) movimiento.id = anterior.id; // las compras ya asignadas siguen apuntando a él
        else if (movimiento.tipo === 'inversion') movimiento.id = nuevoId();
        // El reparto va con el movimiento: se crea, se actualiza o se quita (preguntando si ya hay pagos)
        const registro = divisionDe(anterior);
        if (division && registro) {
            if (!confirmarCambioDivision(registro, total, division.personas)) return;
            actualizarDivision(registro, movimiento, division, total);
        } else if (division) crearDivision(movimiento, division, total);
        else if (registro) {
            if (!confirmarQuitarDivision(registro)) return;
            quitarDivision(registro.id);
        }
        if (ayudas.actualizarMovimiento(indiceEditando, movimiento) === false) return; // cancelado al avisar de lo ya asignado
        vibrar(25);
        cerrar(true);
        animarCifras(antes, { retraso: CIERRE });
        ayudas.mostrarToast('Movimiento actualizado');
        return;
    }

    if (estado.repetir) {
        const { fecha, ...plantilla } = movimiento;
        movimiento.recurrenteId = crearRecurrente({ ambito: 'gasto', datos: plantilla, fecha });
    }
    if (movimiento.tipo === 'inversion') movimiento.id = nuevoId();
    if (division) crearDivision(movimiento, division, total);
    ayudas.anadirMovimiento(movimiento);
    if (division) avisarPista('dividir', 5600); // después del aviso con "Deshacer"
    vibrar(25);

    const apartado = apartadoPorId(movimiento.apartado);
    const mensaje = movimiento.tipo === 'inversion'
        ? `${euros(movimiento.cantidad)} pendientes en Inversiones` + (movimiento.recurrenteId ? ' · se repetirá cada mes' : '')
        : `${movimiento.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'} de ${euros(division ? total : movimiento.cantidad)} guardado` +
        (apartado ? ` en ${apartado.nombre}` : '') + (division ? ` · te deben ${euros(reparto().teDeben)}` : '') +
        (movimiento.recurrenteId ? ' · se repetirá cada mes' : '');
    const deshacer = () => {
        // El número vuelve a su valor con la misma animación
        const previo = capturarCifras();
        if (movimiento.divididoId) quitarDivision(movimiento.divididoId);
        ayudas.quitarMovimiento(movimiento);
        if (movimiento.recurrenteId) eliminarRecurrente(movimiento.recurrenteId);
        animarCifras(previo);
    };

    if (!otro) {
        cerrar(true);
        animarCifras(antes, { retraso: CIERRE });
        // Abajo, encima de la barra de navegación (sin tapar el botón +)
        ayudas.mostrarToast(mensaje, { accion: 'Deshacer', duracion: 5000, deshacer });
        return;
    }

    ayudas.mostrarToast(mensaje, { arriba: true, accion: 'Deshacer', duracion: 5000, deshacer });

    // Listo para apuntar otro: se conservan el tipo, el "Para", la cuenta y la fecha
    const { tipo, apartado: para, cuentaId, fecha } = estado;
    estado = { ...estadoVacio(), tipo, apartado: para, cuentaId, fecha }; // sin dividir: cada gasto se reparte aparte
    estado.categoria = categoriasPorUso(tipo)[0] || '';
    categoriaTocada = false;
    subcategoriasNuevas = [];
    filaCategorias = [];
    instantanea = instantaneaDe(estado);
    pintarTodo();
    $('mf-desplazable').scrollTop = 0;
    if (!conTecladoDeLaApp()) campo().focus({ preventScroll: true }); // en el mismo toque: sigue el teclado abierto
}

function eliminar() {
    if (indiceEditando === null || !confirm(textoEliminarMovimiento(ayudas.obtenerMovimientos()[indiceEditando]))) return;
    const indice = indiceEditando;
    cerrar(true);
    ayudas.eliminarMovimiento(indice, { retraso: CIERRE });
}

function duplicar() {
    if (indiceEditando === null) return;
    const original = ayudas.obtenerMovimientos()[indiceEditando];
    abrirFormularioMovimiento({ plantilla: original });
}

// Cerrar: si hay algo escrito sin guardar, se pregunta antes
function cerrar(sinPreguntar) {
    if (!sinPreguntar && estado && instantaneaDe(estado) !== instantanea && !confirm('¿Descartar este movimiento?')) return false;
    indiceEditando = null;
    pantalla.classList.remove('escribiendo');
    cerrarTecladoMovil(ventana);
    ayudas.cerrarModal(ventana);
    return true;
}

// --- PANELES (cuenta, fecha y todas las categorías) ---

function abrirPanelCuenta() {
    pintarPanelCuenta();
    ayudas.abrirModal($('modal-mf-cuenta'));
}

function pintarPanelCuenta() {
    const lista = cuentasDeTipo(estado.tipo);
    // Al editar uno antiguo con una cuenta que ya no sale para su tipo, se sigue mostrando la suya
    const actual = cuentas().find(c => c.id === estado.cuentaId);
    if (actual && !lista.some(c => c.id === actual.id)) lista.unshift(actual);
    const saldo = c => ayudas.saldoCuenta ? ayudas.saldoCuenta(c.id) : Number(c.saldo) || 0;
    const filas = lista.map(c => ({ id: c.id, nombre: c.nombre, detalle: `${formatoNumero(saldo(c), 2)} €` }));
    const para = estado.tipo === 'inversion' ? 'inversiones' : 'gastos e ingresos';
    if (!lista.length || !lista.some(c => c.id === estado.cuentaId)) filas.push({ id: '', nombre: 'Sin cuenta', detalle: lista.length ? '' : `No tienes cuentas para ${para}` });
    $('mf-lista-cuentas').innerHTML = filas.map(f => {
        const activa = f.id === estado.cuentaId && !objetivoElegido();
        return `<button type="button" class="mf-panel-fila${activa ? ' activa' : ''}" data-cuenta="${escaparHTML(f.id)}" aria-pressed="${activa}">
            <span class="mf-panel-texto"><b>${escaparHTML(f.nombre)}</b>${f.detalle ? `<small>${escaparHTML(f.detalle)}</small>` : ''}</span>
            <span class="mf-panel-check" aria-hidden="true">${ICONO.check}</span></button>`;
    }).join('') + (lista.length ? '' : '<button type="button" class="r-enlace mf-crear-cuenta" data-crear-cuenta>Crear una cuenta</button>') + filasObjetivos();
}

// Debajo de las cuentas, en un gasto: pagar con un objetivo (sale de su cuenta y de lo que hay en él)
function filasObjetivos() {
    const lista = estado.tipo === 'gasto' ? objetivos() : [];
    if (!lista.length) return '';
    const movimientos = ayudas.obtenerMovimientos ? ayudas.obtenerMovimientos() : undefined;
    const nombreDe = id => (cuentas().find(c => c.id === id) || {}).nombre || '';
    return `<p class="mf-panel-seccion" id="mf-pagar-objetivo">Pagar con un objetivo</p>` + lista.map(o => {
        const activa = o.id === estado.objetivoId;
        let hay = ahorradoObjetivo(o, movimientos);
        // Al editar un gasto ya pagado con él, lo de ese gasto vuelve a contar como disponible en el objetivo
        const anterior = indiceEditando !== null && movimientos ? movimientos[indiceEditando] : null;
        if (anterior && anterior.objetivoId === o.id && anterior.tipo === 'gasto') hay += parseFloat(anterior.cantidad) || 0;
        return `<button type="button" class="mf-panel-fila${activa ? ' activa' : ''}" data-objetivo-pago="${escaparHTML(o.id)}" aria-pressed="${activa}">
            <span class="mf-panel-texto"><b>◎ ${escaparHTML(o.nombre)}</b><small>${formatoNumero(hay, 2)} € · en ${escaparHTML(nombreDe(o.cuentaId))}</small></span>
            <span class="mf-panel-check" aria-hidden="true">${ICONO.check}</span></button>`;
    }).join('');
}

function abrirPanelFecha() {
    const opciones = [[0, 'Hoy'], [-1, 'Ayer'], [-2, 'Anteayer']];
    let alguna = false;
    $('mf-lista-fechas').innerHTML = opciones.map(([dias, texto]) => {
        const fecha = fechaRelativa(dias);
        const activa = fecha === estado.fecha;
        alguna = alguna || activa;
        const [, mes, dia] = fecha.split('-').map(Number);
        return `<button type="button" class="mf-panel-fila${activa ? ' activa' : ''}" data-fecha="${fecha}" aria-pressed="${activa}">
            <span class="mf-panel-texto"><b>${texto}</b><small>${dia} ${MESES_CORTOS[mes - 1]}</small></span>
            <span class="mf-panel-check" aria-hidden="true">${ICONO.check}</span></button>`;
    }).join('');
    const otra = $('mf-otra-fecha');
    otra.classList.toggle('activa', !alguna);
    otra.querySelector('small').textContent = alguna ? 'Elegir en el calendario' : textoFecha(estado.fecha);
    $('mf-fecha-nativa').value = estado.fecha;
    ayudas.abrirModal($('modal-mf-fecha'));
}

function abrirPanelCategorias() {
    $('mf-titulo-categorias').textContent = estado.tipo === 'ingreso' ? 'Categorías de ingreso' : 'Categorías de gasto';
    pintarPanelCategorias();
    ayudas.abrirModal($('modal-mf-categorias'));
}

function pintarPanelCategorias() {
    $('mf-rejilla-categorias').innerHTML = obtenerCategorias(estado.tipo).map(c => botonCategoria(c)).join('') +
        `<button type="button" class="mf-cat mf-cat-todas" data-nueva-categoria>
            <span class="mf-cat-icono" aria-hidden="true">${ICONO.mas}</span><span class="mf-cat-nombre">Nueva</span></button>`;
}

// --- ABRIR ---

// opciones: { indice } para editar, { plantilla } para duplicar (con la fecha de hoy),
// { apartado } para empezar con ese apartado elegido, { repetir: true } para empezar con "Repetir" puesto,
// { enfocar: true } (botón +) para que el importe reciba el foco y salga el teclado del móvil: tiene que llamarse
// dentro del mismo toque. Al editar uno que ya existe no se abre el teclado solo.
export function abrirFormularioMovimiento(opciones = {}) {
    // El aviso del movimiento anterior se quita: arriba, su "Deshacer" quedaría encima de Gasto/Ingreso/Inversión
    // y un toque para elegir el tipo desharía lo que se acaba de guardar
    const aviso = document.getElementById('toast-notificacion');
    if (aviso) aviso.classList.remove('mostrar');
    indiceEditando = opciones.indice !== undefined && opciones.indice !== null ? opciones.indice : null;
    const origen = indiceEditando !== null ? ayudas.obtenerMovimientos()[indiceEditando] : opciones.plantilla || null;
    estado = estadoVacio();
    categoriaTocada = !!origen;
    paraTocado = !!origen;
    subcategoriasNuevas = [];
    filaCategorias = [];
    if (origen) {
        estado.tipo = esInversion(origen) ? 'inversion' : esIngreso(origen) ? 'ingreso' : 'gasto';
        const cantidad = Math.round((parseFloat(origen.cantidad) || 0) * 100) / 100;
        estado.importe = cantidad > 0 ? String(cantidad).replace('.', ',') : '';
        estado.concepto = origen.concepto || '';
        estado.categoria = esInversion(origen) ? '' : origen.categoria || '';
        estado.subcategoria = origen.subcategoria || '';
        estado.apartado = origen.apartado && apartadoPorId(origen.apartado) ? origen.apartado : '';
        estado.cuentaId = origen.cuentaId || (indiceEditando !== null ? '' : cuentaPorDefecto(estado.tipo));
        estado.objetivoId = esIngreso(origen) || esInversion(origen) ? '' : origen.objetivoId || '';
        estado.nota = origen.nota || '';
        estado.notaAbierta = !!estado.nota;
        // Dividido: se escribe el total pagado y se recupera el reparto (al duplicar, sin los pagos)
        const registro = divisionDe(origen);
        if (registro && estado.tipo === 'gasto') {
            estado.importe = String(registro.total).replace('.', ',');
            estado.division = { personas: registro.personas, nombres: [...registro.nombres] };
            if (indiceEditando !== null) estado.pagos = registro.pagos.map(p => (p ? { ...p } : null));
        }
        if (indiceEditando !== null && origen.fecha) estado.fecha = origen.fecha; // al duplicar, hoy
    } else {
        if (opciones.apartado && apartadoPorId(opciones.apartado)) { estado.apartado = opciones.apartado; paraTocado = true; }
        estado.repetir = !!opciones.repetir;
    }
    if (!estado.categoria) estado.categoria = categoriasPorUso(estado.tipo)[0] || '';
    instantanea = instantaneaDe(estado);
    if (opciones.repetir) instantanea = instantaneaDe({ ...estado, repetir: false });
    pantalla.classList.remove('escribiendo');
    const deLaApp = conTecladoDeLaApp();
    pantalla.classList.toggle('teclado-app', deLaApp);
    campo().readOnly = deLaApp;
    campo().tabIndex = deLaApp ? -1 : 0;
    // El formulario está siempre montado (invisible): se coloca arriba antes de mostrarlo
    $('mf-desplazable').scrollTop = 0;
    const cerrada = ventana.classList.contains('oculto');
    const enfocar = opciones.enfocar && !deLaApp && indiceEditando === null && !document.documentElement.classList.contains('con-guia');
    // El foco, nada más mostrarlo: así el navegador solo tiene que medir el formulario (que ya estaba medido) y no
    // la página entera tras repintarlo. Todo pasa en el mismo toque, así que no llega a verse el contenido anterior.
    if (enfocar && cerrada) {
        ventana.classList.remove('oculto');
        campo().focus({ preventScroll: true });
    }
    pintarTodo();
    if (cerrada) ayudas.abrirModal(ventana);
    if (enfocar && document.activeElement !== campo()) campo().focus({ preventScroll: true });
}

// Si cambian las categorías o los apartados con el formulario abierto (p. ej. desde "Editar y ordenar")
export function refrescarFormularioMovimiento() {
    if (!estado || ventana.classList.contains('oculto')) return;
    if (estado.apartado && !apartadoPorId(estado.apartado)) estado.apartado = '';
    if (!obtenerCategorias(estado.tipo).includes(estado.categoria)) { estado.categoria = categoriasPorUso(estado.tipo)[0] || ''; estado.subcategoria = ''; }
    filaCategorias = [];
    pintarPara();
    pintarCategorias();
    pintarOpciones();
    pintarGuardar();
    if (!$('modal-mf-categorias').classList.contains('oculto')) pintarPanelCategorias();
}

// --- CONEXIONES ---

export function iniciarFormularioMovimiento(funcionesAyuda) {
    ayudas = funcionesAyuda;

    $('btn-cerrar-formulario').addEventListener('click', () => cerrar(false));
    pantalla.querySelectorAll('[data-tipo]').forEach(boton => boton.addEventListener('click', () => cambiarTipo(boton.getAttribute('data-tipo'))));

    // Importe con el teclado del móvil
    campoImporte(campo(), bruto => { estado.importe = bruto; pintarImporte(); });
    // Al tocar fuera del importe (categorías, opciones…) se cierra el teclado del móvil. Después del toque, no al
    // empezar: si se cerrara antes, la pantalla se movería bajo el dedo y el toque caería en otro sitio.
    // "Guardar y añadir otro" deja el foco en el importe para seguir escribiendo.
    pantalla.addEventListener('click', e => {
        if (e.target.closest('input, textarea, .mf-importe, #btn-guardar-otro')) return;
        cerrarTecladoMovil(pantalla);
    });
    // Con el teclado de la app, tocar el importe no abre el del móvil
    $('mf-importe').addEventListener('click', e => { if (conTecladoDeLaApp()) e.preventDefault(); });

    // Teclado propio
    const teclado = $('mf-teclado');
    let pulsacionLarga = null;
    let borradoTodo = false;
    teclado.addEventListener('click', e => {
        const tecla = e.target.closest('[data-tecla]');
        if (!tecla) return;
        if (borradoTodo) { borradoTodo = false; return; }
        pulsarTecla(tecla.getAttribute('data-tecla'));
    });
    // Mantener pulsado ⌫ borra todo el importe
    const empezarBorrado = e => {
        if (!e.target.closest('[data-tecla="borrar"]')) return;
        clearTimeout(pulsacionLarga);
        pulsacionLarga = setTimeout(() => {
            borradoTodo = true;
            estado.importe = '';
            vibrar(20);
            pintarImporte();
        }, 550);
    };
    const pararBorrado = () => clearTimeout(pulsacionLarga);
    teclado.addEventListener('pointerdown', empezarBorrado);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => teclado.addEventListener(ev, pararBorrado));
    teclado.addEventListener('contextmenu', e => e.preventDefault());

    // Con teclado físico (ordenador): cifras, coma, borrar e Intro
    ventana.addEventListener('keydown', e => {
        if (ventana.classList.contains('oculto') || e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
        if (/^\d$/.test(e.key)) pulsarTecla(e.key);
        else if (e.key === ',' || e.key === '.') pulsarTecla(',');
        else if (e.key === 'Backspace') pulsarTecla('borrar');
        else if (e.key === 'Enter' && e.target.closest('.mf-teclado, .mf') && !e.target.closest('button')) guardarFormulario();
        else return;
        e.preventDefault();
    });

    // Concepto y sugerencias
    const concepto = $('mf-concepto');
    concepto.addEventListener('input', () => { estado.concepto = concepto.value; pintarSugerencias(); });
    concepto.addEventListener('focus', pintarSugerencias);
    concepto.addEventListener('change', () => aplicarConcepto(false));
    concepto.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); concepto.blur(); } });
    // pointerdown en la sugerencia: se elige antes de que el campo pierda el foco y desaparezcan
    $('mf-sugerencias').addEventListener('pointerdown', e => { if (e.target.closest('[data-sugerencia]')) e.preventDefault(); });
    $('mf-sugerencias').addEventListener('click', e => {
        const boton = e.target.closest('[data-sugerencia]');
        if (!boton) return;
        estado.concepto = boton.getAttribute('data-sugerencia');
        concepto.value = estado.concepto;
        aplicarConcepto(true);
        concepto.blur();
    });
    // Mientras se escribe con el teclado del móvil (concepto, nota) se esconde el teclado numérico
    pantalla.addEventListener('focusin', e => {
        if (e.target.matches('#mf-concepto, #mf-nota, .mf-sub-campo')) pantalla.classList.add('escribiendo');
    });
    pantalla.addEventListener('focusout', e => {
        if (!e.target.matches('#mf-concepto, #mf-nota, .mf-sub-campo')) return;
        setTimeout(() => {
            if (!document.activeElement || !document.activeElement.matches('#mf-concepto, #mf-nota, .mf-sub-campo')) pantalla.classList.remove('escribiendo');
            pintarSugerencias();
        }, 0);
    });

    $('mf-division').addEventListener('click', abrirDivision);
    $('mf-para-opciones').addEventListener('click', e => {
        if (e.target.closest('[data-dividir]')) return abrirDivision();
        const boton = e.target.closest('[data-para]');
        if (!boton) return;
        estado.apartado = boton.getAttribute('data-para');
        paraTocado = true;
        pintarPara();
        pintarGuardar();
    });

    $('mf-categorias').addEventListener('click', e => {
        if (e.target.closest('#mf-todas')) return abrirPanelCategorias();
        const boton = e.target.closest('[data-categoria]');
        if (boton) elegirCategoria(boton.getAttribute('data-categoria'));
    });

    $('mf-subcategorias').addEventListener('click', e => {
        const nueva = e.target.closest('[data-nueva-subcategoria]');
        if (nueva) return nuevaSubcategoria(nueva);
        const boton = e.target.closest('[data-subcategoria]');
        if (!boton) return;
        const valor = boton.getAttribute('data-subcategoria');
        estado.subcategoria = estado.subcategoria === valor ? '' : valor; // volver a tocar la desmarca
        pintarSubcategorias();
    });

    // Opciones
    $('mf-op-cuenta').addEventListener('click', abrirPanelCuenta);
    $('mf-op-fecha').addEventListener('click', abrirPanelFecha);
    $('mf-op-repetir').addEventListener('click', () => { estado.repetir = !estado.repetir; vibrar(); pintarOpciones(); });
    $('mf-op-nota').addEventListener('click', () => {
        estado.notaAbierta = !estado.notaAbierta;
        pintarOpciones();
        if (estado.notaAbierta) $('mf-nota').focus();
    });
    $('mf-nota').addEventListener('input', () => { estado.nota = $('mf-nota').value; pintarOpciones(); });

    $('btn-guardar-gasto').addEventListener('click', () => guardarFormulario(false));
    $('btn-guardar-otro').addEventListener('click', () => guardarFormulario(true));
    $('mf-eliminar').addEventListener('click', eliminar);
    $('mf-duplicar').addEventListener('click', duplicar);

    // Cuenta creada desde "Crear una cuenta": queda elegida si vale para el tipo
    document.addEventListener('app:cuenta-creada', e => {
        if (!estado || ventana.classList.contains('oculto')) return;
        const cuenta = cuentas().find(c => c.id === e.detail.id);
        if (cuenta && valeParaTipo(cuenta, estado.tipo)) { estado.cuentaId = cuenta.id; pintarOpciones(); }
    });

    // Panel de cuenta (vuelve tras "Crear una cuenta": con la nueva ya en la lista y elegida)
    $('modal-mf-cuenta').addEventListener('ventana:vuelve', () => { if (estado) pintarPanelCuenta(); });
    $('mf-lista-cuentas').addEventListener('click', e => {
        if (e.target.closest('[data-crear-cuenta]')) {
            // La ventana de cuenta de Resumen se abre encima del formulario, con la opción de este tipo puesta
            ayudas.cerrarModal($('modal-mf-cuenta'));
            document.dispatchEvent(new CustomEvent('app:crear-cuenta', { detail: { tipo: estado.tipo } }));
            return;
        }
        const pago = e.target.closest('[data-objetivo-pago]');
        if (pago) {
            const objetivo = objetivos().find(o => o.id === pago.getAttribute('data-objetivo-pago'));
            if (objetivo) { estado.objetivoId = objetivo.id; estado.cuentaId = objetivo.cuentaId; }
            pintarOpciones();
            ayudas.cerrarModal($('modal-mf-cuenta'));
            return;
        }
        const fila = e.target.closest('[data-cuenta]');
        if (!fila) return;
        estado.cuentaId = fila.getAttribute('data-cuenta');
        estado.objetivoId = '';
        pintarOpciones();
        ayudas.cerrarModal($('modal-mf-cuenta'));
    });

    // Panel de fecha
    $('mf-lista-fechas').addEventListener('click', e => {
        const fila = e.target.closest('[data-fecha]');
        if (!fila) return;
        estado.fecha = fila.getAttribute('data-fecha');
        pintarOpciones();
        ayudas.cerrarModal($('modal-mf-fecha'));
    });
    const nativa = $('mf-fecha-nativa');
    $('mf-otra-fecha').addEventListener('click', () => {
        abrirCalendario(nativa);
    });
    nativa.addEventListener('change', () => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(nativa.value)) return;
        estado.fecha = nativa.value;
        pintarOpciones();
        ayudas.cerrarModal($('modal-mf-fecha'));
    });

    // Panel de todas las categorías
    $('mf-rejilla-categorias').addEventListener('click', e => {
        if (e.target.closest('[data-nueva-categoria]')) {
            const tipo = estado.tipo;
            pedirCategoriaNueva(tipo).then(nueva => {
                if (!nueva || estado.tipo !== tipo) return;
                elegirCategoria(asegurarCategoria(tipo, nueva.nombre));
                ayudas.cerrarModal($('modal-mf-categorias'));
            });
            return;
        }
        const boton = e.target.closest('[data-categoria]');
        if (!boton) return;
        elegirCategoria(boton.getAttribute('data-categoria'));
        ayudas.cerrarModal($('modal-mf-categorias'));
    });
    $('mf-editar-categorias').addEventListener('click', () => {
        ayudas.cerrarModal($('modal-mf-categorias'));
        abrirConfiguracion();
    });

    // Cerrar los paneles con su X o tocando fuera
    ['modal-mf-cuenta', 'modal-mf-fecha', 'modal-mf-categorias'].forEach(id => {
        const panel = $(id);
        panel.querySelector('.btn-cerrar').addEventListener('click', () => ayudas.cerrarModal(panel));
        panel.addEventListener('click', e => { if (e.target === panel) ayudas.cerrarModal(panel); });
    });
}
