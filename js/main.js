// Arranque de la app: navegación entre pestañas, avisos, ventanas, importar datos
// y conexión entre los módulos.

import { formatoFechaES, TRANSICION_DESLIZAR, DURACION_DESLIZAR, completaDeslizamiento } from './utils.js?v=92';
import { CLAVES_APP, clavesParaCopia, versionDatos } from './datos.js?v=92';
import { iniciarExportaciones, registrarExportacion } from './exportaciones.js?v=92';
import { iniciarExportarExcel, renderizarExportarExcel } from './exportar-excel.js?v=92';
import { marcarPestana, moverBarra, animarBarra } from './barra-navegacion.js?v=92';
import {
    iniciarInversiones, abrirFormularioInversion, obtenerInversiones, reemplazarInversiones,
    anadirInversiones, obtenerHistoricoValor, reemplazarHistoricoValor, renderizarInversiones
} from './inversiones.js?v=92';
import { iniciarImportacionOrdenes, importarOrdenesDesdeArchivo, leerFilasArchivo, sonOrdenesDeBroker } from './importar-ordenes.js?v=92';
import { iniciarRepasoInversiones, CLAVE_IMPORTAR } from './repaso-inversiones.js?v=92';
import { iniciarImportacionBanco, importarBancoDesdeFilas } from './importar-banco.js?v=92';
import { obtenerReglas, reemplazarReglas } from './reglas.js?v=92';
import { iniciarCopiaSeguridad, esCopiaCifrada, pedirContrasenaYDescifrar } from './copia-seguridad.js?v=92';
import { obtenerCarteras, reemplazarCarteras } from './carteras.js?v=92';
import { obtenerValoraciones, reemplazarValoraciones } from './valoraciones.js?v=92';
import { iniciarAjustes, renderizarAjustes, quitarAlTerminar, aplicarTema, aplicarPaleta, paletaDePreferencias, volverAlMenuAjustes } from './ajustes.js?v=92';
import {
    iniciarGastos, abrirFormularioGasto, obtenerMovimientos, reemplazarMovimientos, anadirMovimientos, quitarMovimientosPorId, guardarYPintarMovimientos,
    renombrarCategoriaEnMovimientos, quitarApartadoDeMovimientos,
    obtenerPresupuestos, reemplazarPresupuestos, renderizarGastos, mostrarGastos, apartadoEnVista
} from './gastos.js?v=92';
import { iniciarConfiguracion, obtenerConfiguracion, reemplazarConfiguracion } from './configuracion.js?v=92';
import { refrescarFormularioMovimiento } from './formulario-movimiento.js?v=92';
import { iniciarRecurrentes, obtenerRecurrentes, reemplazarRecurrentes, renderizarRecurrentes } from './recurrentes.js?v=92';
import { iniciarResumen, renderizarResumen, obtenerDatosResumen, reemplazarDatosResumen, anadirAportaciones, saldoCuenta, quitarTarjetaCuenta } from './resumen.js?v=92';
import { iniciarBloqueo } from './bloqueo.js?v=92';
import { iniciarHistorialVentanas, alAbrirVentana, alCerrarVentana, recargarApp } from './historial-ventanas.js?v=92';
import { iniciarBienvenida } from './bienvenida.js?v=92';
import { iniciarConfiguracionInicial, abrirConfiguracionInicial, appConDatos } from './configuracion-inicial.js?v=92';
import { iniciarGuia } from './guia.js?v=92';
import { iniciarCalendario } from './calendario.js?v=92';
import { iniciarTecladoMovil } from './teclado-movil.js?v=92';
import { iniciarIphone } from './iphone.js?v=92';
import { iniciarGrupos, obtenerDatosGrupos, reemplazarGrupos, renderizarPantallaGrupos, comprobarAvisosGrupos } from './grupos.js?v=92';
import { iniciarCombinadas } from './combinadas.js?v=92';
import { iniciarTarjetasGastos } from './tarjetas-gastos.js?v=92';
import { iniciarTraspasos, obtenerTraspasos, reemplazarTraspasos } from './traspasos.js?v=92';
import { iniciarDivididos, obtenerDatosDivididos, reemplazarDivididos, olvidarCobrados, pintarAjustesDivididos } from './divididos.js?v=92';
import { obtenerCategorias } from './configuracion.js?v=92';
import { iniciarPendienteInversion, refrescarPendiente } from './pendiente-inversion.js?v=92';
import { recargarAjustesPeriodo } from './periodos.js?v=92';
import { iniciarVinculos } from './vinculos-inversion.js?v=92';

// --- AVISOS (con opción de deshacer) ---

const toast = document.getElementById('toast-notificacion');
let temporizadorToast = null;

// opciones: { deshacer: función, accion: texto del botón (sin él, "… Pulsa para deshacer"),
//            arriba: true para mostrarlo arriba (p. ej. sobre el formulario de movimiento), duracion: ms }
let toastVisibleHasta = 0;
let colaToast = Promise.resolve();

function mostrarToast(mensaje, opciones = {}) {
    // cola: espera a que se vaya el aviso que se está viendo (p. ej. el aviso del 80 % tras "Gasto guardado")
    if (opciones.cola) {
        const { cola, ...resto } = opciones;
        colaToast = colaToast.then(() => new Promise(listo => {
            setTimeout(() => { mostrarToast(mensaje, resto); listo(); }, Math.max(0, toastVisibleHasta - Date.now()) + 350);
        }));
        return;
    }
    clearTimeout(temporizadorToast);
    toast.querySelector('.toast-texto').textContent = opciones.deshacer ? (opciones.accion ? `${mensaje} ` : `${mensaje}. Pulsa para `) : mensaje;
    const boton = toast.querySelector('.toast-accion');
    boton.textContent = opciones.accion || 'deshacer';
    boton.classList.toggle('oculto', !opciones.deshacer);
    boton.onclick = opciones.deshacer ? () => {
        opciones.deshacer();
        toast.classList.remove('mostrar');
        mostrarToast('Deshecho', { arriba: opciones.arriba });
    } : null;
    toast.classList.toggle('toast-arriba', !!opciones.arriba);
    toast.classList.add('mostrar');
    const duracion = opciones.duracion || (opciones.deshacer ? 6000 : 2500);
    toastVisibleHasta = Date.now() + duracion;
    temporizadorToast = setTimeout(() => toast.classList.remove('mostrar'), duracion);
}

