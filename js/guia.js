// Tutoriales guiados sobre la pantalla de verdad y pistas de la primera vez.
//
// Un tutorial (tutoriales.js) va paso a paso: lleva a la pestaña o pantalla, oscurece todo menos un hueco
// redondeado alrededor de un elemento y enseña una burbuja con el título, una o dos frases, "Atrás",
// "Siguiente"/"Terminar", "Saltar" y "2 de 6". La burbuja va debajo o encima del hueco según el sitio que haya
// y nunca se sale de la pantalla. Al terminar o saltar, la app vuelve a donde estaba.
//
// Nada de lo que pase durante un tutorial se guarda (guia-ejemplo.js):
//  - Con los datos de la persona, la capa se pone sin recargar. Si al terminar la app ha intentado guardar algo
//    más que la pestaña o la vista (p. ej. se ha deslizado y eliminado un movimiento), se recarga para volver a
//    lo guardado.
//  - Sin datos suficientes, se recarga con datos de ejemplo, que nunca se escriben ni van en la copia, y al
//    terminar se recarga con los de verdad.
//
// Lo visto (tutoriales y pistas) se guarda en 'tutorialesVistos' y 'pistasVistas'; 'mostrarPistas' = '0' las
// apaga. Son preferencias: viajan en la copia de seguridad (CLAVES_APP en datos.js).

import { CLAVES_APP, leerDato } from './datos.js?v=96';
import { periodoActual, rangoPeriodo } from './periodos.js?v=96';
import { obtenerMovimientos } from './gastos.js?v=96';
import { obtenerDatosGrupos } from './grupos.js?v=96';
import { obtenerInversiones } from './inversiones.js?v=96';
import { obtenerDatosDivididos } from './divididos.js?v=96';
import { abrirApartadoAjustes, apartadoAjustes } from './ajustes.js?v=96';
import { TUTORIALES, tutorialPorId, datosDeEjemplo } from './tutoriales.js?v=96';

const $ = id => document.getElementById(id);
const SECCIONES = ['resumen', 'gastos', 'inversiones', 'archivos', 'ajustes'];
const CLAVES_DE_PANTALLA = ['seccionActiva', 'vistaGastos']; // se devuelven a su sitio sin recargar
const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let ayudas = {}; // cambiarSeccion, abrirFormularioGasto, cerrarModal, mostrarToast, recargarApp
let tour = null; // { t, paso, volver, ejemplo, abiertasAntes }
let temporizadores = [];

// --- LO VISTO ---

function leerLista(clave) {
    try { const l = JSON.parse(localStorage.getItem(clave) || '[]'); return Array.isArray(l) ? l.map(String) : []; } catch (error) { return []; }
}
function anadirALista(clave, id) {
    const lista = leerLista(clave);
    if (lista.includes(id)) return;
    lista.push(id);
    try { localStorage.setItem(clave, JSON.stringify(lista)); } catch (error) { /* sin espacio */ }
}
export const tutorialVisto = id => leerLista('tutorialesVistos').includes(id);
const pistasActivas = () => { try { return localStorage.getItem('mostrarPistas') !== '0'; } catch (error) { return true; } };

// --- LO QUE HAY EN LA APP (para saber si hacen falta datos de ejemplo) ---

function datosDeLaApp() {
    const lista = v => (Array.isArray(v) ? v : []);
    const rango = rangoPeriodo(periodoActual());
    const enPeriodo = m => m && rango && m.fecha >= rango.inicio && m.fecha <= rango.fin;
    const movimientos = lista(obtenerMovimientos()).filter(enPeriodo);
    const divididos = lista((obtenerDatosDivididos() || {}).lista);
    const pendiente = $('inv-pendiente');
    return {
        movimientosPeriodo: movimientos.length,
        gastosPeriodo: movimientos.filter(m => m.tipo === 'gasto' && !m.apartado).length,
        cuentas: lista(leerDato('cuentas')).length,
        objetivos: lista(leerDato('objetivos')).length,
        combinadas: lista((obtenerDatosGrupos() || {}).combinadas).length,
        inversiones: lista(obtenerInversiones()).length,
        pendiente: !!pendiente && !pendiente.classList.contains('oculto'),
        teDeben: divididos.some(d => lista(d.pagos).some(p => !p))
    };
}

