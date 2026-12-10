// Pestaña Inversiones: lo que se ve arriba (sin cambiar ningún cálculo, que llegan hechos desde inversiones.js):
// - la tarjeta principal con el valor actual (degradado con el acento de la paleta, un círculo decorativo y una
//   mini gráfica de lo que vale y lo aportado),
// - el reparto en bloques proporcionales al valor actual (como mucho 4; los de menos del 10 % van a "Otros (n)"),
// - la gráfica de evolución con su selector 3M · 6M · 1A · Todo,
// - las aportaciones de los últimos 12 meses (un círculo por mes, la racha y la última).
// Los colores de la tarjeta y los bloques salen de degradadoTarjeta (las mismas reglas de contraste que las
// tarjetas de Gastos), contando además con el círculo decorativo: el texto blanco llega a 4,5:1 también encima de él.

import { formatoEuros, formatoNumero, escaparHTML, modoDiscreto, IMPORTE_OCULTO, sumarMeses, diasDelMes } from './utils.js?v=97';
import { degradadoTarjeta, colorDeVariable, contraste } from './iconos-grupo.js?v=97';
import { rentabilidad, formatoRentabilidad, claseRentabilidad } from './valoraciones.js?v=97';

const $ = id => document.getElementById(id);
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const INICIALES = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const NOMBRES_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const RANGOS = { '3m': 3, '6m': 6, '1a': 12, todo: 0 };
const UMBRAL_OTROS = 10; // %
const MAX_BLOQUES = 4;

// --- COLORES ---

const aRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const aHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const BLANCO = [255, 255, 255];
const cacheColores = new Map();

// El degradado de degradadoTarjeta, oscurecido lo justo para que el texto blanco llegue a 4,5:1 también encima del
// círculo decorativo (blanco con opacidad 'burbuja') en lo más claro del degradado.
export function degradadoConBurbuja(color, burbuja) {
    const hex = /^#[0-9a-f]{6}$/i.test(color || '') ? color.toLowerCase() : '#1d6a8a';
    const clave = `${hex}|${burbuja}`;
    if (cacheColores.has(clave)) return cacheColores.get(clave);
    let base = aRgb(hex), resultado = degradadoTarjeta(hex);
    const llega = d => { const c = aRgb(d.desde).map(v => v + (255 - v) * burbuja); return contraste(BLANCO, c) >= 4.55; };
    for (let k = 0.02; !llega(resultado) && k < 0.95; k += 0.02) resultado = degradadoTarjeta(aHex(base.map(v => v * (1 - k))));
    cacheColores.set(clave, resultado);
    return resultado;
}