// --- ALMACENAMIENTO LLENO ---

let ultimoAvisoLleno = 0;

window.addEventListener('almacen-lleno', () => {
    if (Date.now() - ultimoAvisoLleno < 10000) return; // una sola vez por cada acción
    ultimoAvisoLleno = Date.now();
    alert('No se ha podido guardar el último cambio porque el almacenamiento de la app está lleno.\n\nHaz ahora una copia de seguridad desde Ajustes para no perderlo.');
});

// --- VENTANAS ---

const DURACION_CIERRE = 200; // la ventana baja y el fondo se desvanece (.modal-overlay.cerrando en el CSS)
const cierresPendientes = new Map(); // ventana -> temporizador de la animación de cierre
let cierreAnimado = false; // true mientras se atiende un toque del usuario o el botón de atrás

// --- PILA DE NAVEGACIÓN ---
// Una ventana que se cierra para abrir otra en el mismo momento (p. ej. la cuenta → editar uno de sus
// movimientos) no se cierra: se queda debajo tal cual (con su scroll) y vuelve al cerrarse la de encima,
// sea con la X, con atrás, con "Cancelar" o al guardar. Al volver recibe el evento 'ventana:vuelve' para
// repintar lo que haya cambiado. Las ventanas con data-sin-vuelta (menús de acciones) no vuelven.
let cerradaAhora = null;          // ventana cerrada por la app en esta misma tarea
const ventanaDeDebajo = new Map(); // ventana → la que vuelve al cerrarla

function marcarCerradaAhora(modal) {
    if (modal.hasAttribute('data-sin-vuelta')) return;
    cerradaAhora = modal;
    setTimeout(() => { if (cerradaAhora === modal) cerradaAhora = null; }, 0);
}

function dejarDebajo(modal) {
    if (cierresPendientes.has(modal)) {
        quitarAnimacionCierre(modal);
        alCerrarVentana(modal); // atrás ya no la cierra a ella, sino a la de encima
    }
    modal.classList.remove('oculto');
    modal.classList.add('en-pila');
    modal.inert = true;
}

function volverAVentana(modal) {
    if (!modal.classList.contains('en-pila')) return;
    modal.classList.remove('en-pila');
    modal.inert = false;
    alAbrirVentana(modal);
    modal.dispatchEvent(new CustomEvent('ventana:vuelve'));
}

// Al cerrarse del todo una ventana: vuelve la de debajo (si no ha pasado a quedarse ella misma debajo de otra)
function alTerminarDeCerrar(modal) {
    const debajo = ventanaDeDebajo.get(modal);
    if (!debajo) return;
    const volver = () => {
        if (modal.classList.contains('en-pila') || !modal.classList.contains('oculto')) return; // sigue en la pila
        ventanaDeDebajo.delete(modal);
        volverAVentana(debajo);
    };
    if (cerradaAhora === modal) setTimeout(volver, 0); else volver();
}

// Cierra también las de debajo (p. ej. al restaurar una copia o cambiar de pestaña desde una ventana)
function vaciarPila() {
    document.querySelectorAll('.modal-overlay.en-pila').forEach(m => { m.classList.remove('en-pila'); m.inert = false; m.classList.add('oculto'); });
    ventanaDeDebajo.clear();
}

function abrirModal(modal) {
    if (modal.classList.contains('en-pila')) {
        // Se abre de nuevo una que estaba debajo: deja de estarlo
        modal.classList.remove('en-pila');
        modal.inert = false;
        ventanaDeDebajo.forEach((debajo, encima) => { if (debajo === modal) ventanaDeDebajo.delete(encima); });
    }
    if (cerradaAhora && cerradaAhora !== modal && !cerradaAhora.classList.contains('en-pila')) {
        const debajo = cerradaAhora;
        cerradaAhora = null;
        dejarDebajo(debajo);
        ventanaDeDebajo.set(modal, debajo);
    }
    if (cierresPendientes.has(modal)) quitarAnimacionCierre(modal); // se vuelve a abrir mientras bajaba
    modal.classList.remove('oculto');
    document.body.classList.add('body-fijo');
    alAbrirVentana(modal); // atrás del móvil cierra la ventana
}

function quitarAnimacionCierre(modal) {
    clearTimeout(cierresPendientes.get(modal));
    cierresPendientes.delete(modal);
    modal.classList.remove('cerrando');
    const contenido = modal.querySelector('.modal-contenido');
    if (contenido) { contenido.style.transform = ''; contenido.style.transition = ''; }
}

function cerrarModalAlInstante(modal) {
    modal.classList.add('oculto');
    if (document.querySelectorAll('.modal-overlay:not(.oculto)').length === 0) document.body.classList.remove('body-fijo');
    alCerrarVentana(modal);
    alTerminarDeCerrar(modal);
}

// Cierra bajando la ventana (como al deslizarla hacia abajo) mientras el fondo se desvanece.
// Empieza desde donde esté la ventana, así que también sirve al soltarla tras arrastrarla.
function cerrarModalAnimado(modal) {
    if (modal.classList.contains('oculto') || cierresPendientes.has(modal)) return; // ya cerrada o cerrándose
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return cerrarModalAlInstante(modal);
    modal.classList.add('cerrando');
    cierresPendientes.set(modal, setTimeout(() => {
        quitarAnimacionCierre(modal);
        cerrarModalAlInstante(modal);
    }, DURACION_CIERRE));
}

// Lo que cierran los módulos (X, tocar fuera, guardar...). Si lo ha pedido el usuario con un toque o con
// atrás, baja animada; los cierres internos de la app (p. ej. pasar de una ventana a otra) son al instante.
function cerrarModal(modal) {
    if (!modal.classList.contains('oculto') && !cierresPendientes.has(modal)) marcarCerradaAhora(modal);
    if (cierreAnimado) cerrarModalAnimado(modal);
    else if (!cierresPendientes.has(modal)) cerrarModalAlInstante(modal);
}

// Ejecuta algo que cierra una ventana, con la animación de bajada
function conCierreAnimado(accion) {
    const antes = cierreAnimado;
    cierreAnimado = true;
    try { accion(); } finally { cierreAnimado = antes; }
}

