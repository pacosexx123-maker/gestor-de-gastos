// Pantalla de Ajustes: tema, copia de seguridad, pantalla de inicio y datos guardados.
// Funciona como los Ajustes del móvil: un menú con apartados, y cada apartado se abre en su propia
// pantalla. El botón de atrás del móvil vuelve al menú (cada apartado abierto añade un paso al historial).

import {
    abrirModalCopia, hayContrasenaGuardada, guardarContrasenaCopia,
    obtenerDiasRecordatorio, fijarDiasRecordatorio, describirUltimaCopia
} from './copia-seguridad.js?v=89';
import { formatoNumero } from './utils.js?v=89';
import { CLAVES_ALMACEN } from './datos.js?v=89';
import { abrirConfiguracion, obtenerCategorias } from './configuracion.js?v=89';
import {
    modoCiclo, diaCobro, categoriaNomina, cambiarAjustesPeriodo, alCambiarPeriodos, periodoActual, nombrePeriodo, textoRango
} from './periodos.js?v=89';
import { modoImportar, cambiarModoImportar, operacionesSinVincular, revisarSinVincular } from './repaso-inversiones.js?v=89';
import { renderizarPantallaGrupos, resumenGruposAjustes } from './grupos.js?v=89';
import { borrarTodosLosArchivos } from './almacen-archivos.js?v=89';
import { pintarAjustesDivididos } from './divididos.js?v=89';

const TEMAS = ['sistema', 'claro', 'oscuro'];
// Paletas de color: las muestras de cada tarjeta (fondo, tono suave, acento y texto) en claro y en oscuro.
// Los colores que usa la app están en style.css (data-paleta); el fondo, también en el <head> de index.html
// (barra del móvil). Salvia es la de por defecto.
export const PALETAS = [
    { id: 'salvia', nombre: 'Salvia', claro: ['#f2f5f0', '#c6dfd1', '#2f7d5b', '#1c2420'], oscuro: ['#111613', '#2c4a3b', '#6cc39a', '#eef2ee'] },
    { id: 'indigo', nombre: 'Índigo', claro: ['#f7f6f2', '#c9ccf2', '#4f5bd5', '#16181b'], oscuro: ['#121417', '#3a4170', '#8b95ff', '#f1f1ee'] },
    { id: 'terracota', nombre: 'Terracota', claro: ['#faf5ef', '#f1cfbc', '#b6522d', '#2a1f1a'], oscuro: ['#17120f', '#5a3424', '#ec8a62', '#f5eee8'] },
    { id: 'oceano', nombre: 'Océano', claro: ['#f1f5f7', '#bddae5', '#1d6a8a', '#14212b'], oscuro: ['#0f1519', '#20485a', '#5fb4d6', '#edf3f6'] },
    { id: 'lavanda', nombre: 'Lavanda', claro: ['#f6f4fa', '#dacff2', '#6a47b8', '#1f1a2b'], oscuro: ['#141219', '#3d3166', '#a98bf0', '#f2eff8'] },
    { id: 'grafito', nombre: 'Grafito', claro: ['#ffffff', '#f3f4f6', '#2f6fed', '#111214'], oscuro: ['#0e0f11', '#202226', '#7aa2ff', '#f3f4f6'] }
];
// Paso del antiguo "Color principal" (colorApp) a la paleta más parecida (lo mismo en el <head> de index.html)
const PALETA_DE_COLOR_ANTIGUO = { azul: 'indigo', indigo: 'indigo', violeta: 'lavanda', rosa: 'terracota', naranja: 'terracota', turquesa: 'oceano' };
// "Borrar todo": todas las claves de la lista central (datos.js)
const CLAVES_DATOS = CLAVES_ALMACEN;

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

    pintarBarraMovil(tema);
}

// Color de la barra de estado del móvil: el fondo de la paleta. Con "Sistema" cada etiqueta (clara y oscura)
// lleva el suyo y el móvil elige al cambiar de modo; con Claro u Oscuro, las dos el del modo elegido.
function pintarBarraMovil(tema = temaGuardado()) {
    const paleta = PALETAS.find(p => p.id === paletaGuardada());
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta, i) => {
        const oscura = tema === 'oscuro' || (tema === 'sistema' && i === 1);
        meta.setAttribute('content', paleta[oscura ? 'oscuro' : 'claro'][0]);
    });
}

