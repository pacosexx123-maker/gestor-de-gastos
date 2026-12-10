// Editar las tarjetas de Gastos > Grupos desde ahí mismo: grupos, tarjetas combinadas y grupos de cuentas
// independientes. El botón "⋯" (o mantener pulsada sin arrastrar) abre un menú con Editar, Límite (poner, cambiar
// o quitar, en un panel pequeño), Tamaño (Pequeño / Ancho) y Eliminar (no en Inversión). Eliminar la tarjeta de una
// cuenta independiente no borra la cuenta ni sus movimientos, y se recupera desde Editar cuenta. La de un apartado
// (Hogar) tiene Editar (nombre, icono y límite), Límite y Tamaño; no se elimina desde aquí.
// Tocar la tarjeta lleva a la Lista.

import { leerImporte } from './utils.js?v=93';
import { esModoNomina } from './periodos.js?v=93';
import {
    grupoPorId, combinadaPorId, formulaCombinada, abrirGrupo, fijarLimiteGrupo, puedeEliminarGrupo, eurosCortos,
    tamanoTarjeta, fijarTamanoTarjeta, tarjetaApartado, fijarLimiteApartado
} from './grupos.js?v=93';
import { abrirCombinada, pedirEliminarCombinada, fijarLimiteCombinada } from './combinadas.js?v=93';

const ATAJOS = [50, 100, 150]; // como en el panel de los grupos y de las combinadas
const $ = id => document.getElementById(id);
let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, alCambiar
let enMenu = null;   // { id, opciones }
let limite = null;   // { id, valor, otro }

// La tarjeta: { tipo: 'grupo' | 'cuenta' | 'combinada' | 'apartado', tarjeta }
function tarjetaPorId(id) {
    const a = tarjetaApartado(id);
    if (a) return { tipo: 'apartado', tarjeta: a };
    const g = grupoPorId(id);
    if (g) return { tipo: g.cuenta ? 'cuenta' : 'grupo', tarjeta: g };
    const c = combinadaPorId(id);
    return c ? { tipo: 'combinada', tarjeta: c } : null;
}

// --- MENÚ ---

export function abrirMenuTarjeta(id, opciones = {}) {
    const t = tarjetaPorId(id);
    if (!t) return;
    enMenu = { id, opciones };
    $('acciones-tarjeta-titulo').textContent = t.tarjeta.nombre;
    $('acciones-tarjeta-formula').textContent = t.tipo === 'combinada' ? formulaCombinada(t.tarjeta)
        : t.tipo === 'cuenta' ? 'Grupo de una cuenta con saldo independiente'
        : t.tipo === 'apartado' ? 'Apartado: gasto que va aparte' : 'Grupo de gasto';
    const eliminar = t.tipo === 'combinada' || t.tipo === 'cuenta' || (t.tipo === 'grupo' && puedeEliminarGrupo(id));
    $('btn-accion-eliminar').classList.toggle('oculto', !eliminar);
    const limite = t.tarjeta.limite > 0 ? t.tarjeta.limite : null;
    $('acciones-tarjeta-limite').textContent = limite ? `${eurosCortos(limite, true)} ${esModoNomina() ? 'por ciclo' : 'al mes'} · cambiar o quitar` : 'Sin límite · poner uno';
    pintarTamano(id);
    ayudas.abrirModal($('modal-acciones-tarjeta'));
}