// Un toque (no un clic hecho desde el código) cierra con animación lo que cierre mientras se atiende
window.addEventListener('click', (e) => {
    if (!e.isTrusted && e.detail === 0) return;
    cierreAnimado = true;
    setTimeout(() => { cierreAnimado = false; }, 0);
}, true);

// --- NAVEGACIÓN ENTRE PESTAÑAS ---

const SECCIONES = ['resumen', 'gastos', 'inversiones', 'archivos', 'ajustes'];
// Pantalla al abrir: la elegida en Ajustes o, por defecto, la última que se usó
const seccionInicio = localStorage.getItem('seccionInicio');
const seccionGuardada = SECCIONES.includes(seccionInicio) ? seccionInicio : localStorage.getItem('seccionActiva');
let seccionActiva = SECCIONES.includes(seccionGuardada) ? seccionGuardada : 'gastos';

// opciones.sinAnimacion: al terminar de deslizar con el dedo (la pestaña ya ha entrado)
function cambiarSeccion(seccion, opciones = {}) {
    const anterior = seccionActiva;
    seccionActiva = seccion;
    vaciarPila();
    // "Te deben": los ya cobrados del todo se ven ("Todo cobrado ✓") hasta salir de Resumen
    if (anterior === 'resumen' && seccion !== 'resumen') intentar(() => { olvidarCobrados(); marcarResumenCambiado(); });
    guardarDespues('seccionActiva', seccion); // fuera del toque: no retrasa el cambio de pestaña
    // Arriba del todo antes de mostrar la pestaña nueva: así no hay que volver a colocar la página entera
    if (window.scrollY !== 0) window.scrollTo(0, 0);
    SECCIONES.forEach(s => document.getElementById(`seccion-${s}`).classList.toggle('oculto', s !== seccion));
    document.body.classList.toggle('en-resumen', seccion === 'resumen'); // Resumen tiene su propio fondo
    document.body.classList.toggle('en-gastos', seccion === 'gastos'); // Gastos, el mismo
    // Ajustes empieza siempre en su menú (al entrar, al volver a tocar la pestaña y al salir de ella)
    intentar(volverAlMenuAjustes);

    // La sección nueva entra desde el lado hacia el que se avanza
    if (anterior !== seccion && !opciones.sinAnimacion) {
        const elemento = document.getElementById(`seccion-${seccion}`);
        const clase = SECCIONES.indexOf(seccion) > SECCIONES.indexOf(anterior) ? 'entrar-derecha' : 'entrar-izquierda';
        // Estaba oculta: la animación empieza sola al mostrarla (sin forzar al navegador a medir la página)
        elemento.classList.remove('entrar-derecha', 'entrar-izquierda');
        elemento.classList.add(clase);
        quitarAlTerminar(elemento, clase); // si se queda, la animación se repite al volver a mostrar la pestaña (p. ej. al deslizar)
    }
    marcarPestana(seccion, anterior !== seccion && !opciones.sinAnimacion);

    // En Archivos y Ajustes no hay nada que añadir
    const btnFlotante = document.getElementById('btn-abrir-formulario');
    const sinFlotante = seccion === 'archivos' || seccion === 'ajustes';
    btnFlotante.classList.toggle('oculto', sinFlotante);
    document.querySelector('.barra-navegacion').classList.toggle('sin-flotante', sinFlotante);
    btnFlotante.title = seccion === 'inversiones' ? 'Nueva inversión' : 'Nuevo movimiento';
    document.getElementById('texto-btn-flotante').textContent = btnFlotante.title;
    // Solo se vuelve a pintar si algo ha cambiado desde la última vez (si al deslizar ya se pintó, no se repite)
    if (seccion === 'ajustes') intentar(pintarAjustesSiCambio);
    if (seccion === 'resumen') intentar(pintarResumenSiCambio);
    if (seccion === 'archivos') intentar(renderizarExportarExcel);
    if (seccion === 'inversiones') intentar(refrescarPendiente); // y la pista del dinero pendiente, la primera vez
}

// Resumen y Ajustes se pintan al entrar, pero solo si cambió algo desde la última vez: los datos guardados
// (versionDatos), el día, el modo discreto, el tema o la paleta.
const firmaPantallas = () => {
    const raiz = document.documentElement;
    return [versionDatos(), new Date().toDateString(), raiz.classList.contains('discreto'), raiz.getAttribute('data-theme'),
        raiz.getAttribute('data-paleta'), window.matchMedia('(prefers-color-scheme: dark)').matches].join('|');
};
let firmaResumen = '';
let firmaAjustes = '';
function marcarResumenCambiado() { firmaResumen = ''; }
function pintarResumenSiCambio() {
    const firma = firmaPantallas();
    if (firma === firmaResumen) return;
    renderizarResumen();
    firmaResumen = firmaPantallas();
}
function pintarAjustesSiCambio() {
    volverAlMenuAjustes();
    const firma = firmaPantallas();
    if (firma === firmaAjustes) return;
    renderizarAjustes();
    renderizarRecurrentes();
    firmaAjustes = firmaPantallas();
}

// Escrituras que no corren prisa (la pestaña activa): se hacen cuando ha terminado la animación
const escriturasPendientes = new Map();
let temporizadorEscrituras = null;
function escribirPendientes() {
    clearTimeout(temporizadorEscrituras);
    temporizadorEscrituras = null;
    escriturasPendientes.forEach((valor, clave) => { try { localStorage.setItem(clave, valor); } catch (error) { /* almacenamiento lleno */ } });
    escriturasPendientes.clear();
}
function guardarDespues(clave, valor) {
    escriturasPendientes.set(clave, valor);
    if (!temporizadorEscrituras) temporizadorEscrituras = setTimeout(escribirPendientes, 400);
}
// Si la app se cierra o pasa a segundo plano antes, se escribe ya
window.addEventListener('pagehide', escribirPendientes);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') escribirPendientes(); });

document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => cambiarSeccion(btn.getAttribute('data-seccion'))));

// --- GESTOS EN EL MÓVIL ---

// Deslizar hacia abajo una ventana para cerrarla (igual que la X)
let arrastreVentana = null;

