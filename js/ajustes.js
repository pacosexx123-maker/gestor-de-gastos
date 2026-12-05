// Pantalla de Ajustes: tema, copia de seguridad, pantalla de inicio y datos guardados.
// Funciona como los Ajustes del móvil: un menú con apartados, y cada apartado se abre en su propia
// pantalla. El botón de atrás del móvil vuelve al menú (cada apartado abierto añade un paso al historial).

import {
    abrirModalCopia, hayContrasenaGuardada, guardarContrasenaCopia,
    obtenerDiasRecordatorio, fijarDiasRecordatorio, describirUltimaCopia
} from './copia-seguridad.js?v=48';
import { formatoNumero } from './utils.js?v=48';
import { CLAVES_ALMACEN } from './datos.js?v=48';
import { abrirConfiguracion } from './configuracion.js?v=48';
import { borrarTodosLosArchivos } from './almacen-archivos.js?v=48';

const TEMAS = ['sistema', 'claro', 'oscuro'];
const CLAVES_DATOS = [...CLAVES_ALMACEN, 'inversiones', 'carteras', 'valoraciones', 'exportaciones', 'ultimaCopia', 'recordatorioPospuesto',
    'contrasenaCopia', 'diasRecordatorio', 'seccionActiva', 'seccionInicio', 'modoDistribucion', 'modoAnalisisGastos',
    'migracionApartados', 'bloqueo', 'ambitoAnalisisGastos', 'modoDiscreto', 'discretoAlAbrir'];

let ayudas = {}; // mostrarToast, obtenerDatos (vienen de main.js)

function leer(clave) {
    try { return localStorage.getItem(clave); } catch (error) { return null; }
}
function escribir(clave, valor) {
    try { valor === null ? localStorage.removeItem(clave) : localStorage.setItem(clave, valor); } catch (error) { /* sin memoria */ }
}

// --- TEMA ---

export function aplicarTema(tema) {
    const raiz = document.documentElement;
    if (tema === 'claro') raiz.setAttribute('data-theme', 'light');
    else if (tema === 'oscuro') raiz.setAttribute('data-theme', 'dark');
    else raiz.removeAttribute('data-theme');

    // Color de la barra del navegador / del sistema en el móvil
    const fondo = getComputedStyle(document.body).backgroundColor;
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
        if (tema === 'sistema') meta.setAttribute('content', meta.getAttribute('data-original'));
        else meta.setAttribute('content', fondo);
    });
}

function temaGuardado() {
    const tema = leer('tema');
    return TEMAS.includes(tema) ? tema : 'sistema';
}

// --- PINTAR LA PANTALLA ---

function marcarOpcion(grupo, valor) {
    document.querySelectorAll(`[data-grupo="${grupo}"] button`).forEach(btn => {
        const activo = btn.getAttribute('data-valor') === valor;
        btn.classList.toggle('activo', activo);
        btn.setAttribute('aria-pressed', activo);
    });
}