// --- DÓNDE ESTÁ LA APP (para volver al terminar) ---

const seccionActual = () => SECCIONES.find(s => !$(`seccion-${s}`).classList.contains('oculto')) || 'gastos';
const vistaActual = () => { const b = document.querySelector('#selector-vista-gastos .activo'); return b ? b.getAttribute('data-vista') : 'grupos'; };
const ventanasAbiertas = () => [...document.querySelectorAll('.modal-overlay:not(.oculto)')];

function dondeEstamos() {
    const seccion = seccionActual();
    return { seccion, apartado: seccion === 'ajustes' ? apartadoAjustes() : null, vista: vistaActual(), scroll: Math.round(window.scrollY) };
}

function volverA(sitio) {
    if (!sitio) return;
    if (sitio.vista && vistaActual() !== sitio.vista) {
        const boton = document.querySelector(`#selector-vista-gastos [data-vista="${sitio.vista}"]`);
        if (boton) boton.click();
    }
    if (SECCIONES.includes(sitio.seccion) && seccionActual() !== sitio.seccion) ayudas.cambiarSeccion(sitio.seccion);
    if (sitio.seccion === 'ajustes' && sitio.apartado) abrirApartadoAjustes(sitio.apartado);
    requestAnimationFrame(() => window.scrollTo(0, sitio.scroll || 0));
}

// Recarga pedida por un tutorial: con PIN, no se vuelve a pedir (guia-ejemplo.js)
function recargar() {
    try { sessionStorage.setItem('guiaSinBloqueo', String(Date.now())); } catch (error) { /* sin acceso */ }
    ayudas.recargarApp();
}

// Al cerrar una ventana, la app quita su entrada del historial (un "atrás" que llega un momento después). Abrir
// un apartado de Ajustes antes de que llegue haría que ese atrás lo cerrara: se espera a que llegue.
let ventanaCerradaHasta = 0;
function trasElHistorial(funcion) {
    const falta = ventanaCerradaHasta - Date.now();
    if (falta <= 0) return funcion();
    let hecho = false;
    const una = () => { if (hecho) return; hecho = true; window.removeEventListener('popstate', alVolver); funcion(); };
    const alVolver = () => setTimeout(una, 0);
    window.addEventListener('popstate', alVolver);
    setTimeout(una, falta);
}

// --- AYUDANTES DE LOS PASOS (tutoriales.js) ---

const h = {
    seccion(s) { if (seccionActual() !== s) ayudas.cambiarSeccion(s); },
    sinVentanas() {
        ventanasAbiertas().forEach(v => {
            if (tour && tour.abiertasAntes.includes(v)) return;
            ayudas.cerrarModal(v);
            ventanaCerradaHasta = Date.now() + 500;
        });
    },
    formulario(tipo) {
        if ($('contenedor-formulario').classList.contains('oculto')) { h.sinVentanas(); ayudas.abrirFormularioGasto({}); }
        const boton = document.querySelector(`.mf-tipo [data-tipo="${tipo}"]`);
        if (boton && !boton.classList.contains('activo')) boton.click();
    },
    vista(v) {
        const boton = document.querySelector(`#selector-vista-gastos [data-vista="${v}"]`);
        if (boton && !boton.classList.contains('activo')) boton.click();
    },
    apartado(a) { h.seccion('ajustes'); trasElHistorial(() => { if (tour) abrirApartadoAjustes(a); }); },
    editarPrimero() {
        if (!$('contenedor-formulario').classList.contains('oculto')) return;
        const fila = document.querySelector('#lista-gastos .g-mov-fila');
        if (fila) fila.click();
    },
    ventana(id, selectorBoton) {
        if (!$(id).classList.contains('oculto')) return;
        const boton = document.querySelector(selectorBoton);
        if (boton) boton.click();
    }
};