document.addEventListener('touchstart', e => {
    arrastreVentana = null;
    const contenido = e.target.closest('.modal-overlay:not(.oculto) .modal-contenido');
    if (!contenido || e.touches.length !== 1 || contenido.scrollTop > 0) return;
    if (e.target.closest('input, select, textarea')) return;
    arrastreVentana = { contenido, inicioY: e.touches[0].clientY, desplazamiento: 0, tiempo: Date.now(), activo: false };
}, { passive: true });

document.addEventListener('touchmove', e => {
    if (!arrastreVentana) return;
    const dy = e.touches[0].clientY - arrastreVentana.inicioY;
    if (!arrastreVentana.activo) {
        // Solo hacia abajo con la ventana en su parte superior; hacia arriba es scroll normal
        if (dy < -4 || arrastreVentana.contenido.scrollTop > 0) { arrastreVentana = null; return; }
        if (dy < 8) return;
        arrastreVentana.activo = true;
        arrastreVentana.contenido.style.transition = 'none';
    }
    arrastreVentana.desplazamiento = Math.max(0, dy);
    arrastreVentana.contenido.style.transform = `translateY(${arrastreVentana.desplazamiento}px)`;
    if (e.cancelable) e.preventDefault();
}, { passive: false });

document.addEventListener('touchend', () => {
    if (!arrastreVentana || !arrastreVentana.activo) { arrastreVentana = null; return; }
    const { contenido, desplazamiento, tiempo } = arrastreVentana;
    arrastreVentana = null;
    const rapido = desplazamiento > 50 && Date.now() - tiempo < 300;
    if (desplazamiento > 110 || rapido) {
        // Baja desde donde se soltó, igual que al cerrar con la X o con atrás
        const ventana = contenido.closest('.modal-overlay');
        const botonCerrar = ventana.querySelector('.btn-cerrar');
        conCierreAnimado(() => { if (botonCerrar) botonCerrar.click(); else cerrarModal(ventana); });
        if (!cierresPendientes.has(ventana)) { contenido.style.transform = ''; contenido.style.transition = ''; }
    } else {
        contenido.style.transition = 'transform 0.2s ease';
        contenido.style.transform = '';
        setTimeout(() => { contenido.style.transition = ''; }, 200);
    }
});

// Deslizar hacia los lados para cambiar de pestaña, en cualquier sitio de la pantalla. La pantalla sigue al
// dedo y la pestaña de al lado entra a la vez (a mitad del gesto se ven las dos).
// El gesto se decide en los primeros 10 px: más horizontal que vertical es horizontal; si no, scroll normal.
// Excepciones (ver gestoHorizontalEsDeOtro): una fila con scroll horizontal que aún puede moverse hacia ese
// lado se mueve ella, y en una fila de movimiento deslizar a la izquierda (o con sus acciones abiertas)
// es para sus acciones. Con una ventana abierta no se cambia de pestaña.
//
// Mientras se arrastra, la pestaña que entra se pasa a una capa fija (.capa-deslizar) colocada al
// lado de la actual; al soltar se completa el cambio o se vuelve atrás, y la pestaña vuelve a su sitio.
let deslizar = null; // { x, y, tiempo, horizontal, sentido, dx, actual, destino, entrante, capa, interior, hueco, animando }

function sePuedeDeslizarDesde(objetivo) {
    if (document.body.classList.contains('body-fijo') || document.documentElement.classList.contains('bloqueada')) return false;
    if (document.documentElement.classList.contains('con-guia')) return false; // durante un tutorial
    // Escribiendo en un campo, o arrastrando el asa de un grupo para ordenarlo
    return !objetivo.closest('input, select, textarea, .grupo-asa');
}

// dx < 0: el dedo va hacia la izquierda. true si el gesto lo atiende otra cosa y no se cambia de pestaña.
function gestoHorizontalEsDeOtro(objetivo, dx) {
    // Fila de movimiento: a la izquierda abre sus acciones (filas-deslizables.js); a la derecha las cierra si están abiertas
    const mov = objetivo.closest('.mov');
    if (mov && (dx < 0 || mov.classList.contains('abierto'))) return true;
    // Fila con scroll horizontal (píldoras, apartados, tablas) que aún puede moverse hacia ese lado; en su tope, cambia de pestaña
    for (let e = objetivo; e && e !== document.body; e = e.parentElement) {
        if (e.scrollWidth <= e.clientWidth + 1) continue;
        const desbordamiento = getComputedStyle(e).overflowX;
        if (desbordamiento !== 'auto' && desbordamiento !== 'scroll') continue;
        const maximo = e.scrollWidth - e.clientWidth;
        if (dx < 0 ? e.scrollLeft < maximo - 1 : e.scrollLeft > 1) return true;
    }
    return false;
}

// Prepara la pestaña que entra (la siguiente si sentido = 1, la anterior si -1)
function prepararDeslizar(sentido) {
    deslizar.sentido = sentido;
    deslizar.actual = document.getElementById(`seccion-${seccionActiva}`);
    deslizar.actual.classList.remove('entrar-derecha', 'entrar-izquierda');
    deslizar.actual.style.transition = 'none';
    deslizar.actual.style.willChange = 'transform'; // en su propia capa mientras se arrastra: moverla no repinta
    deslizar.ancho = window.innerWidth; // se mide una vez, no en cada movimiento del dedo
    deslizar.destino = SECCIONES[SECCIONES.indexOf(seccionActiva) + sentido] || null;
    if (!deslizar.destino) return; // primera o última pestaña: solo se estira un poco

    if (deslizar.destino === 'ajustes') intentar(pintarAjustesSiCambio);
    if (deslizar.destino === 'resumen') intentar(pintarResumenSiCambio);
    if (deslizar.destino === 'archivos') intentar(renderizarExportarExcel);
    const entrante = document.getElementById(`seccion-${deslizar.destino}`);
    const hueco = document.createComment('pestaña');
    entrante.before(hueco);
    const capa = document.createElement('div');
    capa.className = 'capa-deslizar';
    const interior = document.createElement('div');
    interior.className = 'app-contenedor';
    interior.style.transition = 'none';
    interior.appendChild(entrante);
    capa.appendChild(interior);
    document.body.appendChild(capa);
    entrante.classList.remove('oculto', 'entrar-derecha', 'entrar-izquierda');
    Object.assign(deslizar, { entrante, hueco, capa, interior });
}

