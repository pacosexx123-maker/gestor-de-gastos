// Importación de órdenes descargadas del bróker (CSV o Excel .xlsx).
// Columnas reconocidas: Fecha de la orden, ISIN, Importe, Nº de participaciones, Estado
// (y opcionalmente Nombre/Fondo y Precio/Valor liquidativo).

import { leerPrimeraHojaExcel, excelAFecha } from './excel.js?v=92';
import { formatoEurosVisible as formatoEuros, tieneDetalleTitulos, formatoFechaES, esVenta } from './utils.js?v=92'; // vista previa: siempre visible
import {
    obtenerInversiones, anadirInversiones, eliminarInversiones, buscarActivo, normalizarIsin, escaparHTML, formatoDecimal
} from './inversiones.js?v=92';
import { alImportarOperaciones } from './repaso-inversiones.js?v=92';
import { sincronizarDesdeOperacion } from './vinculos-inversion.js?v=92';
import { opcionesCuenta, elegirCuenta, cuentasParaInversion, cuentaDeActivo } from './cuentas-inversion.js?v=92';
import { claveActivo } from './utils.js?v=92';

const modalImportar = document.getElementById('modal-importar-ordenes');
const listaOrdenes = document.getElementById('lista-ordenes-importar');
const resumenImportacion = document.getElementById('resumen-importacion');
const btnConfirmar = document.getElementById('btn-confirmar-importacion');
const selectCuentaTodas = document.getElementById('importar-cuenta');

let ordenesPendientes = [];
let ayudas = {}; // abrirModal, cerrarModal, mostrarToast, formatoFechaES, alImportar, alCambiarVinculos (vienen de main.js)

// --- LECTURA DEL ARCHIVO ---

function decodificarTexto(bytes) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
        return new TextDecoder('windows-1252').decode(bytes);
    }
}

function leerCSV(texto) {
    texto = texto.replace(/^﻿/, '');
    const primeraLinea = texto.split(/\r?\n/)[0];
    const separador = [';', '\t', ','].reduce((mejor, s) =>
        primeraLinea.split(s).length > primeraLinea.split(mejor).length ? s : mejor, ';');

    const filas = [];
    let fila = [], campo = '', entreComillas = false;
    for (let i = 0; i < texto.length; i++) {
        const c = texto[i];
        if (entreComillas) {
            if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
            else if (c === '"') entreComillas = false;
            else campo += c;
        } else if (c === '"') entreComillas = true;
        else if (c === separador) { fila.push(campo); campo = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && texto[i + 1] === '\n') i++;
            fila.push(campo); filas.push(fila); fila = []; campo = '';
        } else campo += c;
    }
    if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
    return filas;
}