// --- LA CAPA DEL TUTORIAL ---

let capa, velos, hueco, tapa, burbuja;

function crearCapa() {
    capa = document.createElement('div');
    capa.id = 'guia';
    capa.className = 'guia oculto';
    capa.innerHTML = `
        <div class="guia-velo"></div><div class="guia-velo"></div><div class="guia-velo"></div><div class="guia-velo"></div>
        <div class="guia-hueco" aria-hidden="true"></div>
        <div class="guia-tapa"></div>
        <div class="guia-burbuja" id="guia-burbuja" role="dialog" aria-modal="true" aria-labelledby="guia-titulo" aria-describedby="guia-texto">
            <div class="guia-burbuja-arriba">
                <span id="guia-contador" class="guia-contador"></span>
                <button type="button" id="guia-saltar" class="guia-saltar">Saltar</button>
            </div>
            <h2 id="guia-titulo" class="guia-titulo"></h2>
            <p id="guia-texto" class="guia-texto"></p>
            <p id="guia-ejemplo" class="guia-ejemplo oculto">Datos de ejemplo: no se guardan</p>
            <div class="guia-botones">
                <button type="button" id="guia-atras" class="guia-atras">Atrás</button>
                <button type="button" id="guia-siguiente" class="guia-siguiente">Siguiente</button>
            </div>
        </div>`;
    document.body.appendChild(capa);
    velos = [...capa.querySelectorAll('.guia-velo')];
    hueco = capa.querySelector('.guia-hueco');
    tapa = capa.querySelector('.guia-tapa');
    burbuja = $('guia-burbuja');
    // Lo que se toca en la capa no llega a la app (deslizar de pestaña, cerrar ventanas…)
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'mousedown'].forEach(tipo =>
        capa.addEventListener(tipo, e => e.stopPropagation()));
    $('guia-siguiente').addEventListener('click', () => irA(tour.paso + 1));
    $('guia-atras').addEventListener('click', () => irA(tour.paso - 1));
    $('guia-saltar').addEventListener('click', () => terminar(false));
    capa.addEventListener('keydown', e => { if (e.key === 'Escape') terminar(false); });
}

function caja(el, x, y, w, h2) {
    el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.width = `${Math.max(0, w)}px`; el.style.height = `${Math.max(0, h2)}px`;
}

function elementoDelPaso(paso) {
    if (!paso.el) return null;
    const el = typeof paso.el === 'function' ? paso.el() : document.querySelector(paso.el);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? el : null;
}

