// Botón / gesto de atrás del móvil con ventanas abiertas: cierra la ventana de arriba en vez de salir de la app.
//
// Mientras haya alguna ventana abierta hay UNA entrada en el historial. Atrás la quita: se cierra la ventana
// de arriba y, si debajo queda otra, se vuelve a poner. Si la ventana se cierra de otra forma (X, tocar fuera,
// deslizar hacia abajo, guardar), la entrada se quita sola cuando ya no queda ninguna ventana abierta.
// main.js avisa desde abrirModal y cerrarModal.

const pila = [];            // ventanas abiertas, la de arriba al final
let entradaPuesta = false;  // ¿hay una entrada nuestra en el historial?
const cerradasPorAtras = new Set(); // su entrada ya la ha quitado atrás (pueden tardar en cerrarse por la animación)
let quitando = false;       // history.back() pedido y aún sin llegar
let recargando = false;     // la app se está volviendo a abrir: no se toca el historial
let cerrar = null;          // cerrarModal de main.js
let conCierreAnimado = accion => accion();

function ponerEntrada() {
    // Se conserva el estado de debajo (p. ej. el apartado de Ajustes abierto) y se marca como ventana
    history.pushState({ ...(history.state || {}), ventana: true }, '');
    entradaPuesta = true;
}

export function alAbrirVentana(modal) {
    cerradasPorAtras.delete(modal);
    const indice = pila.indexOf(modal);
    if (indice !== -1) pila.splice(indice, 1);
    pila.push(modal);
    if (!entradaPuesta && !quitando) ponerEntrada(); // si se está quitando, se pone al terminar
}

export function alCerrarVentana(modal) {
    const indice = pila.indexOf(modal);
    if (indice !== -1) pila.splice(indice, 1);
    if (cerradasPorAtras.delete(modal)) return;
    // Un instante después: si se cierra una ventana y se abre otra seguida, la entrada se conserva
    setTimeout(() => {
        if (recargando || pila.length || !entradaPuesta) return;
        entradaPuesta = false;
        quitando = true;
        history.back();
    }, 0);
}

// Cierra la ventana igual que su X (algunas hacen algo más al cerrarse), bajándola con animación.
// Las ventanas con data-pide-confirmar (formulario de movimiento) pueden preguntar antes y quedarse abiertas.
function cerrarVentanaDeArriba() {
    const ventana = pila.pop();
    cerradasPorAtras.add(ventana);
    const boton = ventana.querySelector('.btn-cerrar');
    conCierreAnimado(() => {
        if (boton) boton.click(); else cerrar(ventana);
        if (ventana.classList.contains('oculto') || ventana.classList.contains('cerrando')) return;
        if (ventana.hasAttribute('data-pide-confirmar')) {
            // Ha dicho que no: sigue abierta y atrás la vuelve a cerrar
            cerradasPorAtras.delete(ventana);
            pila.push(ventana);
            return;
        }
        cerrar(ventana);
    });
}

window.addEventListener('popstate', () => {
    if (quitando) {
        // Ha terminado de quitarse la entrada; si mientras tanto se abrió otra ventana, se pone de nuevo
        quitando = false;
        if (recargando) return location.reload();
        if (pila.length) ponerEntrada();
        return;
    }
    // Solo cuando atrás quita nuestra entrada
    if (!entradaPuesta || (history.state && history.state.ventana)) return;
    entradaPuesta = false;
    if (!pila.length) return;
    // Con la pantalla del PIN puesta, atrás no cierra nada por detrás
    if (document.documentElement.classList.contains('bloqueada')) return ponerEntrada();
    cerrarVentanaDeArriba();
    if (pila.length && !entradaPuesta) ponerEntrada(); // queda otra debajo (o la X abrió otra)
});

// Vuelve a abrir la app. Un history.back() justo después cancelaría la recarga (p. ej. al cerrarse la ventana de
// la contraseña al restaurar una copia cifrada): mientras se recarga no se quita la entrada, y si ya se estaba
// quitando, se recarga al terminar.
export function recargarApp() {
    recargando = true;
    if (!quitando) return location.reload();
    setTimeout(() => location.reload(), 1000); // por si atrás no llega a terminar
}

export function iniciarHistorialVentanas(funciones) {
    cerrar = funciones.cerrarModal;
    conCierreAnimado = funciones.conCierreAnimado;
    // Si la app se recarga sobre una entrada de ventana, ya no hay ventana que cerrar
    if (history.state && history.state.ventana) {
        const { ventana, ...resto } = history.state;
        history.replaceState(Object.keys(resto).length ? resto : null, '');
    }
}
