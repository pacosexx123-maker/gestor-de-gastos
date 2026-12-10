// Tutoriales de Ajustes > Cómo funciona la app. Cada uno es una lista de pasos que guia.js recorre sobre la
// pantalla de verdad:
//   antes(h)  deja la pantalla como tiene que estar (pestaña, vista, ventana abierta…). Se repite al volver
//             con "Atrás", así que no depende del paso anterior.
//   el        selector o función que da el elemento que se destaca (sin él, o si no se ve, la burbuja va en
//             el centro).
//   accion    el elemento se puede tocar (abrir el formulario, cambiar de vista…): al tocarlo se pasa al
//             paso siguiente, igual que con "Siguiente".
// necesita(d): si la app no tiene datos suficientes para enseñarlo, el tutorial se hace con datos de ejemplo
// (datosDeEjemplo), que nunca se guardan (guia-ejemplo.js).
//
// Toda función nueva de la app tiene que tener aquí su tutorial (CLAUDE.md).

const $ = id => document.getElementById(id);
const primero = selector => document.querySelector(selector);
const seccionDe = selector => () => { const el = primero(selector); return el && (el.closest('section') || el); };

const ICONOS = {
    previstos: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/><polyline points="11 14 14 16.5 11 19"/></svg>',
    mas: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    deslizar: '<svg viewBox="0 0 24 24"><polyline points="15 6 9 12 15 18"/><line x1="9" y1="12" x2="21" y2="12"/></svg>',
    resumen: '<svg viewBox="0 0 24 24"><path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><polyline points="9 21 9 13 15 13 15 21"/></svg>',
    grupos: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    combinadas: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="14" height="10" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-4"/></svg>',
    vistas: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    ciclo: '<svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    cuentas: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
    objetivos: '<svg viewBox="0 0 24 24"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    inversiones: '<svg viewBox="0 0 24 24"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>',
    dividir: '<svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    patrimonio: '<svg viewBox="0 0 24 24"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/></svg>',
    privacidad: '<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>'
};

// Una fila de la lista de Gastos (la primera)
const filaLista = () => { const f = primero('#lista-gastos .g-mov-fila'); return f && (f.parentElement || f); };