// Pone el hueco y la burbuja donde toca
function colocar() {
    if (!tour) return;
    const paso = tour.t.pasos[tour.paso];
    const ancho = window.innerWidth, alto = window.innerHeight;
    const el = elementoDelPaso(paso);
    // El elemento destacado lleva una marca (también para comprobar en las pruebas que el hueco está en su sitio)
    document.querySelectorAll('[data-guia-destacado]').forEach(e => { if (e !== el) e.removeAttribute('data-guia-destacado'); });
    if (el) el.setAttribute('data-guia-destacado', '');
    let r = null;
    if (el) {
        const b = el.getBoundingClientRect();
        const x1 = Math.max(4, b.left - 6), y1 = Math.max(4, b.top - 6);
        const x2 = Math.min(ancho - 4, b.right + 6), y2 = Math.min(alto - 4, b.bottom + 6);
        if (x2 - x1 >= 8 && y2 - y1 >= 8) r = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    }
    capa.classList.toggle('sin-hueco', !r);
    if (r) {
        caja(hueco, r.x, r.y, r.w, r.h);
        caja(velos[0], 0, 0, ancho, r.y);
        caja(velos[1], 0, r.y + r.h, ancho, alto - r.y - r.h);
        caja(velos[2], 0, r.y, r.x, r.h);
        caja(velos[3], r.x + r.w, r.y, ancho - r.x - r.w, r.h);
        caja(tapa, r.x, r.y, r.w, r.h);
    } else {
        caja(hueco, ancho / 2, alto / 2, 0, 0);
        caja(velos[0], 0, 0, ancho, alto);
        [1, 2, 3].forEach(i => caja(velos[i], 0, 0, 0, 0));
        caja(tapa, 0, 0, 0, 0);
    }
    tapa.classList.toggle('oculto', !!paso.accion && !!r);
    // La burbuja: debajo si cabe, si no encima; si no cabe en ningún lado, abajo del todo
    const margen = 12;
    const anchoBurbuja = Math.min(ancho - 2 * margen, 400);
    burbuja.style.width = `${anchoBurbuja}px`;
    burbuja.style.left = `${Math.round((ancho - anchoBurbuja) / 2)}px`;
    const altoBurbuja = burbuja.offsetHeight;
    let arriba, lado;
    if (!r) { arriba = (alto - altoBurbuja) / 2; lado = 'centro'; }
    else if (alto - (r.y + r.h) >= altoBurbuja + 2 * margen) { arriba = r.y + r.h + margen; lado = 'debajo'; }
    else if (r.y >= altoBurbuja + 2 * margen) { arriba = r.y - margen - altoBurbuja; lado = 'encima'; }
    else { arriba = alto - altoBurbuja - margen; lado = 'tapando'; }
    arriba = Math.max(margen, Math.min(alto - altoBurbuja - margen, arriba));
    burbuja.style.top = `${Math.round(arriba)}px`;
    burbuja.setAttribute('data-lado', lado);
}

function programar(funcion, ms) {
    temporizadores.push(setTimeout(funcion, ms));
}
function cancelarProgramados() {
    temporizadores.forEach(clearTimeout);
    temporizadores = [];
}

function irA(indice) {
    if (!tour) return;
    const pasos = tour.t.pasos;
    if (indice >= pasos.length) return terminar(true);
    tour.paso = Math.max(0, indice);
    const paso = pasos[tour.paso];
    cancelarProgramados();
    try { if (paso.antes) paso.antes(h); } catch (error) { console.error('Error en el paso del tutorial:', error); }
    $('guia-contador').textContent = `${tour.paso + 1} de ${pasos.length}`;
    $('guia-titulo').textContent = paso.titulo;
    $('guia-texto').textContent = paso.texto;
    $('guia-atras').classList.toggle('invisible', tour.paso === 0);
    $('guia-siguiente').textContent = tour.paso === pasos.length - 1 ? 'Terminar' : 'Siguiente';
    // Que el elemento se vea (dentro de su pantalla o ventana) y, cuando la pantalla haya terminado de moverse, el hueco
    const centrar = () => {
        const el = elementoDelPaso(paso);
        if (el) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        colocar();
    };
    colocar();
    const espera = sinMovimiento() ? [30, 120] : [60, 320, 650];
    espera.forEach(ms => programar(centrar, ms));
    $('guia-siguiente').focus({ preventScroll: true });
}

// Un paso con acción: tocar el elemento hace lo suyo en la app y pasa al siguiente
document.addEventListener('click', e => {
    if (!tour || (capa && capa.contains(e.target))) return;
    const paso = tour.t.pasos[tour.paso];
    if (!paso.accion) return;
    const el = elementoDelPaso(paso);
    if (el && el.contains(e.target)) { const siguiente = tour.paso + 1; setTimeout(() => { if (tour && tour.paso === siguiente - 1) irA(siguiente); }, 80); }
}, true);

function alMoverse() {
    if (tour) requestAnimationFrame(colocar);
}
window.addEventListener('resize', alMoverse);
window.addEventListener('scroll', alMoverse, { capture: true, passive: true });