function formatoTamano(bytes) {
    return bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${formatoNumero(bytes / 1024, 1)} KB` : `${formatoNumero(bytes / 1048576, 2)} MB`;
}

const NOMBRES_TEMA = { sistema: 'Sistema', claro: 'Claro', oscuro: 'Oscuro' };
const NOMBRES_INICIO = { ultima: 'la última pestaña', resumen: 'Resumen', gastos: 'Gastos', inversiones: 'Inversiones' };

function resumirApariencia() {
    const inicio = leer('seccionInicio') || 'ultima';
    document.getElementById('menu-resumen-apariencia').textContent =
        `Tema ${NOMBRES_TEMA[temaGuardado()].toLowerCase()} · Abre en ${NOMBRES_INICIO[inicio] || NOMBRES_INICIO.ultima}` +
        (leer('discretoAlAbrir') === '1' ? ' · discreto' : '');
}

export function renderizarAjustes() {
    marcarOpcion('tema', temaGuardado());
    marcarOpcion('inicio', leer('seccionInicio') || 'ultima');
    document.getElementById('check-discreto-al-abrir').checked = leer('discretoAlAbrir') === '1';
    resumirApariencia();

    // Copia de seguridad
    const ultimaCopia = describirUltimaCopia();
    document.getElementById('ajuste-ultima-copia').textContent = ultimaCopia;
    document.getElementById('menu-resumen-copia').textContent = ultimaCopia;
    document.getElementById('ajuste-estado-contrasena').textContent = hayContrasenaGuardada()
        ? 'Guardada en este móvil: las copias se cifran sin tener que escribirla'
        : 'No guardada: se pedirá cada vez que hagas una copia';
    document.getElementById('btn-olvidar-contrasena').classList.toggle('oculto', !hayContrasenaGuardada());
    document.getElementById('ajuste-frecuencia').value = String(obtenerDiasRecordatorio());

    // Datos guardados
    const datos = ayudas.obtenerDatos();
    let exportaciones = [];
    try { exportaciones = JSON.parse(leer('exportaciones') || '[]'); } catch (error) { /* sin datos */ }
    let bytes = 0;
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const clave = localStorage.key(i);
            bytes += (clave.length + (localStorage.getItem(clave) || '').length) * 2;
        }
    } catch (error) { /* sin acceso */ }
    // Los archivos del historial se guardan aparte
    bytes += exportaciones.reduce((total, exp) => total + (exp.guardado ? exp.tamano || 0 : 0), 0);
    const contar = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`;
    document.getElementById('ajuste-resumen-datos').textContent = [
        contar(datos.movimientos.length, 'movimiento', 'movimientos'),
        contar(datos.inversiones.length, 'inversión', 'inversiones'),
        contar(datos.carteras.length, 'cartera', 'carteras'),
        contar(exportaciones.length, 'archivo', 'archivos')
    ].join(' · ');
    document.getElementById('ajuste-espacio').textContent = `Ocupan ${formatoTamano(bytes)} en este dispositivo`;
    document.getElementById('menu-resumen-datos').textContent = [
        contar(datos.movimientos.length, 'movimiento', 'movimientos'),
        contar(datos.inversiones.length, 'inversión', 'inversiones'),
        formatoTamano(bytes)
    ].join(' · ');
    comprobarProteccion();
}

// ¿El navegador garantiza que no borrará los datos aunque falte espacio o pase tiempo sin abrir la app?
async function comprobarProteccion() {
    const titulo = document.getElementById('ajuste-proteccion');
    const detalle = document.getElementById('ajuste-proteccion-detalle');
    let protegido = false;
    try {
        if (navigator.storage && navigator.storage.persisted) {
            protegido = await navigator.storage.persisted();
            if (!protegido && navigator.storage.persist) protegido = await navigator.storage.persist();
        }
    } catch (error) { /* navegador sin esta opción */ }
    const instalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    titulo.textContent = protegido ? 'Datos protegidos frente al borrado' : 'Protección de los datos';
    detalle.textContent = protegido
        ? 'El navegador no borrará tus datos automáticamente.'
        : instalada
            ? 'Al estar instalada en la pantalla de inicio, el riesgo de borrado es bajo. Haz copias de seguridad de vez en cuando.'
            : 'Instala la app en la pantalla de inicio (Compartir → Añadir a pantalla de inicio) para que el navegador no borre tus datos, y haz copias de seguridad.';
}

// --- MENÚ Y APARTADOS ---

const PASO_HISTORIAL = 'apartado-ajustes';
let apartadoAbierto = null;

function animarEntrada(elemento, clase) {
    elemento.classList.remove('entrar-derecha', 'entrar-izquierda');
    void elemento.offsetWidth;
    elemento.classList.add(clase);
}

// Enseña el menú o un apartado (null = menú)
function mostrar(apartado) {
    const anterior = apartadoAbierto;
    apartadoAbierto = apartado;
    document.getElementById('ajustes-menu').classList.toggle('oculto', apartado !== null);
    document.querySelectorAll('.ajustes-apartado').forEach(pantalla =>
        pantalla.classList.toggle('oculto', pantalla.getAttribute('data-apartado') !== apartado));
    if (anterior === apartado) return;
    const visible = apartado === null
        ? document.getElementById('ajustes-menu')
        : document.querySelector(`.ajustes-apartado[data-apartado="${apartado}"]`);
    animarEntrada(visible, apartado === null ? 'entrar-izquierda' : 'entrar-derecha');
    window.scrollTo(0, 0);
}

function enPasoDeAjustes() {
    return !!(history.state && history.state[PASO_HISTORIAL]);
}

function abrirApartado(apartado) {
    renderizarAjustes();
    mostrar(apartado);
    // Un paso en el historial para que el botón de atrás del móvil vuelva al menú
    if (enPasoDeAjustes()) history.replaceState({ [PASO_HISTORIAL]: apartado }, '');
    else history.pushState({ [PASO_HISTORIAL]: apartado }, '');
}

// Vuelve al menú de Ajustes (al pulsar "‹ Ajustes", al entrar en la pestaña o al cambiar de pestaña)
export function volverAlMenuAjustes() {
    if (apartadoAbierto !== null) mostrar(null);
    if (enPasoDeAjustes()) history.back(); // quita el paso que añadió el apartado
}

