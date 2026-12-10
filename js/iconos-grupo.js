// Tarjetas de Gastos > Grupos: el icono de cada grupo (se elige en Editar grupo y se guarda en el grupo, campo
// "icono") y el degradado de color de la tarjeta, con el texto en blanco y contraste AA asegurado.

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

// Iconos que se pueden elegir (en este orden en Editar grupo). Línea, trazo 1,6 (en el CSS).
export const ICONOS_GRUPO = {
    casa: { nombre: 'Casa', d: 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6' },
    monedero: { nombre: 'Monedero', d: 'M4 8h14a2 2 0 0 1 2 2v8H4zM4 8l10-4 2 4M16 13h2' },
    bolsa: { nombre: 'Bolsa de tienda', d: 'M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0M9 11v.01M15 11v.01' },
    grafica: { nombre: 'Gráfica', d: 'M4 18l5-5 4 3 7-8M15 8h5v5' },
    carrito: { nombre: 'Carrito', d: 'M3 4h2l2.4 11h10.2L20 8H6.2M9.5 19.5h.01M16.5 19.5h.01' },
    coche: { nombre: 'Coche', d: 'M5 16V12l2-5h10l2 5v4zM3 16h18M7 16v3M17 16v3M7.5 12.5h.01M16.5 12.5h.01' },
    avion: { nombre: 'Avión', d: 'M2 13l20-8-6 15-4-6zM12 14l4-5' },
    regalo: { nombre: 'Regalo', d: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1-3-5-4-5-1.5S10 7 12 7zM12 7c1-3 5-4 5-1.5S14 7 12 7' },
    corazon: { nombre: 'Corazón', d: 'M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.3 12 20 12 20z' },
    salud: { nombre: 'Salud', d: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z' },
    educacion: { nombre: 'Educación', d: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5M22 9v5' },
    mascota: { nombre: 'Mascota', d: 'M12 13c-3 0-5 3-5 5s2 2 5 2 5 0 5-2-2-5-5-5zM5 10.5h.01M9 6.5h.01M15 6.5h.01M19 10.5h.01' },
    ocio: { nombre: 'Ocio', d: 'M3 6h18v12H3zM8 6v12M16 6v12M3 10h5M3 14h5M16 10h5M16 14h5' },
    ropa: { nombre: 'Ropa', d: 'M9 4l3 2 3-2 5 3-2 4-2-1v10H8V10l-2 1-2-4z' },
    hogar: { nombre: 'Hogar', d: 'M4 12v-2a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2M3 12h18v5H3zM5 17v2M19 17v2' },
    otros: { nombre: 'Otros', d: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z' },
    cartera: { nombre: 'Cartera', d: 'M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7M16 14h.01' }
};
const ICONO_COMBINADA = 'M12 3a9 9 0 1 0 9 9h-9zM15 2.5A8 8 0 0 1 21.5 9H15z';

// Icono por defecto: el de los grupos de siempre, la cartera en los de cuentas y "otros" en los demás
const POR_DEFECTO = { fijos: 'casa', dia: 'monedero', caprichos: 'bolsa', inversion: 'grafica' };
export function iconoPorDefecto(g) {
    if (g && g.apartado) return g.apartado === 'hogar' ? 'hogar' : 'otros'; // los apartados: Hogar, su icono de hogar
    return g && g.cuenta ? 'cartera' : (POR_DEFECTO[g && g.id] || 'otros');
}
export const iconoValido = icono => Object.prototype.hasOwnProperty.call(ICONOS_GRUPO, icono);
export const htmlIcono = icono => svg((ICONOS_GRUPO[icono] || ICONOS_GRUPO.otros).d);

// El icono grande de fondo de la tarjeta (detrás del texto)
export function htmlIconoFondo(tarjeta, combinada = false) {
    const d = combinada ? ICONO_COMBINADA : (ICONOS_GRUPO[tarjeta.icono] || ICONOS_GRUPO[iconoPorDefecto(tarjeta)]).d;
    return `<span class="g-icono-fondo" aria-hidden="true">${svg(d)}</span>`;
}

// --- DEGRADADO Y CONTRASTE ---

const BLANCO = [255, 255, 255];
const CORAL = [255, 210, 196]; // #ffd2c4: lo que se pasa del límite
const aRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const aHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const oscurecer = (rgb, k) => rgb.map(v => v * (1 - k));
const mezclar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t); // t: cuánto de b
function luminancia(rgb) {
    const [r, g, b] = rgb.map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a, b) {
    const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
}

// Contraste del texto blanco sobre un fondo (todos los textos de la tarjeta son blancos al 100 %; el coral solo en la
// cifra grande de la tarjeta principal, que es texto grande y le basta 3:1)
const MINIMO = 4.55; // 4,5:1 (nombre y textos pequeños) con un poco de margen por el redondeo
const llega = fondo => contraste(BLANCO, fondo) >= MINIMO && contraste(CORAL, fondo) >= 3.05;

const cache = new Map();
// { desde, hasta }: el degradado a 140°, del color un 5 % más claro (o tal cual) al color oscurecido un 25 %. Se mide
// sobre lo más claro del degradado (donde empieza, arriba a la izquierda, donde está el nombre) y sin el icono de
// fondo. Solo si así no llega a 4,5:1 se oscurece el color, lo justo.
export function degradadoTarjeta(color) {
    const hex = /^#[0-9a-f]{6}$/i.test(color || '') ? color.toLowerCase() : '#1d6a8a';
    if (cache.has(hex)) return cache.get(hex);
    let base = aRgb(hex);
    for (let k = 0.01; !llega(base) && k <= 0.96; k += 0.01) base = oscurecer(aRgb(hex), k); // solo si no llega
    const claro = mezclar(base, BLANCO, 0.05);
    const desde = llega(claro) ? claro : base;
    const resultado = { desde: aHex(desde), hasta: aHex(oscurecer(base, 0.25)) };
    cache.set(hex, resultado);
    return resultado;
}

// Un color de la paleta (una variable CSS como --r-acento) en #rrggbb, tal como se ve ahora (paleta y tema)
export function colorDeVariable(variable) {
    const i = document.createElement('i');
    i.style.cssText = `position:absolute;visibility:hidden;color:var(${variable})`;
    document.body.appendChild(i);
    const texto = getComputedStyle(i).color;
    i.remove();
    const m = (texto.match(/[\d.]+/g) || []).map(Number);
    if (m.length < 3) return '';
    const escala = texto.startsWith('color(') ? 255 : 1; // color(srgb r g b) va de 0 a 1
    return aHex(m.slice(0, 3).map(v => v * escala));
}

export function estiloTarjeta(color) {
    const { desde, hasta } = degradadoTarjeta(color);
    return `--g-desde:${desde};--g-hasta:${hasta}`;
}

// --- TAMAÑO DEL ICONO DE FONDO ---
// Abajo a la derecha, a 6 px de los bordes (CSS), con un 75 % de la altura de la tarjeta (de 72 a 130 px; en las
// anchas, también por la altura). Si así tapara el importe, la barra o el "⋯", baja (como mucho un 20 % fuera del
// borde) y, si no basta, se hace más pequeño (el texto no se mueve). Se recalcula cuando cambia el tamaño de una tarjeta (al verse, al girar el móvil, al cargar la letra…).
const MARGEN_ICONO = 6;
const corta = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
function ajustarIcono(t) {
    const icono = t.querySelector(':scope > .g-icono-fondo'), trazo = icono && icono.querySelector('path');
    const alto = t.clientHeight;
    if (!trazo || !alto) return;
    const s0 = Math.round(Math.min(130, Math.max(72, alto * 0.75)));
    icono.style.width = icono.style.height = s0 + 'px';
    icono.style.bottom = '';
    const tr = t.getBoundingClientRect(), r = trazo.getBoundingClientRect();
    // Lo que pinta el icono crece desde su esquina de abajo a la derecha (fija): para un tamaño s, se escala desde ahí
    const ax = tr.right - MARGEN_ICONO, ay = tr.bottom - MARGEN_ICONO;
    const con = s => ({ left: ax - (ax - r.left) * s / s0, right: ax - (ax - r.right) * s / s0,
        top: ay - (ay - r.top) * s / s0, bottom: ay - (ay - r.bottom) * s / s0 });
    const piezas = [];
    const imp = t.querySelector('.g-grupo-importe');
    if (imp) { const rango = document.createRange(); rango.selectNodeContents(imp); piezas.push(rango.getBoundingClientRect()); }
    t.querySelectorAll('.g-grupo-pista, .comb-pista, .g-tarjeta-mas').forEach(e => piezas.push(e.getBoundingClientRect()));
    const holgura = 2;
    const visibles = piezas.filter(p => p.width && p.height).map(p => ({ left: p.left - holgura, right: p.right + holgura, top: p.top - holgura, bottom: p.bottom + holgura }));
    // Si choca, primero baja (hasta que un 20 % quede fuera del borde de abajo) y, si aún choca, se hace más pequeño
    const dentro = c => Math.max(0, Math.min(c.right, tr.right) - Math.max(c.left, tr.left)) *
        Math.max(0, Math.min(c.bottom, tr.bottom) - Math.max(c.top, tr.top)) / ((c.right - c.left) * (c.bottom - c.top));
    const bajar = (c, d) => ({ left: c.left, right: c.right, top: c.top + d, bottom: c.bottom + d });
    for (let s = s0; s >= 24; s--) {
        for (let d = 0; d <= s * 0.4; d++) {
            const c = bajar(con(s), d);
            if (d && dentro(c) < 0.8) break;
            if (visibles.some(p => corta(c, p))) continue;
            icono.style.width = icono.style.height = s + 'px';
            icono.style.bottom = (MARGEN_ICONO - d) + 'px';
            return;
        }
    }
    icono.style.width = icono.style.height = '24px';
}
let observador = null;
export function ajustarIconosFondo(contenedor) {
    if (observador) observador.disconnect();
    const tarjetas = [...contenedor.querySelectorAll('.g-grupo')].filter(t => t.querySelector(':scope > .g-icono-fondo'));
    if (typeof ResizeObserver === 'undefined') { tarjetas.forEach(ajustarIcono); return; }
    observador = new ResizeObserver(entradas => entradas.forEach(e => ajustarIcono(e.target)));
    tarjetas.forEach(t => observador.observe(t));
}