export function tutorialEnCurso() {
    return !!tour;
}

// Empieza un tutorial desde donde esté la app. Si hacen falta datos de ejemplo, recarga con ellos.
export function empezarTutorial(id, volver = null) {
    const t = tutorialPorId(id);
    if (!t || tour) return;
    ocultarPista();
    const sitio = volver || dondeEstamos();
    const capaGuia = window.capaGuia;
    if (!capaGuia) return;
    if (!capaGuia.activa() && t.necesita && !t.necesita(datosDeLaApp())) {
        const valores = datosDeEjemplo();
        const migracion = localStorage.getItem('migracionApartados');
        if (migracion !== null) valores.migracionApartados = migracion;
        try {
            sessionStorage.setItem('guiaEjemplo', JSON.stringify({ valores, ocultas: Object.keys(CLAVES_APP).filter(c => CLAVES_APP[c] === 'dato') }));
            sessionStorage.setItem('guiaPendiente', JSON.stringify({ id, volver: sitio }));
        } catch (error) { return; }
        recargar();
        return;
    }
    const ejemplo = capaGuia.conEjemplo();
    if (!capaGuia.activa()) capaGuia.activar({});
    tour = { t, paso: 0, volver: sitio, ejemplo, abiertasAntes: ventanasAbiertas() };
    if (!capa) crearCapa();
    $('guia-ejemplo').classList.toggle('oculto', !ejemplo);
    capa.classList.remove('oculto');
    document.documentElement.classList.add('con-guia');
    irA(0);
}

function terminar(completo) {
    if (!tour) return;
    const { t, volver, ejemplo } = tour;
    if (completo) anadirALista('tutorialesVistos', t.id);
    cancelarProgramados();
    h.sinVentanas();
    tour = null;
    capa.classList.add('oculto');
    document.querySelectorAll('[data-guia-destacado]').forEach(e => e.removeAttribute('data-guia-destacado'));
    document.documentElement.classList.remove('con-guia');
    if (ejemplo) {
        try {
            sessionStorage.removeItem('guiaEjemplo');
            sessionStorage.setItem('guiaVolver', JSON.stringify(volver));
        } catch (error) { /* sin acceso */ }
        recargar();
        return;
    }
    const escritas = window.capaGuia.desactivar();
    if (escritas.some(c => !CLAVES_DE_PANTALLA.includes(c))) {
        try { sessionStorage.setItem('guiaVolver', JSON.stringify(volver)); } catch (error) { /* sin acceso */ }
        recargar();
        return;
    }
    trasElHistorial(() => volverA(volver));
    pintarListaTutoriales();
    if (completo) ayudas.mostrarToast(`Tutorial terminado: ${t.titulo}`);
}

// --- AJUSTES > CÓMO FUNCIONA ---

const ICONO_VISTO = '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>';

export function pintarListaTutoriales() {
    const lista = $('lista-tutoriales');
    if (!lista) return;
    const vistos = leerLista('tutorialesVistos');
    lista.innerHTML = TUTORIALES.map(t => {
        const visto = vistos.includes(t.id);
        return `<button type="button" class="tutorial-fila" data-tutorial="${t.id}" aria-label="${t.titulo}${visto ? '. Visto' : ''}">
            <span class="total-icono ${t.color}" aria-hidden="true">${t.icono}</span>
            <span class="tutorial-texto"><b>${t.titulo}</b><small>${t.linea}</small></span>
            <span class="tutorial-visto${visto ? '' : ' invisible'}" aria-hidden="true">${ICONO_VISTO}</span>
        </button>`;
    }).join('');
    const check = $('check-mostrar-pistas');
    if (check) check.checked = pistasActivas();
}

// --- PISTAS DE LA PRIMERA VEZ ---

