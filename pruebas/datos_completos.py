# Datos en TODAS las secciones y ajustes distintos de los de por defecto (para la prueba de ida y vuelta)
import json
exec(open(os.path.join(S2, 'datos_ricos.py'), encoding='utf-8').read())  # movimientos, inversiones, apartados, cuenta, objetivo, aportaciones, divididos
# Lo que la app crea al abrir (grupos) se completa después de una primera carga
js("""(() => {
  const g = JSON.parse(localStorage.getItem('grupos'));
  g.aviso80 = false; g.sobrante = 'acumula';
  g.combinadas = [{ id: 'cb1', nombre: 'Gastos personales', grupos: g.lista.slice(1, 3).map(x => x.id), limite: 650, limiteDesde: '2026-07-01', destacar: true, enResumen: true }];
  g.orden = ['cb1', ...g.lista.map(x => x.id).reverse()];
  g.anchas = [g.lista[0].id]; // tamaño Ancho (la combinada cb1, destacada como antes, pasa a ancha al abrir)
  g.lista[0].limite = 900; g.lista[0].limiteDesde = '2026-08-01';
  g.lista[0].icono = 'avion'; g.lista[1].icono = 'mascota'; // icono elegido (iconos-grupo.js)
  // Hogar en la cuadrícula: ancho, segunda posición, con icono y límite propios (en 'apartados')
  g.orden.splice(1, 0, 'apartado-hogar'); g.anchas.push('apartado-hogar');
  const ap = JSON.parse(localStorage.getItem('apartados'));
  Object.assign(ap[0], { icono: 'regalo', limite: 300, limiteDesde: '2026-11' });
  localStorage.setItem('apartados', JSON.stringify(ap));
  localStorage.setItem('grupos', JSON.stringify(g));
  const c = JSON.parse(localStorage.getItem('cuentas'));
  c.push({ id: 'c2', nombre: 'MyInvestor', saldoInicial: 500, fechaSaldoInicial: '2026-07-01', incluidoAlFijar: 0, saldo: 500, fecha: '2026-07-01', paraGastos: false, paraInversiones: true });
  c[0].paraInversiones = false;
  // Aspecto de las cuentas y patrimonio (patrimonio.js): color, tipo y "Incluir en patrimonio"
  c[0].color = '#b6522d'; c[0].tipo = 'ahorro'; c[0].enPatrimonio = true;
  c[1].color = '#5b3fa3'; c[1].tipo = 'inversion'; c[1].enPatrimonio = false;
  // Cuenta con saldo independiente (tarjeta restaurante) con su grupo, límite, una recarga y un gasto
  c.push({ id: 'c3', nombre: 'Tarjeta restaurante', saldoInicial: 0, fechaSaldoInicial: '2026-07-01', incluidoAlFijar: 0, saldo: 0, fecha: '2026-07-01', paraGastos: true, paraInversiones: false, uso: 'independiente' });
  // Otra independiente con su tarjeta de Gastos quitada (tarjetaGastos: false: no se vuelve a crear sola)
  c.push({ id: 'c4', nombre: 'Tarjeta transporte', saldoInicial: 40, fechaSaldoInicial: '2026-07-01', incluidoAlFijar: 0, saldo: 40, fecha: '2026-07-01', paraGastos: true, paraInversiones: false, uso: 'independiente', tarjetaGastos: false });
  // Cuenta de las inversiones (cuentas-inversion.js): las del segundo activo, en Banco; el resto, por su cartera
  const inv = JSON.parse(localStorage.getItem('inversiones'));
  inv.forEach(op => { if (op.isin === 'ES0000000002') { op.cuentaId = 'c1'; op.color = '#6a47b8'; } }); // y su color elegido en la ficha
  localStorage.setItem('inversiones', JSON.stringify(inv));
  localStorage.setItem('cuentas', JSON.stringify(c));
  g.lista.push({ id: 'cuenta-c3', nombre: 'Tarjeta restaurante', color: '#b88a1e', icono: 'regalo', limite: 150, limiteDesde: '2026-10', orden: g.lista.length, cuenta: 'c3' });
  g.orden.splice(1, 0, 'cuenta-c3');
  localStorage.setItem('grupos', JSON.stringify(g));
  const m = JSON.parse(localStorage.getItem('gastos'));
  // Un gasto pagado con el objetivo o1 (sale de su cuenta y de lo que hay en él; el objetivo pasa a Banco al abrir)
  m.push({ fecha: '2026-12-02', tipo: 'gasto', cantidad: 35, categoria: 'Ocio', concepto: 'Guía de Japón', cuentaId: 'c1', objetivoId: 'o1' });
  m.push({ fecha: '2026-12-01', tipo: 'ingreso', cantidad: 220, categoria: 'Otros', concepto: 'Recarga empresa', cuentaId: 'c3' },
         { fecha: '2026-12-03', tipo: 'gasto', cantidad: 45, categoria: 'Comida', concepto: 'Menú', cuentaId: 'c3' });
  localStorage.setItem('gastos', JSON.stringify(m));
  localStorage.setItem('traspasos', JSON.stringify([{ id: 't1', desde: 'c1', a: 'c2', importe: 200, fecha: '2026-11-15', nota: 'Al bróker' }]));
  const cat = JSON.parse(localStorage.getItem('categorias')); cat.subcategorias = { Comida: ['Súper', 'Restaurante'] }; localStorage.setItem('categorias', JSON.stringify(cat));
  localStorage.setItem('recurrentes', JSON.stringify([{ id: 'r1', ambito: 'gasto', datos: { tipo: 'gasto', concepto: 'Netflix', cantidad: 12, categoria: 'Ocio' }, dia: 15, ultimoMes: '2026-11', activo: true },
     { id: 'r2', ambito: 'objetivo', datos: { objetivoId: 'o1', cuentaId: 'c1', importe: 100, tipo: 'aportacion', nombre: 'Viaje Japón' }, dia: 1, ultimoMes: '2026-11', activo: false }]));
  localStorage.setItem('reglasCategorias', JSON.stringify([{ patron: 'mercadona', tipo: 'gasto', categoria: 'Comida', apartado: '' }]));
  localStorage.setItem('presupuestos', JSON.stringify({ '2026-10': { Comida: 300 } }));
  localStorage.setItem('carteras', JSON.stringify([{ id: 'k1', nombre: 'Indexados', activos: ['ES0000000001'], cuentaId: 'c2' }]));
  localStorage.setItem('patrimonioMensual', JSON.stringify({ '2026-10': 4120.5, '2026-11': 4380 }));
  localStorage.setItem('valoraciones', JSON.stringify({ ES0000000001: { valor: 61.5, tipo: 'precio', fecha: '2026-12-01' }, ES0000000002: { valor: 4, tipo: 'rentabilidad', fecha: '2026-12-02' } }));
  localStorage.setItem('historicoValor', JSON.stringify([{ fecha: '2026-11-30', invertido: 180, valor: 190 }, { fecha: '2026-12-01', invertido: 180, valor: 203 }]));
  const d = JSON.parse(localStorage.getItem('divididos')); d.opcion = 'Pagar a medias'; d.cuentaCobro = 'c2'; localStorage.setItem('divididos', JSON.stringify(d));
  // Ajustes y preferencias
  Object.entries({ paleta: 'oceano', tema: 'oscuro', cicloCuentas: 'nomina', diaCobro: '25', categoriaNomina: 'Nómina', cicloDesde: '2026-07-01',
    modoDiscreto: '1', discretoAlAbrir: '1', importarInversiones: 'siempre', vistaGastos: 'calendario', seccionInicio: 'gastos', seccionActiva: 'inversiones', tecladoImporte: 'app', avisoInstalarVisto: '1',
    modoDistribucion: 'tarta', diasRecordatorio: '14', recordatorioPospuesto: '2026-12-05T10:00:00.000Z', ultimaCopia: '2026-12-01T09:00:00.000Z',
    avisosGrupos: JSON.stringify({ mes: '2026-12', avisados: { fijos: true } }), ultimaCuentaPorTipo: JSON.stringify({ gasto: 'c1', inversion: 'c2' }),
    totalesPorDia: '1', modoAnalisisGastos: 'categorias', ambitoAnalisisGastos: 'personal',
    // Lo ya visto: tutoriales, pistas (apagadas) y configuración inicial
    tutorialesVistos: JSON.stringify(['anadir', 'resumen']), pistasVistas: JSON.stringify(['deslizar']), mostrarPistas: '0', configInicialVista: '1' }).forEach(([k, v]) => localStorage.setItem(k, v));
  // Propios de este dispositivo (no deben viajar): PIN y contraseña recordada de la copia
  localStorage.setItem('contrasenaCopia', 'secreta123');
})()""")
recargar(); wait(800)