function pintarDeslizar(dx) {
    const x = deslizar.destino ? dx : dx / 4; // sin pestaña al lado, resistencia
    deslizar.actual.style.transform = `translateX(${x}px)`;
    if (deslizar.interior) deslizar.interior.style.transform = `translateX(${x + deslizar.sentido * deslizar.ancho}px)`;
    // La píldora de la barra avanza a la vez que la pantalla
    const avance = deslizar.destino ? Math.min(1, Math.abs(dx) / deslizar.ancho) * deslizar.sentido : 0;
    moverBarra(SECCIONES.indexOf(seccionActiva) + avance);
}

// Devuelve la pestaña que entraba a su sitio y quita la capa
function deshacerCapa(d, quedaVisible) {
    if (d.entrante) {
        d.hueco.replaceWith(d.entrante);
        d.entrante.classList.toggle('oculto', !quedaVisible);
        d.capa.remove();
    }
    d.actual.style.transform = '';
    d.actual.style.transition = '';
    d.actual.style.willChange = '';
    Object.assign(d, { entrante: null, hueco: null, capa: null, interior: null });
}

// Los primeros px del borde izquierdo quedan libres para el gesto de "atrás" de Safari (iPhone)
const BORDE_LIBRE = 20;

document.addEventListener('touchstart', e => {
    if (deslizar && deslizar.animando) return;
    deslizar = null;
    if (e.touches.length !== 1 || !sePuedeDeslizarDesde(e.target)) return;
    if (e.touches[0].clientX < BORDE_LIBRE) return;
    deslizar = { x: e.touches[0].clientX, y: e.touches[0].clientY, tiempo: Date.now(), horizontal: null, dx: 0, objetivo: e.target };
}, { passive: true });

document.addEventListener('touchmove', e => {
    if (!deslizar || deslizar.animando) return;
    if (deslizar.horizontal === null && document.body.classList.contains('reordenando')) { deslizar = null; return; } // arrastrando una tarjeta de Grupos
    const dx = e.touches[0].clientX - deslizar.x;
    const dy = e.touches[0].clientY - deslizar.y;
    if (deslizar.horizontal === null) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        deslizar.horizontal = Math.abs(dx) > Math.abs(dy);
        if (!deslizar.horizontal) { deslizar = null; return; } // es scroll vertical
        if (gestoHorizontalEsDeOtro(deslizar.objetivo, dx)) { deslizar = null; return; } // la fila se mueve o abre sus acciones
        prepararDeslizar(dx < 0 ? 1 : -1);
    }
    // Si el dedo vuelve y cruza el punto de partida, entra la pestaña del otro lado
    const sentido = dx < 0 ? 1 : -1;
    if (dx !== 0 && sentido !== deslizar.sentido) {
        deshacerCapa(deslizar, false);
        prepararDeslizar(sentido);
    }
    deslizar.dx = dx;
    // Se pinta una vez por fotograma (el dedo puede mandar varios movimientos en uno)
    if (!deslizar.fotograma) {
        const d = deslizar;
        d.fotograma = requestAnimationFrame(() => { d.fotograma = 0; if (deslizar === d && !d.animando) pintarDeslizar(d.dx); });
    }
    if (e.cancelable) e.preventDefault(); // que la página no haga scroll mientras se desliza de lado
}, { passive: false });

function terminarDeslizar() {
    if (!deslizar || deslizar.animando) return;
    const d = deslizar;
    if (!d.horizontal) { deslizar = null; return; }
    if (d.fotograma) { cancelAnimationFrame(d.fotograma); d.fotograma = 0; }
    d.animando = true;
    const ancho = window.innerWidth;
    const completar = !!d.destino && completaDeslizamiento(d.dx, Date.now() - d.tiempo, ancho);
    d.actual.style.transition = TRANSICION_DESLIZAR;
    if (d.interior) d.interior.style.transition = TRANSICION_DESLIZAR;
    d.actual.style.transform = completar ? `translateX(${-d.sentido * ancho}px)` : '';
    if (d.interior) d.interior.style.transform = completar ? 'translateX(0)' : `translateX(${d.sentido * ancho}px)`;
    animarBarra(SECCIONES.indexOf(completar ? d.destino : seccionActiva));

    setTimeout(() => {
        deshacerCapa(d, completar);
        if (completar) cambiarSeccion(d.destino, { sinAnimacion: true });
        deslizar = null;
    }, DURACION_DESLIZAR);
}
document.addEventListener('touchend', terminarDeslizar, { passive: true });
document.addEventListener('touchcancel', terminarDeslizar, { passive: true });

// --- DATOS DE TODA LA APP (copias de seguridad) ---

// Formato 3: "almacen" lleva TODAS las claves de la app tal cual (lista central en datos.js), con lo que al
// restaurar la app queda exactamente igual. Los campos sueltos de siempre se mantienen para que las versiones
// anteriores de la app puedan seguir leyendo la copia.
const FORMATO_COPIA = 'gestor-gastos-copia';
const VERSION_COPIA = 3;

function obtenerDatosApp() {
    escribirPendientes(); // que la copia lleve también lo que aún no se había escrito
    const { categorias, apartados } = obtenerConfiguracion();
    const almacen = {};
    clavesParaCopia().forEach(clave => { try { const v = localStorage.getItem(clave); if (v !== null) almacen[clave] = v; } catch (error) { /* sin acceso */ } });
    return {
        formato: FORMATO_COPIA,
        version: VERSION_COPIA,
        fecha: new Date().toISOString(),
        almacen,
        movimientos: obtenerMovimientos(),
        inversiones: obtenerInversiones(),
        carteras: obtenerCarteras(),
        valoraciones: obtenerValoraciones(),
        categorias,
        apartados,
        presupuestos: obtenerPresupuestos(),
        grupos: obtenerDatosGrupos(),
        divididos: obtenerDatosDivididos(),
        traspasos: obtenerTraspasos(),
        recurrentes: obtenerRecurrentes(),
        historicoValor: obtenerHistoricoValor(),
        reglas: obtenerReglas(),
        preferencias: obtenerPreferencias(),
        ...obtenerDatosResumen()
    };
}