// --- PALETA DE COLOR ---

function paletaGuardada() {
    const paleta = leer('paleta');
    return PALETAS.some(p => p.id === paleta) ? paleta : 'salvia';
}

// Paleta de unas preferencias (copia de seguridad): la guardada o, en copias anteriores, la del antiguo
// "Color principal" (sin él, la app se veía en Grafito)
export function paletaDePreferencias(preferencias) {
    if (PALETAS.some(p => p.id === preferencias.paleta)) return preferencias.paleta;
    return PALETA_DE_COLOR_ANTIGUO[preferencias.colorApp] || 'grafito';
}

export function aplicarPaleta(paleta) {
    const valida = PALETAS.some(p => p.id === paleta) ? paleta : 'salvia';
    escribir('paleta', valida);
    document.documentElement.setAttribute('data-paleta', valida);
    pintarBarraMovil();
}

function pintarSelectorPaleta() {
    const elegida = paletaGuardada();
    const muestras = (p, modo) => p[modo].map((c, i) => `--m-${['fondo', 'suave', 'acento', 'texto'][i]}-${modo}: ${c}`).join('; ');
    document.getElementById('selector-paleta').innerHTML = PALETAS.map(p => `<button type="button" class="tarjeta-paleta" role="radio"
        data-paleta="${p.id}" aria-checked="${p.id === elegida}" style="${muestras(p, 'claro')}; ${muestras(p, 'oscuro')}">
        <span>${p.nombre}</span>
        <span class="paleta-muestras" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="paleta-check" aria-hidden="true"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg></span>
    </button>`).join('');
    document.getElementById('ajuste-paleta-nombre').textContent = PALETAS.find(p => p.id === elegida).nombre;
}

export function temaGuardado() {
    const tema = leer('tema');
    return TEMAS.includes(tema) ? tema : 'sistema';
}

// Configuración inicial (configuracion-inicial.js): lo mismo que tocar las opciones de Apariencia
export function cambiarTema(tema) {
    escribir('tema', tema === 'sistema' ? null : tema);
    aplicarTema(tema);
}
export const paletaActual = () => paletaGuardada();
export function cambiarPaleta(paleta) {
    aplicarPaleta(paleta);
    try { pintarSelectorPaleta(); resumirApariencia(); } catch (error) { /* Ajustes aún sin pintar */ }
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
        `Tema ${NOMBRES_TEMA[temaGuardado()].toLowerCase()} · ${PALETAS.find(p => p.id === paletaGuardada()).nombre} · Abre en ${NOMBRES_INICIO[inicio] || NOMBRES_INICIO.ultima}` +
        (leer('discretoAlAbrir') === '1' ? ' · discreto' : '') + (leer('tecladoImporte') === 'app' ? ' · teclado de la app' : '');
}

// --- PERIODO (mes natural o de nómina a nómina) ---

function resumirPeriodo() {
    document.getElementById('menu-resumen-periodo').textContent = modoCiclo() === 'nomina'
        ? `De nómina a nómina · cobro hacia el día ${diaCobro()}`
        : 'Mes natural';
}

function pintarPeriodo() {
    const nomina = modoCiclo() === 'nomina';
    marcarOpcion('ciclo', modoCiclo());
    document.getElementById('ajustes-nomina').classList.toggle('oculto', !nomina);
    resumirPeriodo();
    if (!nomina) return;
    const dia = document.getElementById('ajuste-dia-cobro');
    if (!dia.options.length) dia.innerHTML = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">Día ${i + 1}</option>`).join('');
    dia.value = String(diaCobro());
    // Categoría: la que se llame "Nómina" o la elegida; si no hay ninguna, se pide elegir una
    const categoria = document.getElementById('ajuste-categoria-nomina');
    const actual = categoriaNomina();
    const categorias = obtenerCategorias('ingreso');
    const escapar = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    categoria.innerHTML = (actual ? '' : '<option value="">Elige una categoría</option>') +
        categorias.map(c => `<option value="${escapar(c)}">${escapar(c)}</option>`).join('');
    categoria.value = actual;
    document.getElementById('ajuste-categoria-nomina-texto').textContent = actual
        ? 'La categoría de ingreso con la que apuntas la nómina'
        : 'No tienes ninguna categoría llamada "Nómina": elige con cuál la apuntas';
    document.getElementById('ajuste-ayuda-nomina').textContent =
        `Cada ingreso en la categoría ${actual || 'Nómina'} empieza un ciclo nuevo. Si aún no la has apuntado, se usa el día de cobro aproximado.`;
    const clave = periodoActual();
    document.getElementById('ajuste-ciclo-actual').textContent = `${nombrePeriodo(clave)} · ${textoRango(clave)}`;
}

