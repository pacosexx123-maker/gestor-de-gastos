// Animación de los totales tras un cambio (guardar, editar, eliminar, deshacer, asignar):
// el número "cuenta" del valor anterior al nuevo y las barras crecen o encogen a la vez.
//
// Los números que se pueden animar llevan data-cifra="clave única" y data-valor="número" (con signo).
// Las barras llevan data-barra="clave" (ancho en %) y los tramos de una barra repartida data-tramo="clave" (flex-grow).
//
//   const antes = capturarCifras();   // antes de cambiar nada
//   ... se guarda y se vuelve a pintar ...
//   animarCifras(antes, { retraso });  // retraso: lo que tarda en cerrarse la ventana
//
// Solo se anima lo que está a la vista (nunca se desplaza la pantalla). Con "reducir movimiento" o
// con el modo discreto no hay animación: los números ya están pintados con su valor nuevo.

import { formatoNumero, modoDiscreto } from './utils.js?v=85';

const DURACION = 800;
const frenar = t => 1 - Math.pow(1 - t, 3); // ease-out

const sinAnimacion = () => modoDiscreto() || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

export function capturarCifras() {
    const cifras = new Map(), barras = new Map(), tramos = new Map();
    document.querySelectorAll('[data-cifra]').forEach(el => cifras.set(el.getAttribute('data-cifra'), Number(el.getAttribute('data-valor'))));
    document.querySelectorAll('[data-barra]').forEach(el => barras.set(el.getAttribute('data-barra'), parseFloat(el.style.width) || 0));
    document.querySelectorAll('[data-tramo]').forEach(el => tramos.set(el.getAttribute('data-tramo'), parseFloat(el.style.flexGrow) || 0));
    return { cifras, barras, tramos };
}