// Preferencias que viajan en la copia (el PIN no, a propósito: es de cada móvil)
const CLAVES_PREFERENCIAS = ['tema', 'paleta', 'seccionInicio', 'modoAnalisisGastos', 'vistaGastos', 'ambitoAnalisisGastos', 'modoDistribucion', 'totalesPorDia', 'discretoAlAbrir',
    'cicloCuentas', 'diaCobro', 'categoriaNomina', 'cicloDesde', CLAVE_IMPORTAR];
// El periodo (Ajustes > Periodo) va siempre con la copia: una copia anterior a él vuelve a "Mes natural"
const CLAVES_PERIODO = ['cicloCuentas', 'diaCobro', 'categoriaNomina', 'cicloDesde'];

function obtenerPreferencias() {
    const preferencias = {};
    CLAVES_PREFERENCIAS.forEach(clave => {
        try { const valor = localStorage.getItem(clave); if (valor !== null) preferencias[clave] = valor; } catch (error) { /* sin acceso */ }
    });
    return preferencias;
}

function restaurarPreferencias(preferencias) {
    escribirPendientes();
    if (!preferencias || typeof preferencias !== 'object') {
        // Copias anteriores: se quedan las preferencias de este móvil, salvo el periodo, que vuelve a mes natural
        // y "Al importar inversiones", que vuelve a "Preguntar"
        [...CLAVES_PERIODO, CLAVE_IMPORTAR].forEach(clave => { try { localStorage.removeItem(clave); } catch (error) { /* sin acceso */ } });
        intentar(recargarAjustesPeriodo);
        return;
    }
    CLAVES_PREFERENCIAS.forEach(clave => {
        try {
            if (typeof preferencias[clave] === 'string') localStorage.setItem(clave, preferencias[clave]);
            else localStorage.removeItem(clave);
        } catch (error) { /* sin acceso */ }
    });
    // Las copias anteriores a las paletas traen el antiguo "Color principal" (colorApp): se pasa a su paleta
    intentar(() => { aplicarTema(preferencias.tema || 'sistema'); aplicarPaleta(paletaDePreferencias(preferencias)); renderizarAjustes(); });
    intentar(recargarAjustesPeriodo); // Resumen, Gastos y Grupos se vuelven a pintar con el periodo de la copia
}

// Copia de formato 3: se ponen todas las claves tal cual. Las de este dispositivo (PIN, contraseña recordada,
// registro de Archivos) se conservan. Si algo falla al escribir (sin espacio), se deja todo como estaba.
function restaurarAlmacen(almacen) {
    escribirPendientes(); // si no, se escribiría después encima de lo restaurado
    const antes = {};
    Object.keys(localStorage).forEach(clave => { antes[clave] = localStorage.getItem(clave); });
    try {
        Object.keys(antes).forEach(clave => { if (CLAVES_APP[clave] !== 'dispositivo') localStorage.removeItem(clave); });
        Object.entries(almacen).forEach(([clave, valor]) => {
            if (typeof valor === 'string' && CLAVES_APP[clave] !== 'dispositivo') localStorage.setItem(clave, valor);
        });
    } catch (error) {
        localStorage.clear();
        Object.entries(antes).forEach(([clave, valor]) => { try { localStorage.setItem(clave, valor); } catch (e) { /* sin espacio */ } });
        alert('No se ha podido restaurar la copia: no hay espacio suficiente en el dispositivo. No se ha cambiado nada.');
        return false;
    }
    return true;
}

// Tras restaurar, la app se vuelve a abrir para aplicar todo (paleta, tema, ciclo, pestaña…) y avisa al terminar
function recargarTrasRestaurar() {
    try { sessionStorage.setItem('copiaRestaurada', '1'); } catch (error) { /* sin acceso */ }
    recargarApp();
}

function restaurarCopia(datos) {
    if (datos && datos.formato === FORMATO_COPIA && datos.almacen && typeof datos.almacen === 'object' && !Array.isArray(datos.almacen)) {
        if (restaurarAlmacen(datos.almacen)) recargarTrasRestaurar();
        return;
    }
    if (Array.isArray(datos)) {
        // Copias muy antiguas: solo contienen los movimientos de gastos
        reemplazarDivididos(null);
        reemplazarTraspasos(null);
        reemplazarMovimientos(datos, true);
        restaurarPreferencias(null);
    } else if (datos && Array.isArray(datos.movimientos)) {
        const copiaAntigua = !Array.isArray(datos.apartados);
        if (!copiaAntigua) reemplazarConfiguracion({ categorias: datos.categorias, apartados: datos.apartados });
        reemplazarPresupuestos(datos.presupuestos || {});
        reemplazarRecurrentes(datos.recurrentes || []);
        if (Array.isArray(datos.reglas)) reemplazarReglas(datos.reglas);
        // Las copias anteriores a los traspasos no los traen: se restauran sin ninguno (antes de los saldos)
        reemplazarTraspasos(datos.traspasos);
        reemplazarDatosResumen(datos);
        reemplazarCarteras(Array.isArray(datos.carteras) ? datos.carteras : []);
        reemplazarValoraciones(datos.valoraciones || {});
        reemplazarHistoricoValor(datos.historicoValor || []);
        reemplazarInversiones(Array.isArray(datos.inversiones) ? datos.inversiones : []);
        // Las copias anteriores a los gastos divididos no los traen: se restauran sin ninguno
        reemplazarDivididos(datos.divididos);
        reemplazarMovimientos(datos.movimientos, copiaAntigua);
        // Las copias anteriores a los grupos los crean con el reparto de siempre
        reemplazarGrupos(datos.grupos, obtenerCategorias('gasto'));
        renderizarGastos(); // las píldoras y colores de Gastos dependen de los grupos
        restaurarPreferencias(datos.preferencias);
    } else {
        return alert('El archivo seleccionado no es válido.');
    }
    // Copias de versiones anteriores: se restauran campo a campo (arriba) y la app se vuelve a abrir igual
    recargarTrasRestaurar();
}

// --- IMPORTAR (copia de seguridad, extracto del banco u órdenes del bróker) ---