// --- INVERSIONES (qué hacer con las compras importadas del bróker) ---

const TEXTOS_IMPORTAR = {
    preguntar: { menu: 'Al importar: preguntar', ayuda: 'Al terminar cada importación verás un repaso para elegir cuáles restar y de qué cuenta salió el dinero.' },
    siempre: { menu: 'Al importar: restar siempre', ayuda: 'Se restan sin preguntar, de tu cuenta principal. Si ya habías apuntado esa inversión en Gastos, se usa ese movimiento.' },
    nunca: { menu: 'Al importar: no restar', ayuda: 'Las operaciones importadas no cuentan en tus ciclos. Puedes activarlo en cada operación con "Cuenta como salida de mi ciclo".' }
};

function pintarInversionesAjustes() {
    const modo = modoImportar();
    marcarOpcion('importarInversiones', modo);
    document.getElementById('menu-resumen-inversiones').textContent = TEXTOS_IMPORTAR[modo].menu;
    document.getElementById('ajuste-importar-ayuda').textContent = TEXTOS_IMPORTAR[modo].ayuda;
    const sinVincular = operacionesSinVincular();
    document.getElementById('ajuste-sin-vincular').textContent = sinVincular.length
        ? `${sinVincular.length === 1 ? '1 compra o aportación no cuenta' : `${sinVincular.length} compras y aportaciones no cuentan`} en ningún ciclo`
        : 'Todas tus compras y aportaciones cuentan ya en sus ciclos';
}

export function renderizarAjustes() {
    pintarPeriodo();
    pintarInversionesAjustes();
    try { pintarAjustesDivididos(); } catch (error) { /* aún sin iniciar */ }
    marcarOpcion('tema', temaGuardado());
    marcarOpcion('inicio', leer('seccionInicio') || 'ultima');
    marcarOpcion('tecladoImporte', leer('tecladoImporte') === 'app' ? 'app' : 'movil');
    pintarSelectorPaleta();
    document.getElementById('check-discreto-al-abrir').checked = leer('discretoAlAbrir') === '1';
    resumirApariencia();
    document.getElementById('menu-resumen-grupos').textContent = resumenGruposAjustes();
    renderizarPantallaGrupos();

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
    const textoTitulo = protegido ? 'Datos protegidos frente al borrado' : 'Protección de los datos';
    const textoDetalle = protegido
        ? 'El navegador no borrará tus datos automáticamente.'
        : instalada
            ? 'Al estar instalada en la pantalla de inicio, el riesgo de borrado es bajo. Haz copias de seguridad de vez en cuando.'
            : 'Instala la app en la pantalla de inicio (Compartir → Añadir a pantalla de inicio) para que el navegador no borre tus datos, y haz copias de seguridad.';
    // Solo se toca si cambia: así no se vuelve a pintar nada después de mostrar Ajustes
    if (titulo.textContent !== textoTitulo) titulo.textContent = textoTitulo;
    if (detalle.textContent !== textoDetalle) detalle.textContent = textoDetalle;
}

// --- MENÚ Y APARTADOS ---

const PASO_HISTORIAL = 'apartado-ajustes';
let apartadoAbierto = null;