function aLaVista(el) {
    if (el.closest('.oculto')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
}

// Diferencia en formato corto: "−12,50 €" o "+1.850 €"
function textoDiferencia(diferencia) {
    const valor = Math.round(Math.abs(diferencia) * 100) / 100;
    return `${diferencia < 0 ? '−' : '+'}${formatoNumero(valor, Number.isInteger(valor) ? 0 : 2)} €`;
}

// Etiquetas con la diferencia junto a cada número: suben un poco y se desvanecen (en una capa fija: no mueven nada).
// Se mide todo de una vez (primero los números, luego las etiquetas) para no obligar al navegador a recolocar
// la página una vez por cada número.
function mostrarDiferencias(lista) {
    const medidas = lista.map(({ el }) => el.getBoundingClientRect());
    const etiquetas = lista.map(({ diferencia }) => {
        const etiqueta = document.createElement('span');
        etiqueta.className = `cifra-diferencia ${diferencia > 0 ? 'cifra-sube' : 'cifra-baja'}`;
        etiqueta.setAttribute('aria-hidden', 'true');
        etiqueta.textContent = textoDiferencia(diferencia);
        document.body.appendChild(etiqueta);
        return etiqueta;
    });
    const tamanos = etiquetas.map(etiqueta => ({ ancho: etiqueta.offsetWidth, alto: etiqueta.offsetHeight }));
    etiquetas.forEach((etiqueta, i) => colocarDiferencia(etiqueta, medidas[i], tamanos[i]));
}

function colocarDiferencia(etiqueta, r, { ancho, alto }) {
    const izquierda = Math.max(8, Math.min(r.right + 6, window.innerWidth - ancho - 8));
    // A la derecha del número si cabe; si no, encima de él
    const cabeAlLado = r.right + 6 + ancho <= window.innerWidth - 8;
    etiqueta.style.left = `${cabeAlLado ? izquierda : Math.max(8, Math.min(r.right - ancho, window.innerWidth - ancho - 8))}px`;
    etiqueta.style.top = `${cabeAlLado ? r.top + (r.height - alto) / 2 : Math.max(4, r.top - alto - 2)}px`;
    etiqueta.addEventListener('animationend', () => etiqueta.remove());
    setTimeout(() => etiqueta.remove(), 1600); // por si no llega animationend
}

// Prepara un número: lo deja con el valor anterior y devuelve la función que lo hace contar hasta el nuevo
function prepararCifra(el, de, a) {
    const finalHTML = el.innerHTML;
    const grande = el.getAttribute('data-formato') === 'grande'; // la cifra de ahorro de Resumen: "1.850<span>,00 €</span>"
    const plantilla = el.textContent.replace(/\d[\d.]*(?:,\d+)?/, '§');
    const pintar = v => {
        if (grande) {
            const [entero, decimales] = formatoNumero(Math.abs(v), 2).split(',');
            el.innerHTML = `${v < -0.005 ? '−' : ''}${entero}<span>,${decimales} €</span>`;
        } else {
            el.textContent = plantilla.replace('§', formatoNumero(Math.abs(v), 2));
        }
    };
    pintar(de);
    const clase = a > de ? 'cifra-sube' : 'cifra-baja';
    let terminada = false;
    const terminar = () => {
        if (terminada) return;
        terminada = true;
        el.innerHTML = finalHTML;
        el.classList.remove(clase); // el color vuelve al suyo con una transición corta
        setTimeout(() => el.classList.remove('cifra-contando'), 400);
    };
    // La etiqueta con la diferencia la pone animarCifras para todos los números a la vez
    const arrancar = () => {
        el.classList.add('cifra-contando', clase);
        const inicio = performance.now();
        const paso = ahora => {
            if (terminada) return;
            const t = Math.min(1, (ahora - inicio) / DURACION);
            if (t < 1) {
                pintar(de + (a - de) * frenar(t));
                requestAnimationFrame(paso);
            } else terminar();
        };
        requestAnimationFrame(paso);
    };
    return { el, diferencia: a - de, arrancar, terminar };
}

export function animarCifras(antes, { retraso = 0 } = {}) {
    if (!antes || sinAnimacion()) return;
    const arranques = [];

    document.querySelectorAll('[data-cifra]').forEach(el => {
        const clave = el.getAttribute('data-cifra');
        if (!antes.cifras.has(clave)) return;
        const de = antes.cifras.get(clave);
        const a = Number(el.getAttribute('data-valor'));
        if (!Number.isFinite(de) || !Number.isFinite(a) || Math.abs(a - de) < 0.005 || el.closest('.oculto')) return;
        arranques.push(prepararCifra(el, de, a));
    });

    // Barras y tramos: se ponen como estaban, sin transición, y al arrancar vuelven a su medida nueva
    const medidas = [];
    document.querySelectorAll('[data-barra]').forEach(el => {
        const clave = el.getAttribute('data-barra');
        const nuevo = parseFloat(el.style.width) || 0;
        if (!antes.barras.has(clave) || Math.abs(antes.barras.get(clave) - nuevo) < 0.05 || el.closest('.oculto')) return;
        medidas.push({ el, propiedad: 'width', de: `${antes.barras.get(clave)}%`, a: el.style.width });
    });
    document.querySelectorAll('[data-tramo]').forEach(el => {
        const clave = el.getAttribute('data-tramo');
        const nuevo = parseFloat(el.style.flexGrow) || 0;
        const anterior = antes.tramos.has(clave) ? antes.tramos.get(clave) : 0; // un tramo nuevo crece desde cero
        if (Math.abs(anterior - nuevo) < 0.005 || el.closest('.oculto')) return;
        medidas.push({ el, propiedad: 'flexGrow', de: String(anterior), a: el.style.flexGrow });
    });
    medidas.forEach(m => { m.el.style.transition = 'none'; m.el.style[m.propiedad] = m.de; });
    if (!arranques.length && !medidas.length) return;

    let arrancado = false;
    const ponerMedidas = () => medidas.forEach(m => { m.el.style.transition = ''; m.el.style[m.propiedad] = m.a; });
    // Dos fotogramas: en el primero el navegador pinta los valores anteriores y en el siguiente arranca todo.
    // Qué está a la vista se mira ahí, con la página ya colocada: medir en medio del toque obligaría al navegador
    // a colocarla antes de tiempo. Lo que no se ve pasa directamente a su valor nuevo.
    setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (arrancado) return;
        arrancado = true;
        const vistas = arranques.filter(c => aLaVista(c.el));
        arranques.filter(c => !vistas.includes(c)).forEach(c => c.terminar());
        const sinVer = medidas.filter(m => !aLaVista(m.el.parentElement));
        sinVer.forEach(m => { m.el.style[m.propiedad] = m.a; });
        if (sinVer.length) setTimeout(() => sinVer.forEach(m => { m.el.style.transition = ''; }), 50);
        medidas.filter(m => !sinVer.includes(m)).forEach(m => { m.el.style.transition = ''; m.el.style[m.propiedad] = m.a; });
        vistas.forEach(c => c.arrancar());
        if (vistas.length) mostrarDiferencias(vistas);
    })), retraso);
    // Red de seguridad: si el navegador no pinta (la app pasa a segundo plano…), todo acaba en su valor nuevo igualmente
    setTimeout(() => {
        if (!arrancado) ponerMedidas();
        arrancado = true;
        arranques.forEach(c => c.terminar());
    }, retraso + DURACION + 300);
}

// Atajo: captura, hace el cambio y anima
export function conAnimacion(cambio, opciones) {
    const antes = capturarCifras();
    const resultado = cambio();
    animarCifras(antes, opciones);
    return resultado;
}