export const TUTORIALES = [
    {
        id: 'anadir', icono: ICONOS.mas, color: 'bg-ingreso',
        titulo: 'Añadir un movimiento', linea: 'El importe, la categoría, para quién, la cuenta y Guardar',
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); }, el: '#btn-abrir-formulario', accion: true,
                titulo: 'El botón +', texto: 'Desde Resumen o Gastos, toca aquí para apuntar un gasto, un ingreso o una inversión.' },
            { antes: h => h.formulario('gasto'), el: '.mf-tipo',
                titulo: 'Gasto, ingreso o inversión', texto: 'Elige qué vas a apuntar. Una inversión cuenta como salida y queda pendiente en Inversiones.' },
            { antes: h => h.formulario('gasto'), el: '#mf-importe',
                titulo: 'El importe', texto: 'Al tocar + sale el teclado de tu móvil para escribirlo (con coma o punto). Si prefieres el teclado grande de la app, cámbialo en Ajustes > Apariencia.' },
            { antes: h => h.formulario('gasto'), el: '.mf-categorias-marco',
                titulo: 'Categoría', texto: 'Toca en qué lo has gastado. Las que más usas salen primero.' },
            { antes: h => h.formulario('gasto'), el: '#mf-para',
                titulo: 'Para', texto: 'Personal, un apartado como Hogar o «Dividir» si lo has pagado tú por varios.' },
            { antes: h => h.formulario('gasto'), el: '.mf-opciones',
                titulo: 'Cuenta, fecha, repetir y nota', texto: 'Cambia la cuenta o el día, repítelo cada mes (como el alquiler) o añade una nota.' },
            { antes: h => h.formulario('gasto'), el: '#btn-guardar-gasto',
                titulo: 'Guardar y deshacer', texto: 'Guarda con este botón. Si te has equivocado, toca «Deshacer» en el aviso que sale abajo.' }
        ]
    },
    {
        id: 'deslizar', icono: ICONOS.deslizar, color: 'bg-neutro',
        titulo: 'Editar, duplicar y eliminar', linea: 'Toca un movimiento o deslízalo a un lado',
        necesita: d => d.movimientosPeriodo >= 1,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('lista'); }, el: filaLista,
                titulo: 'Tus movimientos', texto: 'En la vista Lista están todos, por días. Toca uno para abrirlo y cambiar lo que quieras.' },
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('lista'); }, el: filaLista, accion: true,
                titulo: 'Desliza a un lado', texto: 'Deslízalo hacia la izquierda y aparecen Duplicar, Editar y Eliminar. Siempre puedes deshacer.' },
            { antes: h => { h.seccion('gastos'); h.vista('lista'); h.editarPrimero(); }, el: '#mf-enlaces',
                titulo: 'También dentro', texto: 'Con un movimiento abierto, abajo tienes «Duplicar» y «Eliminar movimiento».' }
        ]
    },
    {
        id: 'resumen', icono: ICONOS.resumen, color: 'bg-ingreso',
        titulo: 'El Resumen', linea: 'Tu ahorro, el periodo, en qué se ha ido, cuentas y objetivos',
        necesita: d => d.movimientosPeriodo >= 3 && d.cuentas >= 1 && d.objetivos >= 1,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '.r-ahorro',
                titulo: 'Lo que ahorras', texto: 'Lo que entra menos lo que sale en el mes o el ciclo. Debajo, los ingresos y los gastos.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '.r-cabecera',
                titulo: 'Elige el periodo', texto: 'Las flechas pasan de un mes a otro. Toca el nombre para elegir uno o varios meses.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: seccionDe('#r-donde'),
                titulo: 'En qué se ha ido', texto: 'Tus grupos con lo gastado y su límite. Toca uno para ver sus gastos.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: seccionDe('#lista-cuentas'),
                titulo: 'Cuentas', texto: 'Una tarjeta por cuenta con su saldo al día. Desliza para ver todas y toca una para editarla.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: seccionDe('#lista-objetivos'),
                titulo: 'Objetivos', texto: 'Lo que llevas ahorrado para cada meta. Aporta o retira dinero desde aquí.' }
        ]
    },
    {
        id: 'grupos', icono: ICONOS.grupos, color: 'bg-hogar',
        titulo: 'Grupos y límites', linea: 'Reúne tus categorías y ponles un límite al mes',
        necesita: d => d.gastosPeriodo >= 1,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('grupos'); }, el: '#g-vista-grupos .g-grupo[data-tarjeta]:not(.g-combinada)',
                titulo: 'Grupos', texto: 'Cada categoría pertenece a un grupo: Fijos, Día a día, Caprichos e Inversión. Toca uno para ver sus gastos.' },
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('grupos'); }, el: '#g-vista-grupos .g-grupo:not(.g-combinada) .g-tarjeta-mas',
                titulo: 'Su menú', texto: 'Con ⋯ o manteniendo pulsada la tarjeta: Editar, Límite (ponerlo, cambiarlo o quitarlo), Tamaño y Eliminar.' },
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('grupos'); }, el: '#g-vista-grupos .g-grupos',
                titulo: 'Tamaño y orden', texto: 'Una tarjeta (también la de Hogar) puede ser pequeña o ancha. Mantenla pulsada y arrástrala a cualquier sitio, también arriba del todo.' },
            { antes: h => { h.sinVentanas(); h.apartado('grupos'); }, el: '#lista-grupos',
                titulo: 'En Ajustes', texto: 'En Ajustes › Grupos de gasto creas grupos, eliges sus categorías y los ordenas arrastrando.' },
            { antes: h => { h.apartado('grupos'); setTimeout(() => h.ventana('modal-grupo', '#lista-grupos [data-editar-grupo]'), 650); }, el: '#grupo-iconos',
                titulo: 'Color e icono', texto: 'Al editar un grupo eliges su color y su icono: la tarjeta de Gastos lleva ese color y el icono de fondo.' }
        ]
    },
    {
        id: 'combinadas', icono: ICONOS.combinadas, color: 'bg-hogar',
        titulo: 'Tarjetas combinadas', linea: 'Varios grupos en una tarjeta, con su propio límite',
        necesita: d => d.combinadas >= 1 && d.gastosPeriodo >= 1,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('grupos'); }, el: '#g-vista-grupos .g-combinada',
                titulo: 'Una tarjeta combinada', texto: 'Suma varios grupos en una sola tarjeta, por ejemplo Día a día y Caprichos, con su propio límite.' },
            { antes: h => { h.sinVentanas(); h.apartado('grupos'); }, el: '#btn-nueva-combinada-ajustes',
                titulo: 'Crea las tuyas', texto: 'Desde Ajustes › Grupos de gasto. En Gastos puedes ponerla ancha desde su menú, y verla también en el Resumen.' }
        ]
    },
    {
        id: 'vistas', icono: ICONOS.vistas, color: 'bg-neutro',
        titulo: 'Vistas de Gastos y filtros', linea: 'Grupos, Lista, Calendario, 12 meses, filtros y buscar',
        necesita: d => d.movimientosPeriodo >= 1,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('grupos'); }, el: '#selector-vista-gastos',
                titulo: 'Cuatro vistas', texto: 'Mira tus gastos por grupos, en una lista, en un calendario o en los últimos 12 meses (o ciclos).' },
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('calendario'); }, el: '#g-vista-calendario',
                titulo: 'Calendario', texto: 'Lo que has gastado cada día. Toca un día para ver sus movimientos.' },
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('meses'); }, el: '#g-vista-meses',
                titulo: '12 meses', texto: 'Compara los últimos doce periodos de un vistazo.' },
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('lista'); }, el: '.g-filtros',
                titulo: 'Filtros', texto: 'En la Lista, filtra por grupo con estas píldoras, o por tipo, categoría y cuenta en «Filtros».' },
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('lista'); }, el: '#btn-buscar-gastos',
                titulo: 'Buscar', texto: 'Busca por concepto, categoría o nota en todos los meses.' }
        ]
    },
    {
        id: 'ciclo', icono: ICONOS.ciclo, color: 'bg-ingreso',
        titulo: 'De nómina a nómina', linea: 'Cuenta tus meses desde que cobras',
        pasos: [
            { antes: h => { h.sinVentanas(); h.apartado('periodo'); }, el: '[data-grupo="ciclo"]',
                titulo: 'Mes natural o de nómina a nómina', texto: 'Cuenta del día 1 al último del mes, o desde que cobras hasta el cobro siguiente.' },
            { antes: h => { h.sinVentanas(); h.apartado('periodo'); }, el: () => { const n = $('ajustes-nomina'); return n && !n.classList.contains('oculto') ? n : null; },
                titulo: 'El día de cobro', texto: 'Cada nómina que apuntas empieza un ciclo. Si aún no está apuntada, se usa el día de cobro aproximado.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '.r-cabecera',
                titulo: 'En toda la app', texto: 'El Resumen, Gastos y los límites se cuentan por ciclos, y las flechas pasan de uno a otro.' }
        ]
    },
    {
        id: 'previstos', icono: ICONOS.previstos, color: 'bg-neutro',
        titulo: 'Periodos previstos', linea: 'Mira lo que viene: recurrentes, nómina y previsión',
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#r-mes-siguiente',
                titulo: 'Hacia delante', texto: 'Con esta flecha (o tocando el nombre del periodo) puedes ver hasta 12 periodos más allá del actual. Llevan la etiqueta «Previsto».' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#r-ahorro',
                titulo: 'La previsión', texto: 'En un periodo previsto, aquí sale lo que entrará menos lo que saldrá: tus recurrentes, la nómina prevista (de nómina a nómina) y lo apuntado con fecha futura.' },
            { antes: h => { h.sinVentanas(); h.seccion('gastos'); h.vista('lista'); }, el: '#g-periodo-boton',
                titulo: 'En Gastos', texto: 'Lo previsto sale más claro y con «Previsto». Los grupos y sus límites se calculan con ello. Puedes elegir varios periodos, pasados y futuros.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: seccionDe('#lista-cuentas'),
                titulo: 'No toca tus saldos', texto: 'Nada de lo previsto cuenta en los saldos, el patrimonio ni el periodo actual hasta que llega su fecha.' }
        ]
    },
    {
        id: 'cuentas', icono: ICONOS.cuentas, color: 'bg-hogar',
        titulo: 'Cuentas y traspasos', linea: 'Saldos, traspasos y cuentas con saldo independiente',
        necesita: d => d.cuentas >= 1,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: seccionDe('#lista-cuentas'),
                titulo: 'Tus cuentas', texto: 'Cada gasto o ingreso cambia el saldo de su cuenta. Toca una para ver sus movimientos.' },
            { antes: h => { h.seccion('resumen'); h.ventana('modal-cuenta', '#lista-cuentas [data-cuenta]'); }, el: '#cuenta-previa',
                titulo: 'Su aspecto', texto: 'Elige su color y su tipo (corriente, ahorro, efectivo, inversión…). Arriba ves cómo queda.' },
            { antes: h => { h.seccion('resumen'); h.ventana('modal-cuenta', '#lista-cuentas [data-cuenta]'); }, el: seccionDe('#cuenta-en-patrimonio'),
                titulo: 'En el patrimonio', texto: 'Apágalo para que una cuenta no sume en tu patrimonio (las de saldo independiente vienen apagadas).' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#btn-traspasar-cuentas',
                titulo: 'Traspasos', texto: 'Mueve dinero de una cuenta a otra. No cuenta como gasto ni como ingreso.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#btn-nueva-cuenta', accion: true,
                titulo: 'Añadir una cuenta', texto: 'Pon su nombre y el saldo que tiene hoy, y elige dónde aparece al apuntar.' },
            { antes: h => { h.seccion('resumen'); h.ventana('modal-cuenta', '#btn-nueva-cuenta'); }, el: seccionDe('#cuenta-uso'),
                titulo: 'Saldo independiente', texto: 'Para una tarjeta restaurante o de empresa: tiene su propio grupo y no cuenta en tu ahorro ni en tus límites. Si quitas su tarjeta de Gastos (⋯ › Eliminar), aquí puedes volver a mostrarla.' }
        ]
    },
    {
        id: 'patrimonio', icono: ICONOS.patrimonio, color: 'bg-ingreso',
        titulo: 'Tu patrimonio', linea: 'Todo lo que tienes, cuenta a cuenta, y cómo cambia cada mes',
        necesita: d => d.cuentas >= 1,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#r-patrimonio .pat-total',
                titulo: 'Tu patrimonio', texto: 'La suma de tus cuentas, con las inversiones al último precio. No depende del periodo elegido.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#r-patrimonio .pat-filas',
                titulo: 'Cuenta a cuenta', texto: 'Cada cuenta con su color y su parte del total. Debajo, sus carteras, su efectivo y sus objetivos.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#r-patrimonio .pat-variacion',
                titulo: 'Este mes', texto: 'Cuánto ha cambiado desde final del mes pasado. Toca el patrimonio para verlo mes a mes.' }
        ]
    },
    {
        id: 'objetivos', icono: ICONOS.objetivos, color: 'bg-activos',
        titulo: 'Objetivos y aportaciones', linea: 'Ahorra para una meta y sigue lo que llevas',
        necesita: d => d.objetivos >= 1 && d.cuentas >= 1,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: () => { const l = $('lista-objetivos'); return l && l.firstElementChild; },
                titulo: 'Un objetivo', texto: 'Una meta con su importe, como un viaje. Debajo, la cuenta donde se guarda su dinero.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#lista-objetivos [data-aportar]',
                titulo: 'Aportar', texto: 'Desde su misma cuenta solo apartas dinero (el saldo no cambia); desde otra, es un traspaso. También puedes retirarlo.' },
            { antes: h => { h.seccion('resumen'); h.ventana('modal-objetivo', '#btn-nuevo-objetivo'); }, el: '#objetivo-cuenta-bloque',
                titulo: 'Dónde se guarda', texto: 'Es una hucha dentro de la cuenta. Para pagar algo con él, elige el objetivo en la cuenta del gasto.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#btn-nuevo-objetivo',
                titulo: 'Crea los tuyos', texto: 'Ponle un nombre y cuánto quieres juntar. Las aportaciones pueden repetirse cada mes.' }
        ]
    },
    {
        id: 'inversiones', icono: ICONOS.inversiones, color: 'bg-invertido',
        titulo: 'Inversiones y dinero pendiente', linea: 'Tu cartera, lo pendiente de asignar y lo importado',
        necesita: d => d.inversiones >= 1 && d.pendiente,
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('inversiones'); }, el: '#inv-pendiente',
                titulo: 'Dinero pendiente de asignar', texto: 'Lo que apuntas como «Inversión» en Gastos espera aquí hasta que digas en qué lo has invertido.' },
            { antes: h => { h.sinVentanas(); h.seccion('inversiones'); }, el: '#inv-sin-cuenta',
                titulo: 'En qué cuenta está', texto: 'Las inversiones sin cuenta salen aparte en el patrimonio. Toca «Asignar» para ponerlas en su cuenta, una a una o todas a la vez.' },
            { antes: h => { h.sinVentanas(); h.seccion('inversiones'); }, el: '#inv-hero',
                titulo: 'Tu cartera', texto: 'Lo que vale hoy, lo que has ganado o perdido y lo aportado, con su gráfica. El ojo oculta los importes.' },
            { antes: h => { h.sinVentanas(); h.seccion('inversiones'); }, el: '#inv-reparto-tarjeta',
                titulo: 'Reparto', texto: 'Cada bloque es lo que pesa un activo en tu cartera. Tócalo para ir a su fila; los de menos del 10 % van juntos en «Otros».' },
            { antes: h => { h.sinVentanas(); h.seccion('inversiones'); }, el: () => { const l = $('lista-activos'); return l && l.firstElementChild; },
                titulo: 'Cada activo', texto: 'Su cuenta, lo aportado, lo que vale y cuánto sube o baja. Toca lo que vale para ponerlo al día y el resto de la fila para abrir su ficha: nombre, ISIN, color, tipo, cuenta, cartera y sus operaciones.' },
            { antes: h => { h.sinVentanas(); h.seccion('inversiones'); }, el: '#inv-evolucion',
                titulo: 'Evolución', texto: 'Lo que vale (la línea) frente a lo aportado (la discontinua). Elige 3 meses, 6 meses, 1 año o todo.' },
            { antes: h => { h.sinVentanas(); h.seccion('inversiones'); }, el: '#inv-aportaciones-tarjeta',
                titulo: 'Aportaciones', texto: 'Un círculo por mes del último año, relleno si aportaste, y cuántos meses llevas seguidos.' },
            { antes: h => { h.sinVentanas(); h.seccion('inversiones'); }, el: '#btn-abrir-formulario',
                titulo: 'Compras e importaciones', texto: 'Con + apuntas una compra (con su cuenta) o importas las órdenes del bróker, eligiendo a qué cuenta van. Las importadas se pueden vincular al dinero pendiente.' },
            { antes: h => { h.seccion('inversiones'); h.ventana('modal-inversion', '#btn-abrir-formulario'); }, el: '.campo-activo',
                titulo: 'Tus fondos', texto: 'La flecha del nombre abre tus activos, por cartera. Elige uno y la compra se suma a él con su ISIN y su cuenta; escribe otro nombre para crear uno nuevo.' }
        ]
    },
    {
        id: 'dividir', icono: ICONOS.dividir, color: 'bg-personal',
        titulo: 'Dividir un gasto y «Te deben»', linea: 'Paga por varios y apunta quién te lo devuelve',
        necesita: d => d.teDeben,
        pasos: [
            { antes: h => { h.seccion('gastos'); h.formulario('gasto'); }, el: '.mf-pildora-dividir',
                titulo: 'Dividir', texto: 'Si has pagado tú por varios, toca «Dividir» y di entre cuántos: solo tu parte cuenta como gasto.' },
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#r-te-deben',
                titulo: 'Te deben', texto: 'Lo que te deben sale en el Resumen. Apunta cada pago cuando te lo devuelvan.' }
        ]
    },
    {
        id: 'privacidad', icono: ICONOS.privacidad, color: 'bg-activos',
        titulo: 'Modo discreto, paletas y copias', linea: 'Oculta los importes, cambia los colores y guarda tus datos',
        pasos: [
            { antes: h => { h.sinVentanas(); h.seccion('resumen'); }, el: '#seccion-resumen .btn-discreto',
                titulo: 'Modo discreto', texto: 'Toca el ojo para ocultar los importes, por ejemplo en el metro. Vuelve a tocarlo para verlos.' },
            { antes: h => { h.sinVentanas(); h.apartado('apariencia'); }, el: '#selector-paleta',
                titulo: 'Paletas y tema', texto: 'Seis paletas de color, en claro, en oscuro o como tenga el móvil.' },
            { antes: h => { h.sinVentanas(); h.apartado('apariencia'); }, el: '[data-grupo="tecladoImporte"]',
                titulo: 'Teclado para el importe', texto: 'Elige si escribes los importes con el teclado de tu móvil o con el teclado grande de la app.' },
            { antes: h => { h.sinVentanas(); h.apartado('copia'); }, el: '#btn-copia-ahora',
                titulo: 'Copias de seguridad', texto: 'Tus datos solo están en este móvil. Haz una copia de vez en cuando y guárdala donde quieras. En iPhone, añade la app a la pantalla de inicio para que Safari no borre tus datos.' }
        ]
    }
];

