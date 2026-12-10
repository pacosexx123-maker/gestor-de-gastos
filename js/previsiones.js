// Periodos futuros: lo previsto. El selector de periodo puede ir hasta 12 periodos más allá del actual
// (meses o ciclos de nómina); en ellos se ve lo que caerá:
//  - los recurrentes de gasto e ingreso (Ajustes > Recurrentes) en el día que les toca,
//  - en "De nómina a nómina", la nómina prevista al empezar cada ciclo (si ningún recurrente la apunta ya),
//    con el importe de la última nómina apuntada,
//  - los movimientos ya apuntados con fecha futura.
// Los previstos que se generan aquí no se guardan nunca: llevan previsto: true y un id 'previsto-…'.
//
// Nada de lo previsto cuenta antes de su fecha: ni en los saldos, ni en el patrimonio, ni en el periodo actual.
// Por eso los cálculos de un periodo usan movimientosQueCuentan(): lo apuntado hasta hoy, y en los periodos
// futuros (que aún no han empezado) todo lo previsto de ese periodo.

import { periodoDeFecha, periodoActual, periodoDesplazado, rangoPeriodo, esModoNomina, categoriaNomina, sumarDias } from './periodos.js?v=95';
import { obtenerRecurrentes } from './recurrentes.js?v=95';
import { obtenerFechaHoy, diasDelMes, sumarMeses } from './utils.js?v=95';

export const PERIODOS_FUTUROS = 12;

export const periodoMaximo = () => periodoDesplazado(periodoActual(), PERIODOS_FUTUROS);
export const esPeriodoFuturo = clave => !!clave && clave > periodoActual();
// Un movimiento que aún no ha llegado: generado aquí o apuntado con fecha futura
export const esPrevisto = m => !!m && (!!m.previsto || (m.fecha || '') > obtenerFechaHoy());

// Recurrentes que caen entre dos fechas (después de hoy y de lo que ya se apuntó)
function recurrentesEntre(inicio, fin, hoy) {
    const lista = [];
    obtenerRecurrentes().forEach(r => {
        if (!r || !r.activo || r.ambito !== 'gasto' || !r.datos) return;
        for (let mes = inicio.substring(0, 7); mes <= fin.substring(0, 7); mes = sumarMeses(mes, 1)) {
            if (r.ultimoMes && mes <= r.ultimoMes) continue;
            const fecha = `${mes}-${String(Math.min(Number(r.dia) || 1, diasDelMes(mes))).padStart(2, '0')}`;
            if (fecha < inicio || fecha > fin || fecha <= hoy) continue;
            lista.push({ ...r.datos, fecha, recurrenteId: r.id, previsto: true, id: `previsto-${r.id}-${mes}` });
        }
    });
    return lista;
}

// La última nómina apuntada (para la prevista)
function ultimaNomina(movimientos, categoria, hoy) {
    let ultima = null;
    movimientos.forEach(m => {
        if (m && m.tipo === 'ingreso' && m.categoria === categoria && !m.apartado && (m.fecha || '') <= hoy && (!ultima || m.fecha > ultima.fecha)) ultima = m;
    });
    return ultima;
}

// Lo generado (recurrentes y nómina prevista) de los periodos futuros, hasta el máximo del selector
let cache = { firma: '', lista: [] };
export function previstosFuturos(movimientos) {
    const hoy = obtenerFechaHoy();
    const actual = periodoActual();
    const nomina = esModoNomina();
    const categoria = nomina ? categoriaNomina() : '';
    const ultima = categoria ? ultimaNomina(movimientos, categoria, hoy) : null;
    const nominasFuturas = categoria ? movimientos.filter(m => m && m.tipo === 'ingreso' && m.categoria === categoria && (m.fecha || '') > hoy).map(m => m.fecha).join() : '';
    const firma = [hoy, actual, nomina, categoria, ultima ? `${ultima.fecha}:${ultima.cantidad}:${ultima.cuentaId || ''}` : '', nominasFuturas,
        periodoDesplazado(actual, 1), JSON.stringify(obtenerRecurrentes())].join('|');
    if (cache.firma === firma) return cache.lista;
    const lista = [];
    for (let i = 1, clave = periodoDesplazado(actual, 1); i <= PERIODOS_FUTUROS; i++, clave = periodoDesplazado(clave, 1)) {
        const rango = rangoPeriodo(clave);
        if (!rango) continue;
        const delPeriodo = recurrentesEntre(rango.inicio, rango.fin, hoy);
        lista.push(...delPeriodo);
        if (ultima) {
            const yaEsta = m => m.tipo === 'ingreso' && m.categoria === categoria && m.fecha >= rango.inicio && m.fecha <= sumarDias(rango.inicio, 19);
            if (!delPeriodo.some(yaEsta) && !movimientos.some(m => m && yaEsta(m))) {
                lista.push({
                    tipo: 'ingreso', categoria, cantidad: ultima.cantidad, concepto: 'Nómina prevista', cuentaId: ultima.cuentaId || '',
                    fecha: rango.inicio, previsto: true, nominaPrevista: true, id: `previsto-nomina-${clave}`
                });
            }
        }
    }
    cache = { firma, lista };
    return lista;
}

// Lo que cuenta en los cálculos de cualquier periodo: lo apuntado hasta hoy y, en los periodos futuros, todo
// lo previsto (apuntado con fecha futura o generado). Lo apuntado con fecha futura dentro del periodo actual no
// cuenta hasta su día (se ve en la Lista como previsto).
export function movimientosQueCuentan(movimientos) {
    const hoy = obtenerFechaHoy();
    const actual = periodoActual();
    const reales = movimientos.filter(m => m && ((m.fecha || '') <= hoy || periodoDeFecha(m.fecha) > actual));
    return [...reales, ...previstosFuturos(movimientos)];
}

// Para pintar: los previstos que se ven en unos periodos (los generados y lo apuntado con fecha futura)
export function previstosDe(movimientos, meses) {
    const elegidos = new Set(meses);
    return previstosFuturos(movimientos).filter(m => elegidos.has(periodoDeFecha(m.fecha)));
}
