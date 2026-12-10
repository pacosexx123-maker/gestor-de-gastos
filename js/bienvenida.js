// Bienvenida: cuatro pantallas cortas que se pasan deslizando (como las pestañas), con puntos abajo,
// "Siguiente" y "Saltar". La última termina con "Empezar a configurar" (la configuración inicial guiada,
// configuracion-inicial.js) o "Ir a la app"; si la app ya tiene datos (p. ej. tras restaurar una copia), solo
// con "Ir a la app".
//
// Sale sola solo la primera vez que se abre la app: el script de la cabecera de index.html pone la
// clase "primera-vez" si aún no había nada guardado (quien ya la usaba y actualiza no la ve). Si hay
// PIN, espera a que se desbloquee. Se puede volver a ver en Ajustes > Cómo funciona la app.
//
// Es una ventana más (abrirModal/cerrarModal), así que el gesto de atrás también la cierra.

import { TRANSICION_DESLIZAR, completaDeslizamiento } from './utils.js?v=94';

const $ = id => document.getElementById(id);
const pantalla = $('pantalla-bienvenida');
const ventana = $('bienvenida-ventana');
const pista = $('bienvenida-pista');
const puntos = [...$('bienvenida-puntos').children];
const botonSiguiente = $('bienvenida-siguiente');
const botonSaltar = $('bienvenida-saltar');
const botonIrApp = $('bienvenida-ir-app');
const TOTAL = pista.children.length;

let actual = 0;
let ayudas = {}; // abrirModal, cerrarModal, appConDatos, abrirConfiguracionInicial
let ofrecerConfiguracion = false;
let arrastre = null; // { id, x, y, tiempo, horizontal, dx }

const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function colocar(dx = 0, animar = true) {
    pista.style.transition = animar && !sinMovimiento() ? TRANSICION_DESLIZAR : 'none';
    pista.style.transform = `translateX(calc(${-actual * 100}% + ${dx}px))`;
}

function irA(indice, animar = true) {
    actual = Math.max(0, Math.min(TOTAL - 1, indice));
    colocar(0, animar);
    const ultima = actual === TOTAL - 1;
    puntos.forEach((punto, i) => {
        if (i === actual) punto.setAttribute('aria-current', 'step'); else punto.removeAttribute('aria-current');
    });
    [...pista.children].forEach((diapositiva, i) => {
        diapositiva.setAttribute('aria-hidden', String(i !== actual));
        diapositiva.inert = i !== actual; // que el lector de pantalla y el tabulador no entren en las de al lado
        if (i === actual) diapositiva.scrollTop = 0;
    });
    botonSiguiente.textContent = !ultima ? 'Siguiente' : ofrecerConfiguracion ? 'Empezar a configurar' : 'Ir a la app';
    botonIrApp.classList.toggle('oculto', !(ultima && ofrecerConfiguracion));
    botonSaltar.classList.toggle('invisible', ultima);
    const titulo = pista.children[actual].querySelector('h2');
    if (titulo) { titulo.id = titulo.id || `bienvenida-titulo-${actual + 1}`; pantalla.setAttribute('aria-labelledby', titulo.id); }
}

export function abrirBienvenida() {
    try { localStorage.setItem('bienvenidaVista', '1'); } catch (error) { /* sin acceso */ }
    ofrecerConfiguracion = !ayudas.appConDatos();
    irA(0, false);
    ayudas.abrirModal(pantalla);
    botonSiguiente.focus({ preventScroll: true });
}

function cerrarBienvenida() {
    ayudas.cerrarModal(pantalla);
}

// En otra tarea: así, al cerrar la configuración no se vuelve a la bienvenida
function empezarConfiguracion() {
    cerrarBienvenida();
    setTimeout(() => ayudas.abrirConfiguracionInicial(), 0);
}

// --- DESLIZAR CON EL DEDO (o el ratón) ---
// Igual que al cambiar de pestaña: la pantalla sigue al dedo, con resistencia en la primera y la
// última, y al soltar pasa a la siguiente si se ha deslizado un tercio o con un gesto rápido.

// Con el dedo, eventos táctiles (como el cambio de pestaña de main.js: el navegador no los corta al empezar
// a moverse); con el ratón, eventos de puntero.
function empezar(id, x, y) {
    if (arrastre) return;
    arrastre = { id, x, y, tiempo: Date.now(), horizontal: null, dx: 0 };
}