// CSV o Excel: con columna ISIN son órdenes del bróker; si no, el extracto del banco
async function importarTabla(archivo) {
    let filas;
    try {
        filas = await leerFilasArchivo(archivo);
    } catch (error) {
        return alert(`No se ha podido leer el archivo.\n\n${error.message}`);
    }
    if (sonOrdenesDeBroker(filas)) return importarOrdenesDesdeArchivo(archivo);
    importarBancoDesdeFilas(filas);
}

const inputArchivo = document.getElementById('input-archivo-json');
document.getElementById('btn-importar-json').addEventListener('click', () => inputArchivo.click());

inputArchivo.addEventListener('change', (evento) => {
    const archivo = evento.target.files[0];
    if (!archivo) return;
    const extension = archivo.name.split('.').pop().toLowerCase();
    if (extension === 'xls') {
        inputArchivo.value = '';
        return alert('Este formato de Excel antiguo (.xls) no se puede leer. Ábrelo y guárdalo como .xlsx o .csv.');
    }
    if (['csv', 'xlsx'].includes(extension)) {
        importarTabla(archivo).finally(() => { inputArchivo.value = ''; });
        return;
    }

    const lector = new FileReader();
    lector.onload = (e) => {
        inputArchivo.value = '';
        const texto = String(e.target.result || '').replace(/^﻿/, '').trim();
        // Un .txt puede ser una copia de seguridad (las del móvil se comparten como .txt) o órdenes del bróker
        if (extension === 'txt' && !texto.startsWith('{') && !texto.startsWith('[')) {
            importarTabla(archivo);
            return;
        }
        let datos;
        try {
            datos = JSON.parse(texto);
        } catch (error) {
            return alert('Error al leer el archivo de la copia de seguridad.');
        }
        if (esCopiaCifrada(datos)) pedirContrasenaYDescifrar(datos).then(descifrados => { if (descifrados) restaurarCopia(descifrados); });
        else restaurarCopia(datos);
    };
    lector.readAsText(archivo);
});

// --- MODO DISCRETO ---
// La clase "discreto" en <html> hace que formatoEuros (utils.js) muestre "•••• €". Al cambiarla se vuelven a
// pintar las pantallas con un difuminado rápido. Se recuerda al cerrar la app (y "Abrir siempre en modo
// discreto", en Ajustes > Apariencia, lo activa al abrirla aunque se quitara).

let cambiandoDiscreto = false;

function pintarBotonesDiscreto() {
    const activo = document.documentElement.classList.contains('discreto');
    const texto = activo ? 'Mostrar importes' : 'Ocultar importes';
    document.querySelectorAll('.btn-discreto').forEach(boton => {
        boton.setAttribute('aria-pressed', String(activo));
        boton.setAttribute('aria-label', texto);
        boton.title = texto;
    });
}

function repintarImportes() {
    intentar(renderizarGastos);
    intentar(renderizarInversiones);
    intentar(renderizarResumen);
    intentar(() => { renderizarAjustes(); renderizarRecurrentes(); renderizarPantallaGrupos(); });
}

const DIFUMINAR = 120; // ms hasta el punto más borroso, cuando se cambian los importes

function alternarDiscreto() {
    if (cambiandoDiscreto) return;
    cambiandoDiscreto = true;
    const activar = !document.documentElement.classList.contains('discreto');
    const contenedor = document.querySelector('.app-contenedor');
    const suave = typeof contenedor.animate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nitido = { filter: 'blur(0)', opacity: 1 }, borroso = { filter: 'blur(6px)', opacity: 0.35 };
    const salida = suave ? contenedor.animate([nitido, borroso], { duration: DIFUMINAR, easing: 'ease-in', fill: 'forwards' }) : null;

    // Con un temporizador (no esperando a la animación) para que el cambio se haga siempre
    const aplicar = () => {
        try {
            document.documentElement.classList.toggle('discreto', activar);
            try { activar ? localStorage.setItem('modoDiscreto', '1') : localStorage.removeItem('modoDiscreto'); } catch (error) { /* sin acceso */ }
            pintarBotonesDiscreto();
            repintarImportes();
            mostrarToast(activar ? 'Importes ocultos' : 'Importes visibles');
        } finally {
            if (salida) {
                salida.cancel();
                contenedor.animate([borroso, nitido], { duration: 200, easing: 'ease-out' });
            }
            cambiandoDiscreto = false;
        }
    };
    if (suave) setTimeout(aplicar, DIFUMINAR); else aplicar();
}

document.querySelectorAll('.btn-discreto').forEach(boton => boton.addEventListener('click', (e) => {
    e.stopPropagation(); // en Resumen está dentro de una tarjeta que lleva a Gastos
    alternarDiscreto();
}));
pintarBotonesDiscreto();

// --- BOTÓN + ---

document.getElementById('btn-abrir-formulario').addEventListener('click', () => {
    if (seccionActiva === 'inversiones') abrirFormularioInversion();
    // Viendo un apartado en Gastos (Lista filtrada por Hogar…): el movimiento nuevo empieza en ese apartado
    // enfocar: el importe recibe el foco en este mismo toque para que salga el teclado del móvil (iOS lo exige)
    else abrirFormularioGasto({ enfocar: true, ...(seccionActiva === 'gastos' && apartadoEnVista() ? { apartado: apartadoEnVista() } : {}) });
});

// --- ARRANQUE ---

// Si una parte falla al arrancar (p. ej. por un dato guardado incorrecto), el resto sigue funcionando
function intentar(funcion, nombre) {
    try {
        funcion();
    } catch (error) {
        console.error(`Error${nombre ? ` en ${nombre}` : ''}:`, error);
        if (nombre) mostrarToast(`No se ha podido cargar ${nombre}`);
    }
}

const comunes = { abrirModal, cerrarModal, mostrarToast, formatoFechaES };

iniciarHistorialVentanas({ cerrarModal, conCierreAnimado });
intentar(() => iniciarCalendario({ abrirModal, cerrarModal }), 'el calendario');
intentar(iniciarTecladoMovil, 'el teclado del móvil');
intentar(iniciarIphone, 'los avisos de iPhone');

