// Almacén de los datos de la app en el navegador (localStorage).
// Cada dato tiene un valor por defecto; si lo guardado no es válido, se usa el de por defecto.

const CLAVES = {
    movimientos: 'gastos',
    categorias: 'categorias',
    apartados: 'apartados',
    presupuestos: 'presupuestos',
    recurrentes: 'recurrentes',
    cuentas: 'cuentas',
    objetivos: 'objetivos',
    aportaciones: 'aportaciones',
    historicoValor: 'historicoValor',
    reglas: 'reglasCategorias',
    grupos: 'grupos',
    divididos: 'divididos',
    traspasos: 'traspasos',
    patrimonioMensual: 'patrimonioMensual'
};

const POR_DEFECTO = {
    movimientos: [],
    categorias: { gasto: ['Comida', 'Transporte', 'Ocio', 'Compras', 'Salud', 'Otros'], ingreso: ['Nómina', 'Bizum', 'Otros'] },
    // Un apartado es un gasto aparte (como "Hogar"): no se suma al gasto personal y tiene su propia tarjeta
    apartados: [{ id: 'hogar', nombre: 'Hogar', acumulado: true }],
    presupuestos: {},
    recurrentes: [],
    cuentas: [],
    objetivos: [],
    // Dinero que se mueve de una cuenta a un objetivo (o al revés). Es un traspaso: no cuenta como gasto.
    // [{ id, objetivoId, cuentaId, importe, fecha, tipo: 'aportacion' | 'retirada', recurrenteId? }]
    aportaciones: [],
    historicoValor: [],
    // Reglas aprendidas para categorizar: [{ patron, tipo, categoria, apartado }]
    reglas: [],
    // Grupos de gasto y a qué grupo va cada categoría (grupos.js crea los de siempre la primera vez)
    grupos: {},
    // Gastos divididos: lo que te deben de los gastos que pagaste por varios (divididos.js)
    divididos: {},
    // Traspasos entre cuentas: [{ id, desde, a, importe, fecha, nota? }] (traspasos.js). No son gasto ni ingreso.
    traspasos: [],
    // Foto del patrimonio de cada mes: { 'AAAA-MM': total } (patrimonio.js)
    patrimonioMensual: {}
};

// Versión de lo guardado: sube con cada escritura en localStorage (de cualquier parte de la app). Las pantallas
// que se pintan al entrar (Resumen, Ajustes) la comparan para no volver a pintarse si nada ha cambiado.
// No cuentan las claves de estado de la pantalla, que no cambian lo que se ve en ellas.
let version = 0;
const SIN_VERSION = new Set(['seccionActiva', 'vistaGastos']);
try {
    const proto = Storage.prototype;
    ['setItem', 'removeItem', 'clear'].forEach(metodo => {
        const original = proto[metodo];
        proto[metodo] = function (clave, ...resto) {
            if (metodo === 'clear' || !SIN_VERSION.has(String(clave))) version++;
            return original.call(this, clave, ...resto);
        };
    });
} catch (error) { /* sin almacenamiento */ }
export const versionDatos = () => version;

function copia(valor) {
    return JSON.parse(JSON.stringify(valor));
}

export function leerDato(nombre) {
    const defecto = POR_DEFECTO[nombre];
    try {
        const texto = localStorage.getItem(CLAVES[nombre]);
        if (texto === null) return copia(defecto);
        const valor = JSON.parse(texto);
        const mismoTipo = Array.isArray(defecto) ? Array.isArray(valor) : (valor && typeof valor === 'object' && !Array.isArray(valor));
        return mismoTipo ? valor : copia(defecto);
    } catch (error) {
        return copia(defecto);
    }
}

// Si el almacenamiento está lleno, avisa (main.js muestra el mensaje) en lugar de romper la app
export function guardarTexto(clave, texto) {
    try {
        localStorage.setItem(clave, texto);
        return true;
    } catch (error) {
        window.dispatchEvent(new CustomEvent('almacen-lleno'));
        return false;
    }
}

export function guardarDato(nombre, valor) {
    return guardarTexto(CLAVES[nombre], JSON.stringify(valor));
}

// Dónde aparece cada cuenta al añadir: "Gastos e ingresos" e "Inversiones". Las cuentas de antes no tienen
// estas opciones y valen para las dos (no se ocultan). Los traspasos usan siempre todas las cuentas.
export function usosCuenta(c) {
    return { gastos: !!c && c.paraGastos !== false, inversiones: !!c && c.paraInversiones !== false };
}
export const valeParaTipo = (c, tipo) => (tipo === 'inversion' ? usosCuenta(c).inversiones : usosCuenta(c).gastos);

