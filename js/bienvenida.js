// Bienvenida: unas pantallas cortas que se pasan deslizando (como las pestañas), con puntos abajo,
// "Siguiente" y "Saltar"; la última tiene "Empezar".
//
// Sale sola solo la primera vez que se abre la app: el script de la cabecera de index.html pone la
// clase "primera-vez" si aún no había nada guardado (quien ya la usaba y actualiza no la ve). Si hay
// PIN, espera a que se desbloquee. Se puede volver a ver en Ajustes > Cómo funciona la app.
//
// Es una ventana más (abrirModal/cerrarModal), así que el gesto de atrás también la cierra.

import { TRANSICION_DESLIZAR, completaDeslizamiento } from './utils.js?v=61';

const $ = id => document.getElementById(id);
const pantalla = $('pantalla-bienvenida');
const ventana = $('bienvenida-ventana');
const pista = $('bienvenida-pista');
const puntos = [...$('bienvenida-puntos').children];
const botonSiguiente = $('bienvenida-siguiente');
const botonSaltar = $('bienvenida-saltar');
const TOTAL = pista.children.length;

let actual = 0;
let ayudas = {}; // abrirModal, cerrarModal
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
    botonSiguiente.textContent = ultima ? 'Empezar' : 'Siguiente';
    botonSaltar.classList.toggle('invisible', ultima);
    const titulo = pista.children[actual].querySelector('h2');
    if (titulo) { titulo.id = titulo.id || `bienvenida-titulo-${actual + 1}`; pantalla.setAttribute('aria-labelledby', titulo.id); }
}

export function abrirBienvenida() {
    try { localStorage.setItem('bienvenidaVista', '1'); } catch (error) { /* sin acceso */ }
    irA(0, false);
    ayudas.abrirModal(pantalla);
    botonSiguiente.focus({ preventScroll: true });
}

function cerrarBienvenida() {
    ayudas.cerrarModal(pantalla);
}

// --- DESLIZAR CON EL DEDO (o el ratón) ---
// Igual que al cambiar de pestaña: la pantalla sigue al dedo, con resistencia en la primera y la
// última, y al soltar pasa a la siguiente si se ha deslizado un tercio o con un gesto rápido.

ventana.addEventListener('pointerdown', e => {
    if (arrastre || (e.pointerType === 'mouse' && e.button !== 0)) return;
    arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY, tiempo: Date.now(), horizontal: null, dx: 0 };
});

ventana.addEventListener('pointermove', e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const dx = e.clientX - arrastre.x;
    const dy = e.clientY - arrastre.y;
    if (arrastre.horizontal === null) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        arrastre.horizontal = Math.abs(dx) > Math.abs(dy) * 1.2;
        if (!arrastre.horizontal) { arrastre = null; return; } // es scroll vertical dentro de la pantalla
        try { ventana.setPointerCapture(e.pointerId); } catch (error) { /* ya soltado */ }
    }
    const hayAlLado = dx < 0 ? actual < TOTAL - 1 : actual > 0;
    arrastre.dx = hayAlLado ? dx : dx / 4; // sin pantalla al lado, resistencia
    colocar(arrastre.dx, false);
    if (e.cancelable) e.preventDefault();
});

function soltar(e) {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const { horizontal, dx, tiempo } = arrastre;
    arrastre = null;
    if (!horizontal) return;
    const sentido = dx < 0 ? 1 : -1;
    const destino = actual + sentido;
    if (destino >= 0 && destino < TOTAL && completaDeslizamiento(dx, Date.now() - tiempo, ventana.clientWidth)) irA(destino);
    else colocar(0);
}
ventana.addEventListener('pointerup', soltar);
ventana.addEventListener('pointercancel', soltar);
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
        if (actual < TOTAL - 1) irA(actual + 1); else cerrarBienvenida();
    });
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