// en: la pestaña donde sale (si se pide desde otra, p. ej. al pintarse una pestaña oculta al arrancar, no sale ni
// se marca como vista: saldrá cuando se pinte en la suya)
const PISTAS = {
    deslizar: { texto: 'Desliza un movimiento hacia la izquierda para duplicarlo, editarlo o eliminarlo.', tutorial: 'deslizar', en: 'gastos' },
    combinada: { texto: 'Tu combinada ya está en Gastos: desde su menú (⋯) puedes ponerla ancha. También sale en el Resumen.', tutorial: 'combinadas' },
    tarjetas: { texto: 'Mantén pulsada una tarjeta y arrástrala para moverla. Si no la mueves, sale su menú: límite, tamaño…', tutorial: 'grupos', en: 'gastos' },
    dividir: { texto: 'Lo que te deben sale en el Resumen, en «Te deben». Apunta cada pago cuando te lo devuelvan.', tutorial: 'dividir' },
    objetivo: { texto: 'Tu objetivo está dentro de su cuenta. Para pagar algo con él, elige el objetivo al poner la cuenta del gasto.', tutorial: 'objetivos', en: 'resumen' },
    previsto: { texto: 'Esto es lo previsto: tus recurrentes y lo apuntado con fecha futura. No cuenta en tus saldos ni en el periodo actual hasta que llega su día.', tutorial: 'previstos' },
    patrimonio: { texto: 'Toca el patrimonio para ver cómo ha cambiado mes a mes.', tutorial: 'patrimonio', en: 'resumen' },
    pendiente: { texto: 'Toca el aviso para decir en qué has invertido ese dinero. Lo importado del bróker también se puede vincular.', tutorial: 'inversiones', en: 'inversiones' },
    reparto: { texto: 'Toca un bloque del reparto para ir a ese activo en la lista (los más pequeños van juntos en «Otros»). Toca su fila para cambiar su nombre, ISIN o color.', tutorial: 'inversiones', en: 'inversiones' }
};
let pista = null; // elemento
let pistaActual = null;
let pistaPendiente = null;
let idPendiente = null; // la que espera a salir con pistaPendiente

function crearPista() {
    pista = document.createElement('div');
    pista.id = 'pista';
    pista.className = 'pista oculto';
    pista.setAttribute('role', 'status');
    pista.innerHTML = `<p class="pista-texto"><b>¿Sabías que…?</b> <span id="pista-texto"></span></p>
        <div class="pista-botones">
            <button type="button" id="pista-ver" class="pista-ver">Ver tutorial</button>
            <button type="button" id="pista-cerrar" class="pista-cerrar" aria-label="Cerrar la pista"><svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>`;
    document.body.appendChild(pista);
    $('pista-cerrar').addEventListener('click', ocultarPista);
    $('pista-ver').addEventListener('click', () => {
        const id = PISTAS[pistaActual] && PISTAS[pistaActual].tutorial;
        ocultarPista();
        if (id) empezarTutorial(id);
    });
}

// La pista es una tarjeta dentro del propio contenido y NUNCA lo mueve:
//  - La de la Lista (deslizar) se pinta a la vez que la Lista, al principio de ella.
//  - Las demás van al final del contenido de la pantalla (lo de encima no se mueve) y solo salen cuando no hay
//    ningún toque en curso y hace al menos 1,5 s que no se toca la pantalla.
//  - Al cerrarse (su botón, tocar fuera o a los 8 s) deja de verse pero conserva su hueco; el hueco se recoge al
//    cambiar de pestaña o de vista, cuando la pantalla se vuelve a pintar entera (y nunca con un toque en curso).
const tactil = { tocando: 0, ultimo: 0 };
document.addEventListener('pointerdown', e => {
    tactil.tocando++; tactil.ultimo = Date.now();
    if (pistaActual && pista && !pista.contains(e.target)) quitarPistaVisible(); // tocar fuera: no bloquea el toque
}, true);
const soltarToque = () => { tactil.tocando = Math.max(0, tactil.tocando - 1); tactil.ultimo = Date.now(); };
document.addEventListener('pointerup', soltarToque, true);
document.addEventListener('pointercancel', soltarToque, true);
const enCalma = () => tactil.tocando === 0 && Date.now() - tactil.ultimo >= 1500;