// Lo que hay en un objetivo: lo aportado (ahorrado, que llevan las aportaciones) menos los gastos pagados con él
// (movimientos de tipo Gasto con su objetivoId). Los gastos salen de la cuenta del objetivo como cualquier otro.
export function ahorradoObjetivo(o, movimientos = leerDato('movimientos')) {
    if (!o) return 0;
    let total = parseFloat(o.ahorrado) || 0;
    const d = new Date();
    const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // Un gasto con fecha futura aún no ha salido del objetivo (como en el saldo de la cuenta)
    (Array.isArray(movimientos) ? movimientos : []).forEach(m => {
        if (m && m.objetivoId === o.id && m.tipo === 'gasto' && (m.fecha || '') <= hoy) total -= parseFloat(m.cantidad) || 0;
    });
    return Math.round(total * 100) / 100;
}

export function nuevoId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// --- LISTA CENTRAL DE TODO LO QUE GUARDA LA APP ---
// Cada clave de localStorage que use la app TIENE que estar aquí (pruebas/claves-copia.mjs falla si no).
// La copia de seguridad guarda tal cual todas las claves de la app salvo las de 'dispositivo', y al restaurar
// se ponen tal cual: la app queda exactamente igual que en el original.
//   'dato': datos del usuario · 'preferencia': ajustes, preferencias y estado de la app (también recordatorios ya
//   mostrados) · 'dispositivo': propio de este dispositivo, no viaja en la copia (el PIN y la contraseña
//   recordada, por seguridad; el registro de "Archivos", cuyo contenido está en IndexedDB de este dispositivo)
export const CLAVES_APP = {
    // Datos
    gastos: 'dato', categorias: 'dato', apartados: 'dato', presupuestos: 'dato', recurrentes: 'dato', cuentas: 'dato',
    objetivos: 'dato', aportaciones: 'dato', historicoValor: 'dato', reglasCategorias: 'dato', grupos: 'dato',
    divididos: 'dato', traspasos: 'dato', inversiones: 'dato', carteras: 'dato', valoraciones: 'dato',
    patrimonioMensual: 'dato', // foto del patrimonio a final de cada mes (patrimonio.js)
    migracionApartados: 'dato', // migración ya hecha sobre estos datos: si faltara, se repetiría
    // Ajustes y preferencias
    tema: 'preferencia', paleta: 'preferencia', colorApp: 'preferencia', cicloCuentas: 'preferencia', diaCobro: 'preferencia',
    categoriaNomina: 'preferencia', cicloDesde: 'preferencia', modoDiscreto: 'preferencia', discretoAlAbrir: 'preferencia',
    importarInversiones: 'preferencia', vistaGastos: 'preferencia', seccionInicio: 'preferencia', seccionActiva: 'preferencia',
    modoDistribucion: 'preferencia', modoAnalisisGastos: 'preferencia', ambitoAnalisisGastos: 'preferencia', totalesPorDia: 'preferencia',
    ultimaCuentaPorTipo: 'preferencia', avisosGrupos: 'preferencia', bienvenidaVista: 'preferencia', diasRecordatorio: 'preferencia',
    recordatorioPospuesto: 'preferencia', ultimaCopia: 'preferencia', tecladoImporte: 'preferencia',
    avisoInstalarVisto: 'preferencia', // aviso de iPhone para añadirla a la pantalla de inicio (iphone.js)
    // Lo ya visto: tutoriales, pistas y configuración inicial (guia.js, configuracion-inicial.js)
    tutorialesVistos: 'preferencia', pistasVistas: 'preferencia', mostrarPistas: 'preferencia', configInicialVista: 'preferencia',
    // Propias de este dispositivo
    bloqueo: 'dispositivo', contrasenaCopia: 'dispositivo', exportaciones: 'dispositivo'
};

// Claves que viajan en la copia: todas las guardadas salvo las del dispositivo. Una clave que no esté en la lista
// también viaja (nunca se pierde nada), pero se avisa en la consola para añadirla.
export function clavesParaCopia() {
    const claves = [];
    for (let i = 0; i < localStorage.length; i++) {
        const clave = localStorage.key(i);
        if (CLAVES_APP[clave] === 'dispositivo') continue;
        if (!(clave in CLAVES_APP)) console.error(`Clave "${clave}" sin clasificar en CLAVES_APP (datos.js)`);
        claves.push(clave);
    }
    return claves.sort();
}

// Claves de localStorage de todos los datos (para "Borrar todo")
export const CLAVES_ALMACEN = Object.keys(CLAVES_APP);