// El atributo de color de un activo o cartera: data-color con su color propio (#rrggbb, el elegido en su ficha) o
// data-color-var con la variable de su serie (var(--serie-n))
export function atributoColor(color) {
    if (/^#[0-9a-f]{6}$/i.test(color || '')) return `data-color="${color}"`;
    const m = /var\((--[\w-]+)\)/.exec(color || '');
    return `data-color-var="${m ? m[1] : '--serie-otros'}"`;
}

// Pone --g-desde y --g-hasta a cada elemento con data-color-var (una variable de la paleta o de las series) o data-color
export function pintarColores(raiz) {
    const colores = new Map(); // cada variable se lee una sola vez
    const color = v => { if (!colores.has(v)) colores.set(v, colorDeVariable(v)); return colores.get(v); };
    raiz.querySelectorAll('[data-color-var], [data-color]').forEach(el => {
        const propio = el.getAttribute('data-color');
        const { desde, hasta } = degradadoConBurbuja(propio || color(el.getAttribute('data-color-var')), parseFloat(el.getAttribute('data-burbuja')) || 0);
        el.style.setProperty('--g-desde', desde);
        el.style.setProperty('--g-hasta', hasta);
    });
}

// --- FORMATOS ---

// "1,7 mil €", "12,3 mil €", "1,2 M €" o "535 €"
export function eurosAbreviados(n) {
    if (modoDiscreto()) return `${IMPORTE_OCULTO} €`;
    const a = Math.abs(n), signo = n < 0 ? '−' : '';
    if (a >= 1e6) return `${signo}${formatoNumero(a / 1e6, a >= 1e7 ? 0 : 1)} M €`;
    if (a >= 1000) return `${signo}${formatoNumero(a / 1000, a >= 1e5 ? 0 : 1)} mil €`;
    return `${signo}${formatoNumero(Math.round(a), 0)} €`;
}

function flecha(r) {
    const c = claseRentabilidad(r);
    return c === 'positiva' ? '▲' : c === 'negativa' ? '▼' : '';
}

// "▲ +1,5%" (sin €; con el modo discreto, "▲ ••%")
export function textoCambio(r) {
    if (!r) return '';
    return `${flecha(r)} ${formatoRentabilidad(r)}`.trim();
}

const formatoMes = f => { const [a, m] = f.split('-'); return `${MESES[Number(m) - 1]} ${a.substring(2)}`; };
const fechaCorta = f => { const [, m, d] = f.split('-'); return `${Number(d)} ${MESES[Number(m) - 1]}`; };
const tiempo = f => { const [a, m, d] = f.split('-').map(Number); return Date.UTC(a, m - 1, d); };

// --- GRÁFICAS (se dibujan al ancho real, sin estirar, y se vuelven a dibujar si cambia) ---

// Lo que se ve de la serie en un rango: los puntos desde hace N meses, empezando en el borde con lo aportado ese día
// y lo que valía (entre los dos valores conocidos de alrededor)
function puntosDelRango(puntos, meses, hoy) {
    if (!meses) return puntos;
    const mes = sumarMeses(hoy.substring(0, 7), -meses);
    const desde = `${mes}-${String(Math.min(Number(hoy.substring(8, 10)), diasDelMes(mes))).padStart(2, '0')}`;
    const antes = puntos.filter(p => p.fecha < desde), dentro = puntos.filter(p => p.fecha >= desde);
    if (!antes.length) return dentro;
    const previo = antes[antes.length - 1];
    const vAntes = [...antes].reverse().find(p => p.valor !== null), vDespues = dentro.find(p => p.valor !== null);
    let valor = null;
    if (vAntes && vDespues) {
        const t = (tiempo(desde) - tiempo(vAntes.fecha)) / Math.max(1, tiempo(vDespues.fecha) - tiempo(vAntes.fecha));
        valor = vAntes.valor + (vDespues.valor - vAntes.valor) * t;
    }
    return dentro[0] && dentro[0].fecha === desde ? dentro : [{ fecha: desde, invertido: previo.invertido, valor }, ...dentro];
}

function trazos(puntos, ancho, alto, margen) {
    const valores = puntos.flatMap(p => [p.invertido, p.valor]).filter(v => v !== null && v !== undefined);
    let lo = Math.min(...valores), hi = Math.max(...valores);
    const holgura = Math.max((hi - lo) * 0.12, hi * 0.01, 1);
    lo = Math.max(0, lo - holgura); hi += holgura;
    const t0 = tiempo(puntos[0].fecha), t1 = tiempo(puntos[puntos.length - 1].fecha);
    const x = f => margen.izq + (t1 > t0 ? (tiempo(f) - t0) / (t1 - t0) : 1) * (ancho - margen.izq - margen.der);
    const y = v => margen.arr + (1 - (v - lo) / (hi - lo)) * (alto - margen.arr - margen.aba);
    const n = v => v.toFixed(1);
    const aportado = puntos.map((p, i) => i ? `H${n(x(p.fecha))} V${n(y(p.invertido))}` : `M${n(x(p.fecha))} ${n(y(p.invertido))}`).join(' ');
    const conValor = puntos.filter(p => p.valor !== null && p.valor !== undefined);
    const valor = conValor.map((p, i) => `${i ? 'L' : 'M'}${n(x(p.fecha))} ${n(y(p.valor))}`).join(' ');
    const fondo = alto - margen.aba;
    const area = conValor.length > 1 ? `${valor} L${n(x(conValor[conValor.length - 1].fecha))} ${fondo} L${n(x(conValor[0].fecha))} ${fondo} Z` : '';
    const ultimo = conValor[conValor.length - 1];
    return { aportado, valor: conValor.length > 1 ? valor : '', area, ultimo: ultimo ? { x: x(ultimo.fecha), y: y(ultimo.valor) } : null };
}

const dibujos = new Map(); // contenedor -> función que lo dibuja con su ancho
const observador = typeof ResizeObserver === 'function'
    ? new ResizeObserver(entradas => requestAnimationFrame(() => entradas.forEach(e => { const d = dibujos.get(e.target); if (d) d(); }))) : null;

function dibujarAlAncho(contenedor, dibujar) {
    let anchoPintado = -1;
    const pintar = () => {
        const ancho = Math.round(contenedor.clientWidth);
        if (!ancho || ancho === anchoPintado) return;
        anchoPintado = ancho;
        dibujar(ancho);
    };
    if (!dibujos.has(contenedor) && observador) observador.observe(contenedor);
    dibujos.set(contenedor, pintar);
    pintar();
}

// --- TARJETA PRINCIPAL ---

export function pintarTarjetaPrincipal(d) {
    // d: { invertido, valor, valorado, realizado, hayVentas, compras, ventas, sinValorar, puntos }
    const r = d.valorado ? rentabilidad(d.invertido, d.valor) : null;
    $('inv-hero-etiqueta').textContent = r ? 'Valor actual' : 'Total invertido';
    $('inv-valor-total').textContent = formatoEuros(r ? d.valor : d.invertido);
    const ganancia = $('inv-hero-ganancia');
    ganancia.classList.toggle('oculto', !r);
    if (r) ganancia.textContent = `${flecha(r)} ${formatoRentabilidad(r, true)}`.trim();
    $('inv-hero-aportado').textContent = r ? `Aportado ${formatoEuros(d.invertido)}` : '';
    $('inv-hero-aportado').classList.toggle('oculto', !r);
    const realizado = $('inv-hero-realizado');
    realizado.classList.toggle('oculto', !d.hayVentas);
    if (d.hayVentas) realizado.textContent = `Realizado en ventas ${d.realizado >= 0 ? '+' : '−'}${formatoEuros(Math.abs(d.realizado))}`;

    const cuenta = `${d.compras} ${d.compras === 1 ? 'aportación' : 'aportaciones'}` +
        (d.ventas ? ` · ${d.ventas} ${d.ventas === 1 ? 'venta' : 'ventas'}` : '') +
        (r && d.sinValorar ? ` · ${d.sinValorar} sin valorar` : '');
    const caja = $('inv-hero-grafica');
    const puntos = d.puntos || [];
    if (puntos.length < 2) {
        if (observador) observador.unobserve(caja);
        dibujos.delete(caja);
        caja.innerHTML = `<p class="inv-hero-pie"><span id="inv-num-operaciones">${cuenta}</span></p>`;
        return;
    }
    dibujarAlAncho(caja, ancho => {
        const alto = 64, t = trazos(puntos, ancho, alto, { arr: 4, aba: 2, izq: 1, der: 4 });
        caja.innerHTML = `
            <svg class="inv-hero-svg" width="${ancho}" height="${alto}" style="width: ${ancho}px; height: ${alto}px" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true">
                ${t.area ? `<path class="inv-hero-area" d="${t.area}"/>` : ''}
                <path class="inv-hero-aportado" d="${t.aportado}"/>
                ${t.valor ? `<path class="inv-hero-valor" d="${t.valor}"/>` : ''}
            </svg>
            <p class="inv-hero-pie"><span>${formatoMes(puntos[0].fecha)}</span><span id="inv-num-operaciones">${cuenta}</span><span>${formatoMes(puntos[puntos.length - 1].fecha)}</span></p>`;
    });
}

// --- REPARTO EN BLOQUES ---

// Los bloques: los activos (o carteras) de un 10 % o más; los demás, juntos en "Otros (n)". Como mucho 4.
export function bloquesReparto(grupos) {
    const conPeso = grupos.map(g => ({ g, peso: g.valor !== null && g.valor !== undefined ? g.valor : g.total }))
        .filter(b => b.peso > 0.005).sort((a, b) => b.peso - a.peso);
    const total = conPeso.reduce((s, b) => s + b.peso, 0);
    if (!total) return { bloques: [], otros: [] };
    conPeso.forEach(b => { b.pct = b.peso / total * 100; });
    let grandes = conPeso.filter(b => b.pct >= UMBRAL_OTROS), pequenos = conPeso.filter(b => b.pct < UMBRAL_OTROS);
    if (pequenos.length === 1) { grandes = conPeso; pequenos = []; } // uno solo va con su nombre
    // Si no caben en 4 bloques: los 3 primeros y "Otros" con el resto
    if (grandes.length + (pequenos.length ? 1 : 0) > MAX_BLOQUES) {
        pequenos = [...grandes.slice(MAX_BLOQUES - 1), ...pequenos];
        grandes = grandes.slice(0, MAX_BLOQUES - 1);
    }
    const bloques = grandes.map(b => ({ ...b, nombre: b.g.nombre, clave: b.g.clave, color: b.g.color, r: rentabilidad(b.g.total, b.g.valor) }));
    if (pequenos.length) {
        const peso = pequenos.reduce((s, b) => s + b.peso, 0), coste = pequenos.reduce((s, b) => s + b.g.total, 0);
        const valorados = pequenos.every(b => b.g.valor !== null && b.g.valor !== undefined);
        bloques.push({ otros: true, nombre: `Otros (${pequenos.length})`, peso, pct: peso / total * 100, color: 'var(--serie-otros)',
            r: valorados ? rentabilidad(coste, peso) : null });
    }
    return { bloques, otros: pequenos };
}

const porcentaje = p => `${formatoNumero(p, p > 0 && p < 1 ? 1 : 0)} %`;

function htmlBloque(b, flex) {
    const nombre = escaparHTML(b.nombre);
    const destino = b.otros ? 'data-otros="1" aria-expanded="false" aria-controls="inv-otros-lista"' : `data-ir="${escaparHTML(b.clave)}"`;
    const largo = formatoEuros(b.peso), corto = eurosAbreviados(b.peso);
    const accion = b.otros ? 'ver los activos agrupados' : 'ir a su fila en la lista';
    return `<button type="button" class="inv-bloque" ${destino} ${atributoColor(b.color)} data-burbuja="0.1" style="flex: ${flex} 1 0"
            aria-label="${nombre}: ${porcentaje(b.pct)} de tu cartera, ${escaparHTML(largo)}${b.r ? `, ${escaparHTML(textoCambio(b.r))}` : ''}. Tocar para ${accion}">
        <span class="inv-bloque-burbuja" aria-hidden="true"></span>
        <span class="inv-bloque-arriba" aria-hidden="true">
            <span class="inv-bloque-nombre">${nombre}</span>
            <span class="inv-bloque-pct">${porcentaje(b.pct)}<span class="inv-bloque-de"> de tu cartera</span></span>
        </span>
        <span class="inv-bloque-pie" aria-hidden="true">
            <span class="inv-bloque-valor" data-largo="${escaparHTML(largo)}" data-corto="${escaparHTML(corto)}">${escaparHTML(largo)}</span>
            ${b.r ? `<span class="inv-bloque-cambio">${escaparHTML(textoCambio(b.r))}</span>` : ''}
        </span>
    </button>`;
}

// Disposición: 1 → todo; 2 → lado a lado. Con 3 o 4: si el primero pesa un 40 % o más, a la izquierda y los demás
// a la derecha (con 4: el segundo arriba y los dos últimos debajo, lado a lado); si están más igualados, en dos filas
// (con 3: los dos primeros arriba y el tercero debajo; con 4: dos y dos). Cada bloque ocupa lo que pesa (con un
// mínimo para que su nombre y su % se lean).
function htmlMapa(bloques) {
    const n = bloques.length;
    const visual = bloques.map(b => Math.max(b.pct, 14));
    const f = i => visual[i].toFixed(2);
    const fila = (desde, hasta) => `<div class="inv-mapa-fila" style="flex: ${visual.slice(desde, hasta).reduce((s, v) => s + v, 0).toFixed(2)} 1 0">${bloques.slice(desde, hasta).map((b, i) => htmlBloque(b, f(desde + i))).join('')}</div>`;
    if (n === 1) return `<div class="inv-mapa inv-mapa-1">${htmlBloque(bloques[0], 1)}</div>`;
    if (n === 2) return `<div class="inv-mapa inv-mapa-2">${htmlBloque(bloques[0], f(0))}${htmlBloque(bloques[1], f(1))}</div>`;
    if (bloques[0].pct < 40) return `<div class="inv-mapa inv-mapa-${n} inv-mapa-filas">${fila(0, 2)}${fila(2, n)}</div>`;
    const derecha = Math.max(visual.slice(1).reduce((s, v) => s + v, 0), visual[0] * 0.55).toFixed(2);
    const columna = n === 3 ? `${htmlBloque(bloques[1], f(1))}${htmlBloque(bloques[2], f(2))}` : `${htmlBloque(bloques[1], f(1))}${fila(2, 4)}`;
    return `<div class="inv-mapa inv-mapa-${n}">${htmlBloque(bloques[0], f(0))}<div class="inv-mapa-columna" style="flex: ${derecha} 1 0">${columna}</div></div>`;
}

// Elige lo que cabe en cada bloque: grande (nombre, "% de tu cartera", valor y subida/bajada), mediano (nombre, %,
// valor abreviado y subida/bajada) o pequeño (nombre y %). Nada queda cortado: solo el nombre puede acabar en "…".
// Cabe si el texto no se sale del bloque (sin contar el círculo decorativo, que se sale a propósito) y si ningún
// texto que no puede acabar en "…" está cortado
function cabe(bloque) {
    const caja = bloque.getBoundingClientRect(), estilo = getComputedStyle(bloque);
    const dentro = { right: caja.right - parseFloat(estilo.paddingRight) + 0.5, bottom: caja.bottom - parseFloat(estilo.paddingBottom) + 0.5 };
    const visibles = [...bloque.querySelectorAll('.inv-bloque-nombre, .inv-bloque-pct, .inv-bloque-valor, .inv-bloque-cambio')].filter(el => el.getClientRects().length);
    if (visibles.some(el => { const r = el.getBoundingClientRect(); return r.right > dentro.right || r.bottom > dentro.bottom; })) return false;
    if (visibles.some(el => !el.classList.contains('inv-bloque-nombre') && el.scrollWidth > el.clientWidth + 0.5)) return false;
    const nombre = bloque.querySelector('.inv-bloque-nombre');
    return nombre.clientWidth >= Math.min(nombre.scrollWidth, 34); // al menos unas letras del nombre
}
export function ajustarBloques(contenedor) {
    contenedor.querySelectorAll('.inv-bloque').forEach(bloque => {
        if (!bloque.clientWidth) return;
        const valor = bloque.querySelector('.inv-bloque-valor');
        for (const tam of ['grande', 'mediano', 'pequeno']) {
            bloque.classList.remove('tam-grande', 'tam-mediano', 'tam-pequeno');
            bloque.classList.add(`tam-${tam}`);
            valor.textContent = valor.getAttribute(tam === 'grande' ? 'data-largo' : 'data-corto');
            if (tam === 'pequeno' || cabe(bloque)) break;
        }
    });
}

export function pintarReparto(contenedor, grupos, irA) {
    const { bloques, otros } = bloquesReparto(grupos);
    if (!bloques.length) { contenedor.innerHTML = ''; return 0; }
    contenedor.innerHTML = htmlMapa(bloques) + (otros.length ? `<div id="inv-otros-lista" class="inv-otros oculto">${otros.map(b => {
        const r = rentabilidad(b.g.total, b.g.valor);
        return `<button type="button" class="inv-otros-fila" data-ir="${escaparHTML(b.g.clave)}">
            <span class="inv-fila-color" ${atributoColor(b.g.color)} aria-hidden="true"></span>
            <span class="inv-otros-nombre">${escaparHTML(b.g.nombre)}</span>
            <span class="inv-otros-pct">${porcentaje(b.pct)}</span>
            <span class="inv-otros-valor">${formatoEuros(b.peso)}${r ? ` <small class="rentabilidad-${claseRentabilidad(r)}">${escaparHTML(textoCambio(r))}</small>` : ''}</span>
        </button>`;
    }).join('')}</div>` : '');
    pintarColores(contenedor);
    const mapa = contenedor.querySelector('.inv-mapa');
    dibujarAlAncho(mapa, () => ajustarBloques(mapa));
    contenedor.onclick = e => {
        const otrosBoton = e.target.closest('[data-otros]');
        if (otrosBoton) {
            const lista = $('inv-otros-lista');
            const abrir = lista.classList.contains('oculto');
            lista.classList.toggle('oculto', !abrir);
            otrosBoton.setAttribute('aria-expanded', String(abrir));
            return;
        }
        const ir = e.target.closest('[data-ir]');
        if (ir) irA(ir.getAttribute('data-ir'));
    };
    return bloques.length;
}

if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => document.querySelectorAll('.inv-mapa').forEach(ajustarBloques));