// La clase de la animación se quita al terminar: si se quedara puesta, la animación volvería a empezar cada vez que
// la pestaña Ajustes pasa de oculta a visible (el menú entraba por la izquierda mientras la pestaña lo hacía por la derecha)
function animarEntrada(elemento, clase) {
    elemento.classList.remove('entrar-derecha', 'entrar-izquierda');
    void elemento.offsetWidth;
    elemento.classList.add(clase);
    quitarAlTerminar(elemento, clase);
}

export function quitarAlTerminar(elemento, clase) {
    const quitar = e => {
        if (e && e.target !== elemento) return;
        elemento.classList.remove(clase);
        elemento.removeEventListener('animationend', quitar);
        elemento.removeEventListener('animationcancel', quitar);
    };
    elemento.addEventListener('animationend', quitar);
    elemento.addEventListener('animationcancel', quitar);
    setTimeout(() => quitar(), 600); // por si no llega el evento (pestaña oculta, sin animaciones)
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

// Para los tutoriales (guia.js): qué apartado de Ajustes está abierto y abrir uno
export const apartadoAjustes = () => apartadoAbierto;
export function abrirApartadoAjustes(apartado) {
    if (apartadoAbierto !== apartado) abrirApartado(apartado);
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
    aplicarPaleta(paletaGuardada());

    // Paleta de color: se aplica al momento y se recuerda
    document.getElementById('selector-paleta').addEventListener('click', (e) => {
        const boton = e.target.closest('.tarjeta-paleta');
        if (!boton) return;
        aplicarPaleta(boton.getAttribute('data-paleta'));
        pintarSelectorPaleta();
        resumirApariencia();
    });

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

    // Teclado para el importe: el del móvil (por defecto, sin guardar nada) o el propio de la app
    document.querySelectorAll('[data-grupo="tecladoImporte"] button').forEach(btn => btn.addEventListener('click', () => {
        const valor = btn.getAttribute('data-valor');
        escribir('tecladoImporte', valor === 'app' ? 'app' : null);
        marcarOpcion('tecladoImporte', valor);
        resumirApariencia();
        ayudas.mostrarToast(valor === 'app' ? 'El importe se escribirá con el teclado de la app' : 'El importe se escribirá con el teclado del móvil');
    }));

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

    // Periodo: se aplica al momento (periodos.js avisa a Resumen, Gastos y Grupos para que se vuelvan a pintar)
    document.querySelectorAll('[data-grupo="ciclo"] button').forEach(btn => btn.addEventListener('click', () => {
        const modo = btn.getAttribute('data-valor');
        if (modo === modoCiclo()) return;
        cambiarAjustesPeriodo({ modo });
        ayudas.mostrarToast(modo === 'nomina' ? 'Ahora las cuentas van de nómina a nómina' : 'Ahora las cuentas van por meses naturales');
    }));
    document.getElementById('ajuste-dia-cobro').addEventListener('change', e => cambiarAjustesPeriodo({ dia: e.target.value }));
    document.getElementById('ajuste-categoria-nomina').addEventListener('change', e => cambiarAjustesPeriodo({ categoria: e.target.value }));
    alCambiarPeriodos(() => pintarPeriodo());

    document.getElementById('btn-revisar-sin-vincular').addEventListener('click', () => revisarSinVincular(pintarInversionesAjustes));
    document.querySelectorAll('[data-grupo="importarInversiones"] button').forEach(btn => btn.addEventListener('click', () => {
        const modo = btn.getAttribute('data-valor');
        if (modo === modoImportar()) return;
        cambiarModoImportar(modo);
        pintarInversionesAjustes();
        ayudas.mostrarToast(modo === 'siempre' ? 'Las compras importadas se restarán siempre' : modo === 'nunca' ? 'Las compras importadas no se restarán' : 'Al importar verás un repaso');
    }));

    document.querySelectorAll('.ajustes-menu-fila[data-apartado]').forEach(fila =>
        fila.addEventListener('click', () => abrirApartado(fila.getAttribute('data-apartado'))));
    document.querySelectorAll('.btn-volver-ajustes').forEach(btn => btn.addEventListener('click', volverAlMenuAjustes));
    // Si la app se recarga con un paso de Ajustes en el historial, se quita para empezar en el menú
    if (enPasoDeAjustes()) history.replaceState(null, '');

    renderizarAjustes();
}
