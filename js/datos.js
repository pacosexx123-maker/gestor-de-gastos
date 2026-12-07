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
    traspasos: 'traspasos'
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
    traspasos: []
};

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

export function nuevoId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Claves de localStorage de todos los datos (para "Borrar todo")
export const CLAVES_ALMACEN = Object.values(CLAVES);