export const tutorialPorId = id => TUTORIALES.find(t => t.id === id) || null;

// --- DATOS DE EJEMPLO ---
// Un mes corriente con nómina, gastos en cada grupo, un gasto dividido, dinero pendiente de invertir, dos cuentas,
// un objetivo y una tarjeta combinada (todo con fechas de este periodo y del anterior).

const dosCifras = n => String(n).padStart(2, '0');
const textoFecha = f => `${f.getFullYear()}-${dosCifras(f.getMonth() + 1)}-${dosCifras(f.getDate())}`;

export function datosDeEjemplo(hoy = new Date()) {
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    // n días antes de hoy, sin salirse de este mes
    const dia = n => textoFecha(new Date(Math.max(inicioMes.getTime(), hoy.getTime() - n * 86400000)));
    const anterior = n => textoFecha(new Date(hoy.getFullYear(), hoy.getMonth() - 1, n));
    const mesAnterior = anterior(1).slice(0, 7);
    const mov = (fecha, tipo, cantidad, categoria, concepto, extra = {}) => ({ fecha, tipo, cantidad, categoria, concepto, cuentaId: 'e1', ...extra });
    const gastos = [
        mov(anterior(1), 'ingreso', 1650, 'Nómina', 'Nómina'),
        mov(anterior(1), 'gasto', 650, 'Alquiler', 'Alquiler'),
        mov(anterior(4), 'gasto', 52, 'Luz', 'Luz'),
        mov(anterior(6), 'gasto', 184, 'Supermercado', 'Compra semanal'),
        mov(anterior(9), 'gasto', 75, 'Ocio', 'Conciertos'),
        mov(anterior(12), 'gasto', 46, 'Restaurantes', 'Cena'),
        mov(dia(30), 'ingreso', 1650, 'Nómina', 'Nómina'),
        mov(dia(30), 'gasto', 650, 'Alquiler', 'Alquiler'),
        mov(dia(6), 'gasto', 48.3, 'Luz', 'Luz'),
        mov(dia(5), 'gasto', 62.4, 'Supermercado', 'Compra semanal'),
        mov(dia(3), 'gasto', 20, 'Transporte', 'Abono transporte'),
        mov(dia(2), 'gasto', 35.1, 'Supermercado', 'Frutería'),
        mov(dia(1), 'gasto', 25, 'Ocio', 'Cine', { cuentaId: 'e2' }),
        mov(dia(1), 'gasto', 40, 'Luz', 'Luz de casa', { apartado: 'hogar' }),
        { ...mov(dia(0), 'gasto', 30, 'Restaurantes', 'Cena con amigos'), id: 'eM1', divididoId: 'eD1' },
        { ...mov(dia(4), 'inversion', 200, 'Inversión', 'Aportación al fondo'), id: 'eI1' }
    ];
    const grupo = (id, nombre, color, limite, orden) => ({ id, nombre, color, limite, limiteDesde: limite ? mesAnterior : '', orden });
    const valores = {
        gastos,
        categorias: { gasto: ['Supermercado', 'Alquiler', 'Luz', 'Restaurantes', 'Ocio', 'Transporte', 'Ropa', 'Otros'], ingreso: ['Nómina', 'Bizum', 'Otros'] },
        apartados: [{ id: 'hogar', nombre: 'Hogar', acumulado: true }],
        cuentas: [
            { id: 'e1', nombre: 'Cuenta del banco', saldoInicial: 1850, fechaSaldoInicial: anterior(1), incluidoAlFijar: 0, saldo: 1850, fecha: anterior(1), paraGastos: true, paraInversiones: true },
            { id: 'e2', nombre: 'Efectivo', saldoInicial: 120, fechaSaldoInicial: anterior(1), incluidoAlFijar: 0, saldo: 120, fecha: anterior(1), paraGastos: true, paraInversiones: false }
        ],
        objetivos: [{ id: 'eO1', nombre: 'Viaje', meta: 1500, ahorrado: 300, cuentaId: 'e1' }],
        aportaciones: [{ id: 'eA1', objetivoId: 'eO1', cuentaId: 'e1', cuentaObjetivo: 'e1', importe: 300, fecha: anterior(15), tipo: 'aportacion' }],
        divididos: { lista: [{ id: 'eD1', movimientoId: 'eM1', fecha: dia(0), concepto: 'Cena con amigos', categoria: 'Restaurantes', cuentaId: 'e1', total: 90, personas: 3, nombres: ['Ana', 'Luis'], pagos: [null, null] }] },
        inversiones: [{ nombre: 'Fondo indexado', isin: 'ES0000000001', tipo: 'Fondo', cantidad: 4, precio: 30, comision: 0, fecha: dia(3), desdePendiente: [{ id: 'eI1', importe: 120 }] }],
        valoraciones: { ES0000000001: { valor: 31.5, tipo: 'precio', fecha: dia(0) } },
        grupos: {
            lista: [grupo('fijos', 'Fijos', '#1d5c3f', 800, 0), grupo('dia', 'Día a día', '#5aa784', 300, 1),
                grupo('caprichos', 'Caprichos', '#c4572f', 150, 2), grupo('inversion', 'Inversión', '#1d6a8a', null, 3)],
            categorias: { Supermercado: 'dia', Alquiler: 'fijos', Luz: 'fijos', Restaurantes: 'caprichos', Ocio: 'caprichos', Transporte: 'dia', Ropa: 'caprichos', Otros: 'dia' },
            aviso80: false, sobrante: 'pierde',
            combinadas: [{ id: 'eC1', nombre: 'Día a día y caprichos', grupos: ['dia', 'caprichos'], limite: 450, limiteDesde: mesAnterior, destacar: false, enResumen: true }],
            orden: ['fijos', 'dia', 'caprichos', 'eC1', 'inversion']
        }
    };
    const texto = {};
    Object.entries(valores).forEach(([clave, valor]) => { texto[clave] = JSON.stringify(valor); });
    return texto;
}
