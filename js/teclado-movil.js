// Con el teclado del móvil abierto, las ventanas ocupan solo la parte que se ve (encima del teclado), así el botón
// Guardar queda siempre a la vista justo encima del teclado y lo de arriba se desplaza si no cabe.
//
// En iPhone (y en Android desde Chrome 108) el teclado no encoge la página: solo la parte visible (visualViewport).
// Mientras está abierto se ponen en <html> la clase "teclado-abierto" y las variables --vv-alto (alto visible) y
// --vv-arriba (cuánto se ha movido la parte visible); el CSS coloca con ellas las ventanas. Al cerrarse se quitan.
// Al cerrar el teclado con una ventana abierta, la página de detrás vuelve a donde estaba (iOS la mueve para
// enseñar el campo y a veces la deja movida).

const MINIMO_TECLADO = 100; // px que tiene que tapar para considerarlo teclado (y no la barra del navegador)
const CAMPOS = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="hidden"]), textarea, select, [contenteditable="true"]';

let vv = null;
let scrollAntes = null; // dónde estaba la página al empezar a escribir con una ventana abierta

function actualizar() {
    if (!vv) return;
    const raiz = document.documentElement;
    const tapado = window.innerHeight - vv.height * (vv.scale || 1);
    const abierto = tapado > MINIMO_TECLADO && !!document.activeElement && document.activeElement.matches(CAMPOS);
    raiz.classList.toggle('teclado-abierto', abierto);
    if (abierto) {
        raiz.style.setProperty('--vv-alto', `${Math.round(vv.height)}px`);
        raiz.style.setProperty('--vv-arriba', `${Math.round(Math.max(0, vv.offsetTop))}px`);
    } else {
        raiz.style.removeProperty('--vv-alto');
        raiz.style.removeProperty('--vv-arriba');
    }
}

// Al terminar de escribir: si el teclado ya no está y había una ventana abierta, la página vuelve a su sitio
function alSalirDelCampo() {
    setTimeout(() => {
        const activo = document.activeElement;
        if (activo && activo.matches(CAMPOS)) return; // se ha pasado a otro campo: el teclado sigue
        actualizar();
        if (scrollAntes !== null && document.body.classList.contains('body-fijo') && Math.abs(window.scrollY - scrollAntes) > 1) {
            window.scrollTo(0, scrollAntes);
        }
        scrollAntes = null;
    }, 60);
}

export function iniciarTecladoMovil() {
    vv = window.visualViewport || null;
    if (vv) {
        vv.addEventListener('resize', actualizar);
        vv.addEventListener('scroll', actualizar);
    }
    document.addEventListener('focusin', e => {
        if (!e.target.matches || !e.target.matches(CAMPOS)) return;
        if (scrollAntes === null && (document.body.classList.contains('body-fijo') || e.target.closest('.modal-overlay'))) scrollAntes = window.scrollY;
        setTimeout(actualizar, 0);
    });
    document.addEventListener('focusout', e => {
        if (e.target.matches && e.target.matches(CAMPOS)) alSalirDelCampo();
    });
}

// Cierra el teclado del móvil (quita el foco del campo en el que se escribe, si es de ese contenedor)
export function cerrarTecladoMovil(contenedor = document) {
    const activo = document.activeElement;
    if (activo && activo !== document.body && activo.matches(CAMPOS) && contenedor.contains(activo)) activo.blur();
}