// Quita la que se ve; su hueco se queda (sin verse) hasta que se recoja
let pistaCierre = null;
function quitarPistaVisible() {
    clearTimeout(pistaCierre);
    if (pista) { pista.classList.add('pista-cerrada'); pista.setAttribute('aria-hidden', 'true'); pista.inert = true; }
    pistaActual = null;
}

// Recoge el hueco: solo al pintarse de nuevo la pantalla (cambio de pestaña o de vista), sin toques en curso
function recogerPista() {
    if (!pista || pistaActual || pista.parentElement === document.body) return;
    if (tactil.tocando) return setTimeout(recogerPista, 200);
    pista.classList.add('oculto');
    document.body.appendChild(pista);
}

function ocultarPista() {
    clearTimeout(pistaPendiente);
    pistaPendiente = null;
    quitarPistaVisible();
}

// Pedidas desde otra pestaña: salen cuando se abre la suya (con el toque o deslizando entre pestañas)
const enEspera = new Set();
function revisarEspera() {
    const seccion = seccionActual();
    [...enEspera].forEach(id => {
        if (PISTAS[id].en !== seccion) return;
        enEspera.delete(id);
        document.dispatchEvent(new CustomEvent('app:pista', { detail: { id, retraso: 1200 } }));
    });
}
function vigilarSecciones() {
    const observador = new MutationObserver(revisarEspera);
    SECCIONES.forEach(s => { const el = $(`seccion-${s}`); if (el) observador.observe(el, { attributes: true, attributeFilter: ['class'] }); });
    setTimeout(revisarEspera, 0); // la pestaña de inicio ya se ve
}

function puedeSalir(id) {
    const datos = PISTAS[id];
    if (!datos || tour || (window.capaGuia && window.capaGuia.activa()) || !pistasActivas()) return false;
    if (leerLista('pistasVistas').includes(id) || tutorialVisto(datos.tutorial)) return false;
    if (datos.en && datos.en !== seccionActual()) { if (id !== 'deslizar') enEspera.add(id); return false; }
    return !document.documentElement.classList.contains('bloqueada') && !ventanasAbiertas().length; // ya saldrá otra vez
}

// ancla: el elemento delante del que va (si no, al final de la pantalla)
function ponerPista(id, ancla = null) {
    if (!pista) crearPista();
    if (pista.parentElement !== document.body && !pistaActual) { pista.classList.add('oculto'); document.body.appendChild(pista); }
    anadirALista('pistasVistas', id);
    pistaActual = id;
    $('pista-texto').textContent = PISTAS[id].texto;
    pista.classList.remove('oculto', 'pista-cerrada');
    pista.removeAttribute('aria-hidden');
    pista.inert = false;
    if (ancla) ancla.insertAdjacentElement('beforebegin', pista);
    else $(`seccion-${seccionActual()}`).appendChild(pista);
    clearTimeout(pistaCierre);
    pistaCierre = setTimeout(quitarPistaVisible, 8000); // se va sola
}

export function mostrarPista(id) {
    if (!puedeSalir(id)) return;
    if (id === 'deslizar') {
        const lista = $('lista-gastos');
        if (lista && !lista.closest('.oculto')) ponerPista(id, lista); // se pinta con la Lista
        return;
    }
    const seccion = seccionActual();
    const intentar = () => {
        pistaPendiente = null;
        if (pistaActual || seccionActual() !== seccion || !puedeSalir(id)) return;
        if (!enCalma()) { pistaPendiente = setTimeout(intentar, 250); return; }
        ponerPista(id);
    };
    intentar();
}