// Botón de atrás del móvil. Las ventanas abiertas encima las cierra historial-ventanas.js: su entrada
// lleva también el apartado, así que mientras se siga en un paso de Ajustes no hay que hacer nada.
window.addEventListener('popstate', () => {
    if (apartadoAbierto === null || enPasoDeAjustes()) return;
    // Con la pantalla del PIN puesta, atrás no cambia de pantalla
    if (document.documentElement.classList.contains('bloqueada')) {
        history.pushState({ [PASO_HISTORIAL]: apartadoAbierto }, '');
        return;
    }
    mostrar(null);
});

// --- ACCIONES ---

function cambiarContrasena() {
    const nueva = document.getElementById('ajuste-contrasena-nueva');
    const repetida = document.getElementById('ajuste-contrasena-repetir');
    if (nueva.value.length < 6) return alert('La contraseña debe tener al menos 6 caracteres.');
    if (nueva.value !== repetida.value) return alert('Las contraseñas no coinciden.');
    guardarContrasenaCopia(nueva.value);
    nueva.value = '';
    repetida.value = '';
    renderizarAjustes();
    ayudas.mostrarToast('Contraseña guardada');
}

async function borrarTodo() {
    if (!confirm('¿Borrar TODOS los datos de la app en este dispositivo? Gastos, inversiones, carteras y archivos exportados.\n\nAntes de seguir, asegúrate de tener una copia de seguridad.')) return;
    const confirmacion = prompt('Para confirmar, escribe BORRAR:');
    if (!confirmacion || confirmacion.trim().toUpperCase() !== 'BORRAR') return ayudas.mostrarToast('No se ha borrado nada');
    CLAVES_DATOS.forEach(clave => escribir(clave, null));
    try { await borrarTodosLosArchivos(); } catch (error) { /* sin IndexedDB no hay archivos que borrar */ }
    location.reload();
}

export function iniciarAjustes(funcionesAyuda) {
    ayudas = funcionesAyuda;

    aplicarTema(temaGuardado());

    document.querySelectorAll('[data-grupo="tema"] button').forEach(btn => {
        btn.addEventListener('click', () => {
            const tema = btn.getAttribute('data-valor');
            escribir('tema', tema === 'sistema' ? null : tema);
            aplicarTema(tema);
            marcarOpcion('tema', tema);
            resumirApariencia();
        });
    });

    document.querySelectorAll('[data-grupo="inicio"] button').forEach(btn => {
        btn.addEventListener('click', () => {
            const valor = btn.getAttribute('data-valor');
            escribir('seccionInicio', valor === 'ultima' ? null : valor);
            marcarOpcion('inicio', valor);
            resumirApariencia();
            ayudas.mostrarToast('Se aplicará la próxima vez que abras la app');
        });
    });

    document.getElementById('check-discreto-al-abrir').addEventListener('change', (e) => {
        escribir('discretoAlAbrir', e.target.checked ? '1' : null);
        resumirApariencia();
        ayudas.mostrarToast(e.target.checked ? 'La app se abrirá con los importes ocultos' : 'La app se abrirá como la dejaste');
    });

    document.getElementById('ajuste-frecuencia').addEventListener('change', (e) => {
        fijarDiasRecordatorio(e.target.value);
        ayudas.mostrarToast('Recordatorio actualizado');
    });
    document.getElementById('btn-cambiar-contrasena').addEventListener('click', cambiarContrasena);
    document.getElementById('btn-olvidar-contrasena').addEventListener('click', () => {
        guardarContrasenaCopia(null);
        renderizarAjustes();
        ayudas.mostrarToast('Contraseña olvidada en este móvil');
    });
    document.getElementById('btn-copia-ahora').addEventListener('click', () => abrirModalCopia());
    document.getElementById('btn-borrar-todo').addEventListener('click', borrarTodo);
    document.getElementById('btn-abrir-config-gastos').addEventListener('click', abrirConfiguracion);

    document.querySelectorAll('.ajustes-menu-fila[data-apartado]').forEach(fila =>
        fila.addEventListener('click', () => abrirApartado(fila.getAttribute('data-apartado'))));
    document.querySelectorAll('.btn-volver-ajustes').forEach(btn => btn.addEventListener('click', volverAlMenuAjustes));
    // Si la app se recarga con un paso de Ajustes en el historial, se quita para empezar en el menú
    if (enPasoDeAjustes()) history.replaceState(null, '');

    renderizarAjustes();
}