function pintarTamano(id) {
    const actual = tamanoTarjeta(id);
    document.querySelectorAll('.acciones-tamano-opciones [data-tamano]').forEach(b => {
        const activo = b.getAttribute('data-tamano') === actual;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
}

// Pequeño (un cuadrado de la cuadrícula) o Ancho (las 2 columnas). Se ve al momento detrás del menú.
function cambiarTamano(tamano) {
    if (!enMenu || tamanoTarjeta(enMenu.id) === tamano) return;
    fijarTamanoTarjeta(enMenu.id, tamano);
    pintarTamano(enMenu.id);
    ayudas.alCambiar();
}

function editar({ id, opciones }) {
    const t = tarjetaPorId(id);
    if (!t) return;
    if (t.tipo === 'combinada') abrirCombinada(id, opciones);
    else abrirGrupo(id);
}

function eliminar({ id }) {
    const t = tarjetaPorId(id);
    if (!t) return;
    if (t.tipo === 'combinada') pedirEliminarCombinada(id);
    else if (t.tipo === 'cuenta') {
        if (confirm(`¿Quitar la tarjeta "${t.tarjeta.nombre}" de Gastos?\n\nLa cuenta y sus movimientos no se borran. Puedes volver a ponerla desde Editar cuenta.`)) ayudas.quitarTarjetaCuenta(t.tarjeta.cuenta);
    }
    // Un grupo pregunta a qué grupo pasan sus categorías (en su panel)
    else if (t.tipo === 'grupo' && puedeEliminarGrupo(id)) abrirGrupo(id, { borrar: true });
}

// --- PANEL DEL LÍMITE ---

export function abrirLimiteTarjeta(id) {
    const t = tarjetaPorId(id);
    if (!t) return;
    const actual = t.tarjeta.limite > 0 ? t.tarjeta.limite : null;
    limite = { id, valor: actual || ATAJOS[1], otro: !!actual && !ATAJOS.includes(actual), tenia: !!actual };
    $('limite-tarjeta-titulo').textContent = `Límite de ${t.tarjeta.nombre}`;
    $('limite-tarjeta-texto').textContent = `${esModoNomina() ? 'Por ciclo' : 'Al mes'}${actual ? ` · ahora, ${eurosCortos(actual, true)}` : ' · ahora no tiene'}.${t.tipo === 'apartado' ? '' : ' Te avisamos al llegar al 80 %.'}`;
    $('limite-tarjeta-otro').value = limite.otro ? String(actual).replace('.', ',') : '';
    $('btn-quitar-limite-tarjeta').classList.toggle('oculto', !actual);
    pintarLimite();
    ayudas.abrirModal($('modal-limite-tarjeta'));
}

function leerValor() {
    if (!limite.otro) return limite.valor;
    const v = leerImporte($('limite-tarjeta-otro').value);
    return v > 0 ? Math.round(v * 100) / 100 : NaN;
}

function pintarLimite() {
    $('limite-tarjeta-atajos').innerHTML = ATAJOS.map(v => {
        const activo = !limite.otro && limite.valor === v;
        return `<button type="button" class="grupo-atajo${activo ? ' activo' : ''}" data-limite="${v}" aria-pressed="${activo}">${v} €</button>`;
    }).join('') + `<button type="button" class="grupo-atajo${limite.otro ? ' activo' : ''}" data-limite="otro" aria-pressed="${limite.otro}">Otro</button>`;
    $('limite-tarjeta-otro-campo').classList.toggle('oculto', !limite.otro);
    $('btn-guardar-limite-tarjeta').disabled = Number.isNaN(leerValor());
}

function guardarLimite(valor) {
    const t = tarjetaPorId(limite.id);
    if (!t) return;
    if (t.tipo === 'combinada') fijarLimiteCombinada(t.tarjeta.id, valor);
    else if (t.tipo === 'apartado') { fijarLimiteApartado(t.tarjeta.id, valor); ayudas.alCambiar(); }
    else { fijarLimiteGrupo(t.tarjeta.id, valor); ayudas.alCambiar(); }
    ayudas.cerrarModal($('modal-limite-tarjeta'));
    ayudas.mostrarToast(valor ? `Límite de ${t.tarjeta.nombre}: ${eurosCortos(valor, true)}` : `${t.tarjeta.nombre}, sin límite`);
}

// --- ARRANQUE ---

export function iniciarTarjetasGastos(funcionesAyuda) {
    ayudas = funcionesAyuda;
    const menu = $('modal-acciones-tarjeta');
    const tras = accion => () => {
        const datos = enMenu;
        ayudas.cerrarModal(menu);
        if (datos) setTimeout(() => accion(datos), 50); // la ventana nueva, cuando el menú ya se ha cerrado
    };
    $('btn-accion-editar').addEventListener('click', tras(editar));
    $('btn-accion-limite').addEventListener('click', tras(({ id }) => abrirLimiteTarjeta(id)));
    $('btn-accion-eliminar').addEventListener('click', tras(eliminar));
    menu.querySelector('.acciones-tamano-opciones').addEventListener('click', e => {
        const b = e.target.closest('[data-tamano]');
        if (b) cambiarTamano(b.getAttribute('data-tamano'));
    });
    menu.querySelector('.btn-cerrar').addEventListener('click', () => ayudas.cerrarModal(menu));
    menu.addEventListener('click', e => { if (e.target === menu) ayudas.cerrarModal(menu); });

    const panel = $('modal-limite-tarjeta');
    $('limite-tarjeta-atajos').addEventListener('click', e => {
        const b = e.target.closest('[data-limite]');
        if (!b) return;
        limite.otro = b.getAttribute('data-limite') === 'otro';
        if (!limite.otro) limite.valor = Number(b.getAttribute('data-limite'));
        pintarLimite();
        if (limite.otro) $('limite-tarjeta-otro').focus();
    });
    $('limite-tarjeta-otro').addEventListener('input', pintarLimite);
    $('formulario-limite-tarjeta').addEventListener('submit', e => {
        e.preventDefault();
        const valor = leerValor();
        if (Number.isNaN(valor)) return $('limite-tarjeta-otro').focus();
        guardarLimite(valor);
    });
    $('btn-quitar-limite-tarjeta').addEventListener('click', () => guardarLimite(null));
    panel.querySelector('.btn-cerrar').addEventListener('click', () => ayudas.cerrarModal(panel));
    panel.addEventListener('click', e => { if (e.target === panel) ayudas.cerrarModal(panel); });
}