document.addEventListener('app:pista', e => {
    const { id, retraso = 0 } = e.detail || {};
    if (!PISTAS[id] || leerLista('pistasVistas').includes(id)) return;
    // De otra pestaña: espera a que se abra la suya, sin quitar el sitio a la de esta (la de la Lista, no: se pinta con ella)
    if (PISTAS[id].en && PISTAS[id].en !== seccionActual()) { if (id !== 'deslizar') enEspera.add(id); return; }
    // La que esperaba era de otra pestaña (p. ej. pedida al arrancar, antes de mostrarse la de inicio): cede su sitio
    if (pistaPendiente && idPendiente && PISTAS[idPendiente].en && PISTAS[idPendiente].en !== seccionActual()) {
        clearTimeout(pistaPendiente);
        pistaPendiente = null;
        if (idPendiente !== 'deslizar') enEspera.add(idPendiente);
    }
    if (pistaActual || pistaPendiente) return;
    if (id === 'deslizar') return mostrarPista(id); // a la vez que la Lista, sin retraso
    idPendiente = id;
    pistaPendiente = setTimeout(() => { pistaPendiente = null; mostrarPista(id); }, retraso);
});

// --- ARRANQUE ---

export function iniciarGuia(funciones) {
    ayudas = funciones;
    vigilarSecciones();
    pintarListaTutoriales();
    $('lista-tutoriales').addEventListener('click', e => {
        const fila = e.target.closest('[data-tutorial]');
        if (fila) empezarTutorial(fila.getAttribute('data-tutorial'));
    });
    $('check-mostrar-pistas').addEventListener('change', e => {
        try { if (e.target.checked) localStorage.removeItem('mostrarPistas'); else localStorage.setItem('mostrarPistas', '0'); } catch (error) { /* sin acceso */ }
        if (!e.target.checked) ocultarPista();
        ayudas.mostrarToast(e.target.checked ? 'Se mostrarán las pistas' : 'No se mostrarán más pistas');
    });
    $('btn-reiniciar-pistas').addEventListener('click', () => {
        try { localStorage.removeItem('tutorialesVistos'); localStorage.removeItem('pistasVistas'); } catch (error) { /* sin acceso */ }
        pintarListaTutoriales();
        ayudas.mostrarToast('Pistas y tutoriales reiniciados');
    });
    // Al cambiar de pestaña la pista se va (ya se ha visto)
    // Antes de que la pestaña o la vista se pinten (fase de captura): la nueva pista, si la hay, se pinta con ellas
    // (la que estaba esperando a salir era de la pantalla anterior: ya no sale)
    const alRepintar = e => { if (e.target.closest('.nav-item, [data-vista]')) { clearTimeout(pistaPendiente); pistaPendiente = null; quitarPistaVisible(); recogerPista(); } };
    document.querySelector('.barra-navegacion').addEventListener('click', alRepintar, true);
    $('selector-vista-gastos').addEventListener('click', alRepintar, true);

    // Vuelta de una recarga de un tutorial: empezar el que estaba pedido o volver a donde se estaba
    let pendiente = null, volver = null;
    try {
        pendiente = JSON.parse(sessionStorage.getItem('guiaPendiente') || 'null');
        volver = JSON.parse(sessionStorage.getItem('guiaVolver') || 'null');
        sessionStorage.removeItem('guiaPendiente');
        sessionStorage.removeItem('guiaVolver');
    } catch (error) { /* sin acceso */ }
    if (pendiente && window.capaGuia && window.capaGuia.activa()) setTimeout(() => empezarTutorial(pendiente.id, pendiente.volver), 250);
    else {
        // Datos de ejemplo sin tutorial (p. ej. se ha recargado a mano a medias): fuera
        if (window.capaGuia && window.capaGuia.conEjemplo()) {
            try { sessionStorage.removeItem('guiaEjemplo'); } catch (error) { /* sin acceso */ }
            sessionStorage.setItem('guiaVolver', JSON.stringify(volver || dondeEstamos()));
            recargar();
            return;
        }
        if (volver) setTimeout(() => volverA(volver), 50);
    }
}