export function normalizarCabecera(texto) {
    return String(texto).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

function detectarColumnas(cabecera) {
    const columnas = {};
    cabecera.forEach((titulo, indice) => {
        const t = normalizarCabecera(titulo);
        const asignar = (campo) => { if (columnas[campo] === undefined) columnas[campo] = indice; };
        if (t.includes('isin')) asignar('isin');
        else if (t.includes('fecha')) asignar('fecha');
        else if (t.includes('particip') || t.includes('titulos') || t.includes('cantidad')) asignar('participaciones');
        else if (t.includes('precio') || t.includes('liquidativo') || t.includes('cotizacion')) asignar('precio');
        else if (t.includes('importe') || t.includes('efectivo') || t.includes('total')) asignar('importe');
        else if (t.includes('estado')) asignar('estado');
        else if (t.includes('nombre') || t.includes('fondo') || t.includes('producto') || t.includes('descripcion') || t.includes('activo')) asignar('nombre');
    });
    return columnas;
}

// "1,224" / "1.224,50" / "30 EUR" / 1.224 -> número
export function leerNumero(valor) {
    if (typeof valor === 'number') return valor;
    let texto = String(valor || '').replace(/[^\d,.\-]/g, '');
    if (!texto) return NaN;
    const ultimaComa = texto.lastIndexOf(',');
    const ultimoPunto = texto.lastIndexOf('.');
    if (ultimaComa > -1 && ultimoPunto > -1) {
        texto = ultimaComa > ultimoPunto
            ? texto.replace(/\./g, '').replace(',', '.')
            : texto.replace(/,/g, '');
    } else if (ultimaComa > -1) {
        texto = texto.replace(/,/g, '.');
    }
    return parseFloat(texto);
}

// Número de Excel, "31/08/2026", "31-08-26", "2026-08-31" -> "AAAA-MM-DD"
export function leerFecha(valor) {
    if (typeof valor === 'number' && valor > 0) return excelAFecha(valor);
    const texto = String(valor || '').trim();
    let m = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = texto.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (m) {
        const anio = m[3].length === 2 ? `20${m[3]}` : m[3];
        return `${anio}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    return '';
}

function estaFinalizada(estado) {
    if (!estado) return true;
    const e = normalizarCabecera(estado);
    return e.includes('finaliz') || e.includes('ejecutad') || e.includes('completad') || e.includes('liquidad');
}

// Filas de un CSV o de la primera hoja de un Excel (.xlsx)
export async function leerFilasArchivo(archivo) {
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const esExcel = bytes[0] === 0x50 && bytes[1] === 0x4B; // los .xlsx empiezan por "PK"
    return esExcel ? leerPrimeraHojaExcel(bytes) : leerCSV(decodificarTexto(bytes));
}

// ¿Es un archivo de órdenes del bróker? (tiene una columna ISIN)
export function sonOrdenesDeBroker(filas) {
    return filas.slice(0, 30).some(fila => fila.some(c => normalizarCabecera(c) === 'isin' || normalizarCabecera(c).includes(' isin')));
}

async function leerOrdenes(archivo) {
    const filas = await leerFilasArchivo(archivo);

    const filaCabecera = filas.findIndex(fila => fila.some(c => normalizarCabecera(c).includes('isin')));
    if (filaCabecera < 0) throw new Error('No se ha encontrado la columna "ISIN" en el archivo.');
    const columnas = detectarColumnas(filas[filaCabecera]);
    if (columnas.fecha === undefined || columnas.participaciones === undefined || (columnas.importe === undefined && columnas.precio === undefined)) {
        throw new Error('El archivo debe tener las columnas: Fecha, ISIN, Importe (o Precio) y Nº de participaciones.');
    }

    const existentes = obtenerInversiones();
    const sustituidas = new Set();
    return filas.slice(filaCabecera + 1).map(fila => {
        const isin = normalizarIsin(fila[columnas.isin]);
        const participaciones = leerNumero(fila[columnas.participaciones]);
        const importe = columnas.importe !== undefined ? leerNumero(fila[columnas.importe]) : NaN;
        let precio = columnas.precio !== undefined ? leerNumero(fila[columnas.precio]) : NaN;
        if (!(precio > 0) && importe > 0 && participaciones > 0) precio = importe / participaciones;
        const fecha = leerFecha(fila[columnas.fecha]);
        const estado = columnas.estado !== undefined ? String(fila[columnas.estado] || '').trim() : '';
        if (!isin || !fecha || !(participaciones > 0) || !(precio > 0)) return null;

        const conocido = buscarActivo({ isin });
        const duplicada = existentes.some(inv =>
            normalizarIsin(inv.isin) === isin && inv.fecha === fecha && Math.abs(parseFloat(inv.cantidad) - participaciones) < 1e-6);
        // Aportación periódica apuntada automáticamente ese mes para ese fondo: la orden real la sustituye
        const sustituye = duplicada ? -1 : existentes.findIndex((inv, i) =>
            inv.recurrenteId && !tieneDetalleTitulos(inv) && !esVenta(inv) && !sustituidas.has(i) &&
            normalizarIsin(inv.isin) === isin && (inv.fecha || '').substring(0, 7) === fecha.substring(0, 7));
        if (sustituye >= 0) sustituidas.add(sustituye);

        return {
            fecha, isin, estado, participaciones,
            precio: parseFloat(precio.toFixed(6)),
            nombre: conocido ? conocido.nombre : String(columnas.nombre !== undefined ? fila[columnas.nombre] || '' : '').trim(),
            tipo: conocido ? conocido.tipo || 'Fondo' : 'Fondo',
            conocido: !!conocido,
            // Un activo que ya se tiene en una cuenta va a esa misma cuenta (se puede cambiar)
            cuentaId: conocido ? cuentaDeActivo(claveActivo(conocido)) : '',
            duplicada,
            sustituye: sustituye >= 0 ? sustituye : null,
            fechaSustituida: sustituye >= 0 ? existentes[sustituye].fecha : null,
            finalizada: estaFinalizada(estado),
            seleccionada: estaFinalizada(estado) && !duplicada
        };
    }).filter(Boolean);
}

// --- VISTA PREVIA ---

function actualizarResumen() {
    const seleccionadas = ordenesPendientes.filter(o => o.seleccionada).length;
    resumenImportacion.textContent = `${ordenesPendientes.length} ${ordenesPendientes.length === 1 ? 'orden encontrada' : 'órdenes encontradas'} · ${seleccionadas} ${seleccionadas === 1 ? 'seleccionada' : 'seleccionadas'}`;
    btnConfirmar.disabled = seleccionadas === 0;
    btnConfirmar.textContent = seleccionadas === 1 ? 'Importar 1 orden' : `Importar ${seleccionadas} órdenes`;
}

function renderizarVistaPrevia() {
    const hayCuentas = cuentasParaInversion().length > 0;
    const opciones = opcionesCuenta();
    document.getElementById('importar-cuenta-bloque').classList.toggle('oculto', !hayCuentas);
    selectCuentaTodas.innerHTML = opciones;
    // Si todas van a la misma cuenta, se ve arriba
    const ids = new Set(ordenesPendientes.map(o => o.cuentaId || ''));
    elegirCuenta(selectCuentaTodas, ids.size === 1 ? [...ids][0] : '');
    listaOrdenes.innerHTML = ordenesPendientes.map((orden, i) => {
        const aviso = orden.duplicada ? 'Ya importada' : (!orden.finalizada ? 'No finalizada' : '');
        const avisoSustituye = orden.sustituye !== null ? `Sustituye la aportación periódica del ${formatoFechaES(orden.fechaSustituida)}` : '';
        const total = orden.participaciones * orden.precio;
        return `
            <div class="orden-fila ${orden.seleccionada ? '' : 'desmarcada'}">
                <input type="checkbox" class="orden-check" data-i="${i}" ${orden.seleccionada ? 'checked' : ''} aria-label="Importar esta orden">
                <div class="orden-info">
                    <div class="orden-cabecera">
                        <b>${ayudas.formatoFechaES(orden.fecha)}</b>
                        <span class="texto-isin">${escaparHTML(orden.isin)}</span>
                        ${orden.estado ? `<span class="pildora">${escaparHTML(orden.estado)}</span>` : ''}
                        ${aviso ? `<span class="pildora pildora-aviso">${aviso}</span>` : ''}
                        ${avisoSustituye ? `<span class="pildora pildora-recurrente">${avisoSustituye}</span>` : ''}
                    </div>
                    ${orden.conocido
                        ? `<span class="orden-nombre-conocido">${escaparHTML(orden.nombre)}</span>`
                        : `<input type="text" class="orden-nombre" data-isin="${escaparHTML(orden.isin)}" value="${escaparHTML(orden.nombre)}" placeholder="Nombre del fondo (nuevo ISIN)">`}
                    <small>${formatoDecimal(orden.participaciones, 6)} part. × ${formatoDecimal(orden.precio, 4)} € = <b>${formatoEuros(total)}</b></small>
                    ${hayCuentas ? `<select class="orden-cuenta" data-i="${i}" aria-label="Cuenta de esta orden">${opciones}</select>` : ''}
                </div>
            </div>`;
    }).join('');

    listaOrdenes.querySelectorAll('.orden-check').forEach(check => {
        check.addEventListener('change', () => {
            const orden = ordenesPendientes[Number(check.getAttribute('data-i'))];
            orden.seleccionada = check.checked;
            check.closest('.orden-fila').classList.toggle('desmarcada', !check.checked);
            actualizarResumen();
        });
    });

    listaOrdenes.querySelectorAll('.orden-cuenta').forEach(select => {
        const orden = ordenesPendientes[Number(select.getAttribute('data-i'))];
        elegirCuenta(select, orden.cuentaId);
        select.addEventListener('change', () => { orden.cuentaId = select.value; });
    });

    // Un ISIN nuevo puede aparecer en varias órdenes: el nombre se escribe una sola vez
    listaOrdenes.querySelectorAll('.orden-nombre').forEach(input => {
        input.addEventListener('input', () => {
            const isin = input.getAttribute('data-isin');
            ordenesPendientes.filter(o => o.isin === isin).forEach(o => { o.nombre = input.value; });
            listaOrdenes.querySelectorAll(`.orden-nombre[data-isin="${isin}"]`).forEach(otro => {
                if (otro !== input) otro.value = input.value;
            });
        });
    });

    actualizarResumen();
}

export async function importarOrdenesDesdeArchivo(archivo) {
    try {
        ordenesPendientes = await leerOrdenes(archivo);
    } catch (error) {
        return alert(`No se ha podido leer el archivo de órdenes.\n\n${error.message}`);
    }
    if (ordenesPendientes.length === 0) return alert('No se ha encontrado ninguna orden válida en el archivo.');
    renderizarVistaPrevia();
    ayudas.abrirModal(modalImportar);
}

function confirmarImportacion() {
    const seleccionadas = ordenesPendientes.filter(o => o.seleccionada);
    const sustituir = seleccionadas.filter(o => o.sustituye !== null).map(o => o.sustituye);
    const anteriores = obtenerInversiones();
    const nuevas = seleccionadas.map(o => {
        const nueva = {
            nombre: o.nombre.trim() || o.isin,
            isin: o.isin,
            tipo: o.tipo,
            cantidad: o.participaciones,
            precio: o.precio,
            fecha: o.fecha
        };
        if (o.cuentaId) nueva.cuentaId = o.cuentaId;
        // La orden real sustituye a una aportación periódica: si esta contaba como salida del ciclo, sigue contando
        const sustituida = o.sustituye !== null ? anteriores[o.sustituye] : null;
        if (sustituida && sustituida.movimientoId) {
            nueva.movimientoId = sustituida.movimientoId;
            nueva.desdePendiente = (sustituida.desdePendiente || []).map(e => ({ ...e }));
        }
        if (sustituida && sustituida.cuentaId && !nueva.cuentaId) nueva.cuentaId = sustituida.cuentaId;
        return nueva;
    });
    if (sustituir.length) eliminarInversiones(sustituir);
    anadirInversiones(nuevas);
    const heredadas = nuevas.filter(op => op.movimientoId);
    if (heredadas.length) {
        heredadas.forEach(sincronizarDesdeOperacion);
        anadirInversiones([]); // guarda lo asignado tras ajustarlo
        if (ayudas.alCambiarVinculos) ayudas.alCambiarVinculos();
    }
    ayudas.cerrarModal(modalImportar);
    ayudas.alImportar();
    const extra = alImportarOperaciones(nuevas);
    if (extra === null) return; // se ha abierto el repaso
    ayudas.mostrarToast((nuevas.length === 1 ? '1 orden importada' : `${nuevas.length} órdenes importadas`) +
        (sustituir.length ? ` · ${sustituir.length} ${sustituir.length === 1 ? 'aportación periódica sustituida' : 'aportaciones periódicas sustituidas'}` : '') + extra);
}

// Desde la ventana "Nueva operación": solo admite órdenes del bróker (no extractos del banco ni copias)
async function importarDesdeFormularioInversion(archivo) {
    if (archivo.name.split('.').pop().toLowerCase() === 'xls') {
        return alert('Este formato de Excel antiguo (.xls) no se puede leer. Ábrelo y guárdalo como .xlsx o .csv.');
    }
    let filas;
    try {
        filas = await leerFilasArchivo(archivo);
    } catch (error) {
        return alert(`No se ha podido leer el archivo.\n\n${error.message}`);
    }
    if (!sonOrdenesDeBroker(filas)) {
        return alert('Este archivo no parece de órdenes del bróker: no tiene una columna ISIN.\n\n' +
            'Si es un extracto del banco o una copia de seguridad, impórtalo desde Ajustes → Importar datos.');
    }
    document.getElementById('btn-cerrar-inversion').click(); // cierra la ventana de nueva operación
    await importarOrdenesDesdeArchivo(archivo);
}

export function iniciarImportacionOrdenes(funcionesAyuda) {
    ayudas = funcionesAyuda;
    const inputArchivo = document.getElementById('input-archivo-ordenes');
    document.getElementById('btn-importar-ordenes-inversion').addEventListener('click', () => inputArchivo.click());
    inputArchivo.addEventListener('change', () => {
        const archivo = inputArchivo.files[0];
        if (archivo) importarDesdeFormularioInversion(archivo).finally(() => { inputArchivo.value = ''; });
    });
    btnConfirmar.addEventListener('click', confirmarImportacion);
    // La cuenta de arriba es para todas las órdenes
    selectCuentaTodas.addEventListener('change', () => {
        ordenesPendientes.forEach(o => { o.cuentaId = selectCuentaTodas.value; });
        listaOrdenes.querySelectorAll('.orden-cuenta').forEach(select => { elegirCuenta(select, selectCuentaTodas.value); });
    });
    document.getElementById('btn-cerrar-importar').addEventListener('click', () => ayudas.cerrarModal(modalImportar));
    modalImportar.addEventListener('click', (e) => { if (e.target === modalImportar) ayudas.cerrarModal(modalImportar); });
}
