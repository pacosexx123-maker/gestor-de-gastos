// Campo de importe que se escribe con el teclado del propio móvil (inputmode="decimal").
// Las reglas son las del teclado propio de la app:
//   - una sola coma (el punto también vale y se convierte en coma), como mucho 2 decimales y 8 cifras;
//   - mientras se escribe se pone el punto de los miles ("1.234,5") sin que el cursor salte.
// El importe "en bruto" es el texto sin puntos: '1234,5' (es lo que guarda el formulario).
//
//  - campoImporte(input, alCambiar, opciones): prepara el campo; alCambiar(bruto) se llama en cada cambio.
//  - ponerImporte(input, bruto): pone un importe desde el código (ya con sus puntos).
//  - pulsarTeclaImporte(bruto, tecla): el mismo cálculo para el teclado de la app (null si no vale).
//  - numeroImporte(texto): '1.234,5' o '1234,5' -> 1234.5

export const MAX_CIFRAS = 8;

const cifras = texto => texto.replace(/\D/g, '').length;

// '1234,5' -> '1.234,5' (se respeta lo escrito: coma y decimales)
export function formatoImporte(bruto) {
    if (!bruto) return '';
    const [entera, decimales] = bruto.split(',');
    const conPuntos = entera.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return decimales === undefined ? conPuntos : `${conPuntos},${decimales}`;
}

export function numeroImporte(texto) {
    const limpio = String(texto || '').replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
    const n = parseFloat(limpio);
    return isFinite(n) ? n : 0;
}

// ¿Vale el importe en bruto? (solo cifras y una coma, 2 decimales, 8 cifras)
function valido(bruto) {
    if (!/^\d*(,\d*)?$/.test(bruto)) return false;
    const [, decimales] = bruto.split(',');
    return (decimales === undefined || decimales.length <= 2) && cifras(bruto) <= MAX_CIFRAS;
}

// Quita los ceros de delante ('05' -> '5') y pone el 0 delante de la coma (',5' -> '0,5').
// Devuelve el texto y cuánto se mueve el cursor si estaba al final de lo cambiado.
function normalizar(bruto, cursor) {
    let texto = bruto;
    let pos = cursor;
    while (texto.length > 1 && texto[0] === '0' && /\d/.test(texto[1])) {
        texto = texto.slice(1);
        if (pos > 0) pos--;
    }
    if (texto[0] === ',') { texto = '0' + texto; pos++; }
    return { texto, pos };
}

export function pulsarTeclaImporte(bruto, tecla) {
    if (tecla === 'borrar') return bruto.slice(0, -1);
    if (tecla === ',') return bruto.includes(',') ? null : (bruto || '0') + ',';
    const nuevo = bruto === '0' ? tecla : bruto + tecla;
    return valido(nuevo) ? nuevo : null;
}

// Posición en el texto con puntos -> posición en bruto (cuántos caracteres que no son punto hay antes)
const aBruto = (formateado, i) => formateado.slice(0, i).replace(/\./g, '').length;
// Posición en bruto -> posición en el texto con puntos
function aFormateado(formateado, n) {
    if (n <= 0) return 0;
    let cuenta = 0;
    for (let i = 0; i < formateado.length; i++) {
        if (formateado[i] !== '.') cuenta++;
        if (cuenta === n) return i + 1;
    }
    return formateado.length;
}

function vibrar(ms = 8) {
    try { if (typeof navigator.vibrate === 'function') navigator.vibrate(ms); } catch (error) { /* sin vibración (iPhone) */ }
}

export function ponerImporte(input, bruto) {
    const texto = formatoImporte(bruto || '');
    input.value = texto;
    input.dataset.anterior = texto;
}

// cerrarConIntro: Intro ("OK" del teclado) cierra el teclado; si no, Intro envía el formulario del campo
export function campoImporte(input, alCambiar = () => {}, { cerrarConIntro = true } = {}) {
    input.setAttribute('inputmode', 'decimal');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('enterkeyhint', 'done');
    input.dataset.anterior = input.value;

    input.addEventListener('input', () => {
        const anterior = input.dataset.anterior || '';
        const ahora = input.value;
        // Qué ha cambiado: lo común del principio y del final se queda
        let ini = 0;
        while (ini < anterior.length && ini < ahora.length && anterior[ini] === ahora[ini]) ini++;
        let fin = 0;
        while (fin < anterior.length - ini && fin < ahora.length - ini && anterior[anterior.length - 1 - fin] === ahora[ahora.length - 1 - fin]) fin++;
        const quitado = anterior.slice(ini, anterior.length - fin);
        let puesto = ahora.slice(ini, ahora.length - fin);

        const brutoAnterior = anterior.replace(/\./g, '');
        let desde = aBruto(anterior, ini);
        const hasta = aBruto(anterior, anterior.length - fin);
        // Borrar un punto de los miles borra la cifra de delante
        if (quitado && !puesto && /^\.+$/.test(quitado) && desde > 0) desde--;

        // Lo escrito o pegado: el punto vale como coma; si hay varios separadores, solo el último es la coma
        puesto = puesto.replace(/[^\d.,]/g, '');
        const separadores = (puesto.match(/[.,]/g) || []).length;
        if (separadores > 1) {
            const ultimo = Math.max(puesto.lastIndexOf('.'), puesto.lastIndexOf(','));
            puesto = puesto.slice(0, ultimo).replace(/[.,]/g, '') + ',' + puesto.slice(ultimo + 1);
        } else puesto = puesto.replace('.', ',');

        const resto = brutoAnterior.slice(0, desde) + brutoAnterior.slice(hasta);
        // Una segunda coma no se escribe (el resto de lo puesto sí)
        if (puesto.includes(',') && resto.includes(',')) puesto = puesto.replace(',', '');
        const candidato = brutoAnterior.slice(0, desde) + puesto + brutoAnterior.slice(hasta);
        const { texto, pos } = normalizar(candidato, desde + puesto.length);

        let bruto = texto;
        let cursor = pos;
        const cambia = valido(texto);
        if (!cambia) { bruto = brutoAnterior; cursor = aBruto(anterior, ini); vibrar(); }
        const formateado = formatoImporte(bruto);
        input.value = formateado;
        input.dataset.anterior = formateado;
        const donde = aFormateado(formateado, cursor);
        try { input.setSelectionRange(donde, donde); } catch (error) { /* el campo no está a la vista */ }
        if (cambia && bruto !== brutoAnterior) alCambiar(bruto);
    });

    if (cerrarConIntro) input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
}
