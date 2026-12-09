// Configuración inicial guiada: cuentas, nómina y ciclo, grupos y apariencia, y al final "¡Listo!" con un botón
// para apuntar el primer gasto. Todo es opcional: cada paso se puede saltar y se puede repetir desde Ajustes >
// Cómo funciona la app. Se ofrece al terminar la bienvenida solo si la app aún no tiene datos.
//
// Usa lo mismo que el resto de la app: la ventana de "Añadir cuenta" del Resumen, los ajustes del periodo, el
// límite de los grupos y la paleta y el tema de Ajustes > Apariencia.

import { todasLasCuentas, saldoDeCuenta } from './cuentas-independientes.js?v=83';
import { abrirCuentaNueva } from './resumen.js?v=83';
import { cambiarAjustesPeriodo, modoCiclo, diaCobro } from './periodos.js?v=83';
import { obtenerGrupos, categoriasDeGrupo, fijarLimiteGrupo, ID_INVERSION } from './grupos.js?v=83';
import { PALETAS, paletaActual, cambiarPaleta, temaGuardado, cambiarTema } from './ajustes.js?v=83';
import { escaparHTML, formatoEuros, leerImporte } from './utils.js?v=83';
import { leerDato } from './datos.js?v=83';

const $ = id => document.getElementById(id);
const pantalla = $('pantalla-configuracion');
const PASOS = ['cuentas', 'nomina', 'grupos', 'apariencia', 'listo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, abrirFormularioGasto, alCambiar
let actual = 0;
let nomina = { cobra: null, dia: 25, modo: 'mes' };
let aparienciaInicial = null; // para dejarla como estaba si se salta el paso

// ¿La app ya tiene datos? (entonces no se ofrece al terminar la bienvenida)
export function appConDatos() {
    const hay = nombre => { const v = leerDato(nombre); return Array.isArray(v) && v.length > 0; };
    let inversiones = [];
    try { inversiones = JSON.parse(localStorage.getItem('inversiones') || '[]'); } catch (error) { /* dato dañado */ }
    return ['movimientos', 'cuentas', 'objetivos'].some(hay) || (Array.isArray(inversiones) && inversiones.length > 0);
}

// --- PASO 1: CUENTAS ---

function pintarCuentas() {
    const cuentas = todasLasCuentas();
    $('config-lista-cuentas').innerHTML = cuentas.length
        ? cuentas.map(c => `<div class="config-fila"><span class="config-fila-nombre">${escaparHTML(c.nombre)}${c.uso === 'independiente' ? ' <small>Saldo independiente</small>' : ''}</span><b>${formatoEuros(saldoDeCuenta(c.id))}</b></div>`).join('')
        : '<p class="config-vacio">Aún no has añadido ninguna cuenta.</p>';
    $('config-anadir-cuenta').textContent = cuentas.length ? '+ Añadir otra cuenta' : '+ Añadir una cuenta';
}

// --- PASO 2: NÓMINA Y CICLO ---

const fechaCorta = f => `${f.getDate()} de ${MESES[f.getMonth()]}`;

// El periodo de hoy con lo elegido (en el modo nómina, como si la nómina llegara el día de cobro)
function textoEjemploCiclo() {
    const hoy = new Date();
    if (nomina.modo !== 'nomina') {
        const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
        return `Por ejemplo, este mes va del 1 al ${fechaCorta(fin)}.`;
    }
    const diaEn = (anio, mes) => new Date(anio, mes, Math.min(nomina.dia, new Date(anio, mes + 1, 0).getDate()));
    let inicio = diaEn(hoy.getFullYear(), hoy.getMonth());
    if (inicio > hoy) inicio = diaEn(hoy.getFullYear(), hoy.getMonth() - 1);
    const siguiente = diaEn(inicio.getFullYear(), inicio.getMonth() + 1);
    const fin = new Date(siguiente.getFullYear(), siguiente.getMonth(), siguiente.getDate() - 1);
    return `Por ejemplo, ahora irías del ${fechaCorta(inicio)} al ${fechaCorta(fin)}. Cuando apuntes la nómina, el ciclo empezará ese día.`;
}

function marcar(contenedor, valor, atributo = 'aria-pressed') {
    contenedor.querySelectorAll('[data-valor]').forEach(b => {
        const activo = b.getAttribute('data-valor') === valor;
        b.classList.toggle('activo', activo);
        b.setAttribute(atributo, String(activo));
    });
}

function pintarNomina() {
    marcar($('config-nomina'), nomina.cobra === null ? '' : nomina.cobra ? 'si' : 'no');
    $('config-nomina-detalle').classList.toggle('oculto', !nomina.cobra);
    $('config-dia-cobro').value = String(nomina.dia);
    marcar($('config-modo'), nomina.modo, 'aria-checked');
    $('config-ejemplo-ciclo').textContent = textoEjemploCiclo();
}

function guardarNomina() {
    if (nomina.cobra === null) return;
    if (!nomina.cobra) cambiarAjustesPeriodo({ modo: 'mes' });
    else cambiarAjustesPeriodo({ modo: nomina.modo, dia: nomina.dia });
}

// --- PASO 3: GRUPOS ---

function pintarGrupos() {
    $('config-grupos').innerHTML = obtenerGrupos().map(g => {
        const categorias = g.id === ID_INVERSION ? 'Lo que apartas para invertir' : categoriasDeGrupo(g.id).join(', ') || 'Sin categorías';
        const campo = `config-limite-${escaparHTML(g.id)}`;
        return `<div class="config-grupo">
            <span class="config-grupo-color" style="background:${escaparHTML(g.color)}" aria-hidden="true"></span>
            <span class="config-grupo-texto"><b id="${campo}-nombre">${escaparHTML(g.nombre)}</b><small>${escaparHTML(categorias)}</small></span>
            <label class="config-limite"><input type="text" inputmode="decimal" id="${campo}" data-grupo="${escaparHTML(g.id)}" value="${g.limite ? String(g.limite).replace('.', ',') : ''}" placeholder="Sin límite" aria-labelledby="${campo}-nombre ${campo}-texto" autocomplete="off"><span id="${campo}-texto">€ al mes</span></label>
        </div>`;
    }).join('');
}

function guardarGrupos() {
    let cambiados = 0;
    $('config-grupos').querySelectorAll('input[data-grupo]').forEach(input => {
        const id = input.getAttribute('data-grupo');
        const texto = input.value.trim();
        const limite = texto ? leerImporte(texto) : null;
        if (texto && !(limite > 0)) return;
        const grupo = obtenerGrupos().find(g => g.id === id);
        if (!grupo || (grupo.limite || null) === (limite || null)) return;
        fijarLimiteGrupo(id, limite);
        cambiados++;
    });
    if (cambiados && ayudas.alCambiar) ayudas.alCambiar();
}

// --- PASO 4: APARIENCIA ---

function pintarApariencia() {
    const elegida = paletaActual();
    const muestras = (p, modo) => p[modo].map((c, i) => `--m-${['fondo', 'suave', 'acento', 'texto'][i]}-${modo}: ${c}`).join('; ');
    $('config-paletas').innerHTML = PALETAS.map(p => `<button type="button" class="tarjeta-paleta" role="radio" data-paleta="${p.id}"
        aria-checked="${p.id === elegida}" style="${muestras(p, 'claro')}; ${muestras(p, 'oscuro')}">
        <span>${p.nombre}</span>
        <span class="paleta-muestras" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="paleta-check" aria-hidden="true"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg></span>
    </button>`).join('');
    marcar($('config-tema'), temaGuardado());
}

function dejarApariencia() {
    if (!aparienciaInicial) return;
    if (paletaActual() !== aparienciaInicial.paleta) cambiarPaleta(aparienciaInicial.paleta);
    if (temaGuardado() !== aparienciaInicial.tema) cambiarTema(aparienciaInicial.tema);
}

// --- NAVEGACIÓN ---

function irA(indice) {
    actual = Math.max(0, Math.min(PASOS.length - 1, indice));
    const paso = PASOS[actual];
    pantalla.querySelectorAll('.config-pantalla').forEach(p => {
        const visible = p.getAttribute('data-paso') === paso;
        p.classList.toggle('oculto', !visible);
        if (visible) {
            p.classList.remove('entrar-derecha');
            void p.offsetWidth;
            p.classList.add('entrar-derecha');
        }
    });
    const listo = paso === 'listo';
    $('config-paso').textContent = listo ? '¡Hecho!' : `Paso ${actual + 1} de 4`;
    [...$('config-progreso').children].forEach((punto, i) => punto.classList.toggle('activo', i <= actual));
    $('config-salir').classList.toggle('invisible', listo);
    $('config-saltar-paso').textContent = listo ? 'Ir a la app' : 'Saltar este paso';
    $('config-siguiente').textContent = listo ? 'Añadir mi primer gasto' : 'Siguiente';
    if (paso === 'cuentas') pintarCuentas();
    if (paso === 'nomina') pintarNomina();
    if (paso === 'grupos') pintarGrupos();
    if (paso === 'apariencia') { aparienciaInicial = { paleta: paletaActual(), tema: temaGuardado() }; pintarApariencia(); }
    pantalla.setAttribute('aria-labelledby', `config-titulo-${paso}`);
    $('config-cuerpo').scrollTop = 0;
}

function siguiente() {
    const paso = PASOS[actual];
    if (paso === 'nomina') guardarNomina();
    if (paso === 'grupos') guardarGrupos();
    if (paso === 'listo') return cerrar(true);
    irA(actual + 1);
}

function saltar() {
    const paso = PASOS[actual];
    if (paso === 'apariencia') dejarApariencia();
    if (paso === 'listo') return cerrar(false);
    irA(actual + 1);
}

export function abrirConfiguracionInicial() {
    try { localStorage.setItem('configInicialVista', '1'); } catch (error) { /* sin acceso */ }
    const modo = modoCiclo();
    nomina = { cobra: modo === 'nomina' ? true : null, dia: diaCobro(), modo, modoElegido: modo === 'nomina' };
    aparienciaInicial = null;
    irA(0);
    ayudas.abrirModal(pantalla);
    $('config-siguiente').focus({ preventScroll: true });
}

// conGasto: "Añadir mi primer gasto" (en otra tarea, para que cerrar el formulario no vuelva aquí)
function cerrar(conGasto) {
    ayudas.cerrarModal(pantalla);
    if (conGasto) setTimeout(() => ayudas.abrirFormularioGasto({}), 0);
}

export function iniciarConfiguracionInicial(funciones) {
    ayudas = funciones;
    $('config-dia-cobro').innerHTML = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">Día ${i + 1}</option>`).join('');
    $('config-siguiente').addEventListener('click', siguiente);
    $('config-saltar-paso').addEventListener('click', saltar);
    $('config-salir').addEventListener('click', () => {
        if (PASOS[actual] === 'apariencia') dejarApariencia();
        cerrar(false);
    });
    $('config-anadir-cuenta').addEventListener('click', () => abrirCuentaNueva());
    document.addEventListener('app:cuenta-creada', () => { if (!pantalla.classList.contains('oculto')) pintarCuentas(); });
    $('config-nomina').addEventListener('click', e => {
        const b = e.target.closest('[data-valor]');
        if (!b) return;
        nomina.cobra = b.getAttribute('data-valor') === 'si';
        if (nomina.cobra && !nomina.modoElegido) nomina.modo = 'nomina'; // quien cobra nómina suele querer contar así
        pintarNomina();
    });
    $('config-dia-cobro').addEventListener('change', e => { nomina.dia = Number(e.target.value) || 25; pintarNomina(); });
    $('config-modo').addEventListener('click', e => {
        const b = e.target.closest('[data-valor]');
        if (b) { nomina.modo = b.getAttribute('data-valor'); nomina.modoElegido = true; pintarNomina(); }
    });
    $('config-paletas').addEventListener('click', e => {
        const b = e.target.closest('[data-paleta]');
        if (!b) return;
        cambiarPaleta(b.getAttribute('data-paleta'));
        pintarApariencia();
    });
    $('config-tema').addEventListener('click', e => {
        const b = e.target.closest('[data-valor]');
        if (!b) return;
        cambiarTema(b.getAttribute('data-valor'));
        marcar($('config-tema'), b.getAttribute('data-valor'));
    });
    $('btn-repetir-configuracion').addEventListener('click', abrirConfiguracionInicial);
}