// --- EVOLUCIÓN ---

let rango = 'todo';

export function pintarEvolucion(contenedor, puntos, hoy) {
    const selector = $('inv-evo-rangos');
    selector.querySelectorAll('[data-rango]').forEach(b => {
        const activo = b.getAttribute('data-rango') === rango;
        b.classList.toggle('activo', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    selector.onclick = e => {
        const b = e.target.closest('[data-rango]');
        if (!b || b.getAttribute('data-rango') === rango) return;
        rango = b.getAttribute('data-rango');
        pintarEvolucion(contenedor, puntos, hoy);
    };
    selector.classList.toggle('oculto', puntos.length < 2);
    if (puntos.length < 2) {
        if (observador) observador.unobserve(contenedor);
        dibujos.delete(contenedor);
        contenedor.innerHTML = '<p class="estado-vacio">El gráfico se irá dibujando con tus aportaciones y cada vez que actualices el valor actual de tus inversiones.</p>';
        return;
    }
    const vista = puntosDelRango(puntos, RANGOS[rango], hoy);
    const ultimo = vista[vista.length - 1];
    dibujarAlAncho(contenedor, ancho => {
        const alto = 168, t = trazos(vista, ancho, alto, { arr: 10, aba: 6, izq: 2, der: 8 });
        contenedor.innerHTML = `
            <svg class="inv-evo-svg" width="${ancho}" height="${alto}" style="width: ${ancho}px; height: ${alto}px" viewBox="0 0 ${ancho} ${alto}" role="img"
                aria-label="Evolución desde ${formatoMes(vista[0].fecha)}: vale ${formatoEuros(ultimo.valor !== null ? ultimo.valor : ultimo.invertido)}, aportado ${formatoEuros(ultimo.invertido)}">
                <defs><linearGradient id="inv-evo-degradado" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" class="inv-evo-stop-1"/><stop offset="1" class="inv-evo-stop-2"/></linearGradient></defs>
                <line class="inv-evo-base" x1="0" x2="${ancho}" y1="${alto - 6}" y2="${alto - 6}"/>
                ${t.area ? `<path class="inv-evo-area" d="${t.area}" fill="url(#inv-evo-degradado)"/>` : ''}
                <path class="inv-evo-aportado" d="${t.aportado}"/>
                ${t.valor ? `<path class="inv-evo-valor" d="${t.valor}"/>` : ''}
                ${t.ultimo ? `<circle class="inv-evo-punto" cx="${t.ultimo.x.toFixed(1)}" cy="${t.ultimo.y.toFixed(1)}" r="5"/>` : ''}
            </svg>
            <div class="inv-evo-ejes"><small>${formatoMes(vista[0].fecha)}</small><small>${formatoMes(ultimo.fecha)}</small></div>`;
    });
}

// --- APORTACIONES (últimos 12 meses) ---

export function pintarAportaciones(compras, hoy) {
    // compras: [{ fecha, nombre, importe }] (solo compras)
    const caja = $('inv-aportaciones');
    const meses = [];
    for (let k = 11; k >= 0; k--) meses.push(sumarMeses(hoy.substring(0, 7), -k));
    const conAportacion = new Set(compras.map(c => (c.fecha || '').substring(0, 7)));
    // Racha: meses seguidos con aportación hasta este mes (o hasta el anterior, si este aún no tiene)
    let racha = 0;
    for (let i = meses.length - 1 - (conAportacion.has(meses[11]) ? 0 : 1); i >= 0 && conAportacion.has(meses[i]); i--) racha++;
    if (racha === 12) { // sigue antes de los 12 meses que se ven
        for (let m = sumarMeses(meses[0], -1); conAportacion.has(m); m = sumarMeses(m, -1)) racha++;
    }
    const ultima = [...compras].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0];
    $('inv-racha').textContent = racha ? `${racha} ${racha === 1 ? 'mes seguido' : 'meses seguidos'}` : '';
    caja.innerHTML = `<ol class="inv-meses" aria-label="Meses con aportación en el último año">${meses.map((m, i) => {
        const hecho = conAportacion.has(m), mes = Number(m.substring(5)) - 1;
        const actual = i === 11 && !hecho;
        return `<li class="${hecho ? 'hecho' : ''}${actual ? ' actual' : ''}" aria-label="${NOMBRES_MES[mes]} ${m.substring(0, 4)}: ${hecho ? 'con aportación' : actual ? 'aún sin aportación' : 'sin aportación'}">
            <span class="inv-mes-punto" aria-hidden="true"></span><small aria-hidden="true">${INICIALES[mes]}</small></li>`;
    }).join('')}</ol>
        <p class="inv-ultima" id="inv-ultima">${ultima
            ? `Última: ${fechaCorta(ultima.fecha)} · ${escaparHTML(ultima.nombre || 'Sin nombre')} · ${formatoEuros(ultima.importe)}`
            : 'Aún no has hecho ninguna aportación.'}</p>`;
}
