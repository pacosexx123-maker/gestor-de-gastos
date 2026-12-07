import json
ir(BASE + '/index.html')
mov = lambda f, t, c, cat, **e: {'fecha': f, 'tipo': t, 'cantidad': c, 'categoria': cat, 'concepto': cat, **e}
gastos = [mov('2026-07-27', 'ingreso', 2000, 'Nómina', cuentaId='c1'), mov('2026-08-27', 'ingreso', 2000, 'Nómina', cuentaId='c1'),
          mov('2026-09-27', 'ingreso', 2000, 'Nómina', cuentaId='c1'), mov('2026-10-27', 'ingreso', 2100, 'Nómina', cuentaId='c1'),
          mov('2026-11-27', 'ingreso', 2000, 'Nómina', cuentaId='c1'),
          mov('2026-08-05', 'gasto', 400, 'Comida', cuentaId='c1'), mov('2026-09-12', 'gasto', 650, 'Comida', cuentaId='c1'),
          mov('2026-10-20', 'gasto', 300, 'Ocio', cuentaId='c1'), mov('2026-11-03', 'gasto', 520, 'Comida', cuentaId='c1'),
          mov('2026-11-29', 'gasto', 80, 'Ocio', cuentaId='c1'), mov('2026-12-04', 'gasto', 60, 'Comida', cuentaId='c1'),
          mov('2026-08-10', 'gasto', 300, 'Alquiler', apartado='hogar', cuentaId='c1'), mov('2026-09-15', 'gasto', 300, 'Alquiler', apartado='hogar', cuentaId='c1'),
          mov('2026-10-03', 'ingreso', 150, 'Bizum', apartado='hogar', cuentaId='c1'), mov('2026-11-28', 'gasto', 200, 'Luz', apartado='hogar', cuentaId='c1'),
          mov('2026-12-02', 'gasto', 100, 'Agua', apartado='hogar', cuentaId='c1'), mov('2026-12-20', 'gasto', 50, 'Luz', apartado='hogar'),
          mov('2026-10-12', 'gasto', 90, 'Hotel', apartado='viaje'), mov('2026-12-05', 'gasto', 40, 'Tren', apartado='viaje'),
          {'id': 'mvD', 'divididoId': 'dvD', 'fecha': '2026-11-26', 'tipo': 'gasto', 'cantidad': 25, 'categoria': 'Comida', 'concepto': 'Cena', 'cuentaId': 'c1'},
          {'id': 'mvP', 'fecha': '2026-09-28', 'tipo': 'inversion', 'cantidad': 300, 'categoria': 'Inversión', 'concepto': 'Bróker', 'cuentaId': 'c1'}]
inv = [{'nombre': 'Fondo A', 'isin': 'ES0000000001', 'tipo': 'Fondo', 'cantidad': 2, 'precio': 50, 'comision': 0, 'fecha': '2026-09-29', 'desdePendiente': [{'id': 'mvP', 'importe': 100}]},
       {'nombre': 'Fondo B', 'isin': 'ES0000000002', 'tipo': 'Fondo', 'cantidad': 1, 'precio': 80, 'comision': 0, 'fecha': '2026-11-10'}]
js(f"""localStorage.clear();
localStorage.setItem('gastos', {json.dumps(json.dumps(gastos))});
localStorage.setItem('inversiones', {json.dumps(json.dumps(inv))});
localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Comida', 'Ocio', 'Alquiler', 'Luz', 'Agua', 'Hotel', 'Tren', 'Otros'], ingreso: ['Nómina', 'Bizum', 'Otros'] }}));
localStorage.setItem('apartados', JSON.stringify([{{ id: 'hogar', nombre: 'Hogar', acumulado: true }}, {{ id: 'viaje', nombre: 'Viaje', acumulado: false }}]));
localStorage.setItem('cuentas', JSON.stringify([{{ id: 'c1', nombre: 'Principal', saldoInicial: 1000, fechaSaldoInicial: '2026-07-01', incluidoAlFijar: 0, saldo: 1000, fecha: '2026-07-01' }}]));
localStorage.setItem('objetivos', JSON.stringify([{{ id: 'o1', nombre: 'Viaje Japón', meta: 3000, ahorrado: 450 }}]));
localStorage.setItem('aportaciones', JSON.stringify([{{ id: 'a1', objetivoId: 'o1', cuentaId: 'c1', importe: 200, fecha: '2026-08-30', tipo: 'aportacion' }}, {{ id: 'a2', objetivoId: 'o1', cuentaId: 'c1', importe: 250, fecha: '2026-11-28', tipo: 'aportacion' }}]));
localStorage.setItem('divididos', JSON.stringify({{ lista: [{{ id: 'dvD', movimientoId: 'mvD', fecha: '2026-11-26', concepto: 'Cena', categoria: 'Comida', cuentaId: 'c1', total: 100, personas: 4, nombres: ['Ana', '', ''], pagos: [{{ fecha: '2026-11-30', importe: 25, cuentaId: 'c1' }}, null, null] }}] }}));
localStorage.setItem('bienvenidaVista','1'); localStorage.setItem('ultimaCopia', new Date().toISOString()); localStorage.setItem('seccionActiva','resumen');""")
recargar()