intentar(() => iniciarConfiguracion({
    ...comunes,
    renombrarEnMovimientos: renombrarCategoriaEnMovimientos,
    quitarApartadoDeMovimientos,
    alCambiar: () => { renderizarGastos(); refrescarFormularioMovimiento(); }
}), 'las categorías');
intentar(() => iniciarGrupos({
    ...comunes, obtenerMovimientos, obtenerCategorias,
    alCambiar: () => { renderizarGastos(); refrescarFormularioMovimiento(); if (seccionActiva === 'resumen') intentar(renderizarResumen); }
}), 'los grupos de gasto');
intentar(() => iniciarCombinadas({
    ...comunes, obtenerMovimientos,
    alCambiar: () => { intentar(renderizarPantallaGrupos); renderizarGastos(); if (seccionActiva === 'resumen') intentar(renderizarResumen); }
}), 'las tarjetas combinadas');
intentar(() => iniciarTarjetasGastos({
    ...comunes, quitarTarjetaCuenta,
    alCambiar: () => { intentar(renderizarPantallaGrupos); renderizarGastos(); if (seccionActiva === 'resumen') intentar(renderizarResumen); }
}), 'editar las tarjetas de Gastos');
intentar(() => iniciarGastos({ ...comunes, saldoCuenta, alCambiar: () => { intentar(refrescarPendiente); if (seccionActiva === 'resumen') intentar(renderizarResumen); } }), 'los gastos');
// Vínculos entre operaciones de Inversiones y movimientos de tipo Inversión de Gastos
const alCambiarVinculos = () => { intentar(refrescarPendiente); intentar(renderizarResumen); };
intentar(() => iniciarVinculos({
    obtenerMovimientos, obtenerInversiones, anadirMovimientos,
    quitarMovimientos: quitarMovimientosPorId, guardarMovimientos: guardarYPintarMovimientos
}), 'los vínculos de inversión');
intentar(() => iniciarInversiones({
    ...comunes, alCambiar: () => { intentar(refrescarPendiente); if (seccionActiva === 'resumen') intentar(renderizarResumen); },
    anadirMovimientos, guardarMovimientos: guardarYPintarMovimientos, alCambiarVinculos
}), 'las inversiones');
// Dinero apartado como inversión que falta asignar (aviso en Inversiones y punto en la barra)
intentar(() => iniciarPendienteInversion({ ...comunes, obtenerMovimientos }), 'el dinero pendiente de invertir');
intentar(() => iniciarExportaciones({ mostrarToast }), 'los archivos');
intentar(() => iniciarExportarExcel({ mostrarToast }), 'la exportación a Excel');
intentar(() => iniciarImportacionOrdenes({ ...comunes, alImportar: () => cambiarSeccion('inversiones'), alCambiarVinculos }), 'la importación');
intentar(() => iniciarRepasoInversiones({ ...comunes, alCambiarVinculos }), 'el repaso de la importación');
intentar(() => iniciarImportacionBanco({ ...comunes, alImportar: () => cambiarSeccion('gastos') }), 'la importación del banco');
intentar(() => iniciarCopiaSeguridad({
    ...comunes, registrarExportacion, obtenerDatos: obtenerDatosApp, alCopiar: () => intentar(renderizarAjustes)
}), 'las copias de seguridad');
intentar(() => iniciarDivididos({
    ...comunes, obtenerMovimientos, abrirFormularioGasto,
    alCambiar: () => { renderizarGastos(); intentar(pintarAjustesDivididos); if (seccionActiva === 'resumen') intentar(renderizarResumen); },
    alCambiarOpcion: () => intentar(refrescarFormularioMovimiento)
}), 'los gastos divididos');
intentar(() => iniciarTraspasos({
    ...comunes, saldoCuenta,
    alCambiar: () => { intentar(refrescarFormularioMovimiento); if (seccionActiva === 'resumen') intentar(renderizarResumen); }
}), 'los traspasos');
intentar(() => iniciarResumen({
    ...comunes, irA: cambiarSeccion, abrirFormularioGasto,
    alCambiarCuentas: () => intentar(renderizarGastos), // grupos de las cuentas independientes
    verGastos: opciones => { cambiarSeccion('gastos'); intentar(() => mostrarGastos(opciones)); }
}), 'el resumen');
intentar(() => iniciarRecurrentes({ mostrarToast, anadirGastos: anadirMovimientos, anadirInversiones, anadirAportaciones }), 'los recurrentes');
intentar(() => iniciarAjustes({ ...comunes, obtenerDatos: obtenerDatosApp }), 'los ajustes');
intentar(() => iniciarBloqueo({ ...comunes }), 'el bloqueo');
cambiarSeccion(seccionActiva);
try {
    if (sessionStorage.getItem('copiaRestaurada')) { sessionStorage.removeItem('copiaRestaurada'); mostrarToast('Copia restaurada con éxito'); }
} catch (error) { /* sin acceso */ }
// Configuración inicial guiada y tutoriales (Ajustes > Cómo funciona la app)
const alCambiarTodo = () => { intentar(renderizarPantallaGrupos); renderizarGastos(); if (seccionActiva === 'resumen') intentar(renderizarResumen); };
intentar(() => iniciarConfiguracionInicial({ ...comunes, abrirFormularioGasto, alCambiar: alCambiarTodo }), 'la configuración inicial');
intentar(() => iniciarGuia({ ...comunes, cambiarSeccion, abrirFormularioGasto, recargarApp }), 'los tutoriales');
// La primera vez que se abre la app (después del PIN, si lo hay)
intentar(() => iniciarBienvenida({ abrirModal, cerrarModal, appConDatos, abrirConfiguracionInicial }), 'la bienvenida');
// Aviso del 80 % del límite de los grupos (una vez por grupo y mes)
function avisarGruposAlAbrir() {
    const raiz = document.documentElement;
    if (!raiz.classList.contains('bloqueada')) return setTimeout(() => intentar(comprobarAvisosGrupos), 1200);
    const observador = new MutationObserver(() => { // con PIN: después de desbloquear
        if (raiz.classList.contains('bloqueada')) return;
        observador.disconnect();
        setTimeout(() => intentar(comprobarAvisosGrupos), 800);
    });
    observador.observe(raiz, { attributes: true, attributeFilter: ['class'] });
}
avisarGruposAlAbrir();