// Devuelve true si el gesto es de esta pantalla (para no dejar que la página se desplace)
function mover(id, x, y) {
    if (!arrastre || id !== arrastre.id) return false;
    const dx = x - arrastre.x;
    const dy = y - arrastre.y;
    if (arrastre.horizontal === null) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return false;
        arrastre.horizontal = Math.abs(dx) > Math.abs(dy) * 1.2;
        if (!arrastre.horizontal) { arrastre = null; return false; } // es scroll vertical dentro de la pantalla
    }
    const hayAlLado = dx < 0 ? actual < TOTAL - 1 : actual > 0;
    arrastre.dx = hayAlLado ? dx : dx / 4; // sin pantalla al lado, resistencia
    colocar(arrastre.dx, false);
    return true;
}

function soltar(id) {
    if (!arrastre || id !== arrastre.id) return;
    const { horizontal, dx, tiempo } = arrastre;
    arrastre = null;
    if (!horizontal) return;
    const sentido = dx < 0 ? 1 : -1;
    const destino = actual + sentido;
    if (destino >= 0 && destino < TOTAL && completaDeslizamiento(dx, Date.now() - tiempo, ventana.clientWidth)) irA(destino);
    else colocar(0);
}

const toqueDe = (e, id) => [...e.changedTouches].find(t => t.identifier === id);
ventana.addEventListener('touchstart', e => {
    // El borde izquierdo queda libre para el gesto de "atrás" de Safari
    if (e.touches.length === 1 && e.touches[0].clientX >= 20) empezar(`t${e.touches[0].identifier}`, e.touches[0].clientX, e.touches[0].clientY);
}, { passive: true });
ventana.addEventListener('touchmove', e => {
    if (!arrastre || !String(arrastre.id).startsWith('t')) return;
    const t = toqueDe(e, Number(arrastre.id.slice(1)));
    if (t && mover(arrastre.id, t.clientX, t.clientY) && e.cancelable) e.preventDefault();
}, { passive: false });
ventana.addEventListener('touchend', e => {
    if (arrastre && String(arrastre.id).startsWith('t') && toqueDe(e, Number(arrastre.id.slice(1)))) soltar(arrastre.id);
});
ventana.addEventListener('touchcancel', () => { if (arrastre && String(arrastre.id).startsWith('t')) { arrastre = null; colocar(0); } });

ventana.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    empezar(e.pointerId, e.clientX, e.clientY);
});
ventana.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    if (mover(e.pointerId, e.clientX, e.clientY)) {
        try { ventana.setPointerCapture(e.pointerId); } catch (error) { /* ya soltado */ }
        e.preventDefault();
    }
});
ventana.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') soltar(e.pointerId); });
ventana.addEventListener('pointercancel', e => { if (e.pointerType === 'mouse') soltar(e.pointerId); });
// Tras arrastrar con el ratón no se selecciona texto ni se arrastran imágenes
ventana.addEventListener('dragstart', e => e.preventDefault());

// --- PRIMERA VEZ ---

function mostrarSiEsLaPrimeraVez() {
    const raiz = document.documentElement;
    if (!raiz.classList.contains('primera-vez')) return;
    raiz.classList.remove('primera-vez');
    try { if (localStorage.getItem('bienvenidaVista')) return; } catch (error) { return; }
    if (!raiz.classList.contains('bloqueada')) return abrirBienvenida();
    // Con PIN: después de desbloquear
    const observador = new MutationObserver(() => {
        if (raiz.classList.contains('bloqueada')) return;
        observador.disconnect();
        abrirBienvenida();
    });
    observador.observe(raiz, { attributes: true, attributeFilter: ['class'] });
}

export function iniciarBienvenida(funciones) {
    ayudas = funciones;
    botonSiguiente.addEventListener('click', () => {
        if (actual < TOTAL - 1) irA(actual + 1);
        else if (ofrecerConfiguracion) empezarConfiguracion();
        else cerrarBienvenida();
    });
    botonIrApp.addEventListener('click', cerrarBienvenida);
    botonSaltar.addEventListener('click', cerrarBienvenida);
    puntos.forEach((punto, i) => punto.addEventListener('click', () => irA(i)));
    pantalla.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') irA(actual + 1);
        else if (e.key === 'ArrowLeft') irA(actual - 1);
        else if (e.key === 'Escape') cerrarBienvenida();
    });
    $('btn-ver-bienvenida').addEventListener('click', abrirBienvenida);
    irA(0, false);
    mostrarSiEsLaPrimeraVez();
}
