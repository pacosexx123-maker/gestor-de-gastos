// Calendario propio de la app para elegir fechas (en Safari del iPhone el selector nativo oculto no se abre).
// Panel desde abajo con el mes, flechas para cambiar de mes, días de lunes a domingo, hoy marcado y el elegido en
// el color de acento.
//
// Los campos de fecha siguen siendo <input> (ocultos) con su valor 'AAAA-MM-DD', así el resto de la app los lee y
// escucha igual: al elegir un día se pone el valor y se lanzan 'input' y 'change'.
//  - campoFecha(input): pone al lado un botón con la fecha elegida que abre el calendario.
//  - abrirCalendario(input): lo abre directamente (los paneles de fecha del formulario y de los traspasos).

const $ = id => document.getElementById(id);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DESCRIPTOR_VALOR = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

let ayudas = {}; // abrirModal, cerrarModal
let abierto = null; // { input, anio, mes }

const dos = n => String(n).padStart(2, '0');
const texto = (anio, mes, dia) => `${anio}-${dos(mes + 1)}-${dos(dia)}`;
const esFecha = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
function hoy() { const d = new Date(); return texto(d.getFullYear(), d.getMonth(), d.getDate()); }

// "Hoy", "Ayer" o "3 dic 2026"
export function textoFecha(valor) {
    if (!esFecha(valor)) return '';
    const ayer = new Date(); ayer.setDate(ayer.getDate() - 1);
    if (valor === hoy()) return 'Hoy';
    if (valor === texto(ayer.getFullYear(), ayer.getMonth(), ayer.getDate())) return 'Ayer';
    const [a, m, d] = valor.split('-').map(Number);
    return `${d} ${MESES_CORTOS[m - 1]} ${a}`;
}

function pintar() {
    const { input, anio, mes } = abierto;
    const elegido = input.value;
    const deHoy = hoy();
    const min = esFecha(input.min) ? input.min : '';
    const max = esFecha(input.max) ? input.max : '';
    $('cal-titulo').textContent = `${MESES[mes][0].toUpperCase()}${MESES[mes].slice(1)} ${anio}`;
    const hueco = (new Date(anio, mes, 1).getDay() + 6) % 7; // lunes = 0
    const dias = new Date(anio, mes + 1, 0).getDate();
    let html = '<span aria-hidden="true"></span>'.repeat(hueco);
    for (let d = 1; d <= dias; d++) {
        const valor = texto(anio, mes, d);
        const fuera = (min && valor < min) || (max && valor > max);
        const clases = ['cal-dia', valor === deHoy ? 'hoy' : '', valor === elegido ? 'elegido' : ''].filter(Boolean).join(' ');
        html += `<button type="button" class="${clases}" data-fecha="${valor}" aria-pressed="${valor === elegido}"${fuera ? ' disabled' : ''}
            aria-label="${d} de ${MESES[mes]} de ${anio}${valor === deHoy ? ', hoy' : ''}">${d}</button>`;
    }
    $('cal-dias').innerHTML = html;
    $('cal-anterior').disabled = !!min && texto(anio, mes, 1) <= min;
    $('cal-siguiente').disabled = !!max && texto(anio, mes, dias) >= max;
    $('cal-hoy').disabled = (min && deHoy < min) || (max && deHoy > max);
    $('cal-quitar').classList.toggle('oculto', !input.hasAttribute('data-opcional') || !input.value);
}

export function abrirCalendario(input) {
    const base = esFecha(input.value) ? input.value : hoy();
    abierto = { input, anio: Number(base.slice(0, 4)), mes: Number(base.slice(5, 7)) - 1 };
    pintar();
    ayudas.abrirModal($('modal-calendario'));
    const foco = $('cal-dias').querySelector('.elegido') || $('cal-dias').querySelector('.hoy');
    if (foco) foco.focus({ preventScroll: true });
}

function elegir(valor) {
    const { input } = abierto;
    ayudas.cerrarModal($('modal-calendario'));
    abierto = null;
    input.value = valor;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

function cambiarMes(paso) {
    const fecha = new Date(abierto.anio, abierto.mes + paso, 1);
    abierto.anio = fecha.getFullYear();
    abierto.mes = fecha.getMonth();
    pintar();
}

// El campo pasa a ser un botón con la fecha (el <input> se queda oculto con el valor)
export function campoFecha(input, { opcional = false, vacio = 'Elegir fecha' } = {}) {
    input.type = 'hidden';
    if (opcional) input.setAttribute('data-opcional', '');
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.id = `${input.id}-boton`;
    boton.className = 'campo-fecha';
    boton.setAttribute('aria-haspopup', 'dialog');
    input.insertAdjacentElement('afterend', boton);
    const etiqueta = document.querySelector(`label[for="${input.id}"]`);
    if (etiqueta) etiqueta.htmlFor = boton.id;
    const repintar = () => {
        boton.textContent = textoFecha(input.value) || vacio;
        boton.classList.toggle('activo', input.classList.contains('activo'));
        boton.classList.toggle('vacio', !input.value);
    };
    // Cuando la app pone el valor desde el código, el botón se actualiza
    Object.defineProperty(input, 'value', {
        configurable: true,
        get() { return DESCRIPTOR_VALOR.get.call(this); },
        set(v) { DESCRIPTOR_VALOR.set.call(this, v); repintar(); }
    });
    new MutationObserver(repintar).observe(input, { attributes: true, attributeFilter: ['class'] });
    boton.addEventListener('click', () => abrirCalendario(input));
    repintar();
    return boton;
}

export function iniciarCalendario(funciones) {
    ayudas = funciones;
    $('cal-anterior').addEventListener('click', () => cambiarMes(-1));
    $('cal-siguiente').addEventListener('click', () => cambiarMes(1));
    $('cal-dias').addEventListener('click', e => {
        const dia = e.target.closest('[data-fecha]');
        if (dia && !dia.disabled && abierto) elegir(dia.getAttribute('data-fecha'));
    });
    $('cal-hoy').addEventListener('click', () => { if (abierto) elegir(hoy()); });
    $('cal-quitar').addEventListener('click', () => { if (abierto) elegir(''); });
    $('cal-cerrar').addEventListener('click', () => { abierto = null; ayudas.cerrarModal($('modal-calendario')); });
    ['inv-fecha', 'ap-fecha', 'r-evo-desde', 'r-evo-hasta'].forEach(id => { if ($(id)) campoFecha($(id)); });
    if ($('objetivo-fecha')) campoFecha($('objetivo-fecha'), { opcional: true, vacio: 'Sin fecha límite' });
}
