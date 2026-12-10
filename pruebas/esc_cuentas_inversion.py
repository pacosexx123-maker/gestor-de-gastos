# Cuenta de las inversiones y tarjeta de Gastos de las cuentas independientes:
#  1. Inversiones sin cuenta: aviso «X inversiones sin cuenta · Asignar» y en el patrimonio salen aparte.
#  2. Asignar a mano desde Editar operación (campo Cuenta).
#  3. Ventana Asignar: una a una y todas a la vez. El patrimonio las cuenta dentro de su cuenta y una sola vez.
#  4. Importar órdenes eligiendo cuenta (una para todas y cambiar una) y sin elegirla (quedan sin cuenta, sale el aviso).
#  5. Crear una cuenta independiente (sale su tarjeta en Gastos), quitar la tarjeta con ⋯ > Eliminar (la cuenta y sus
#     movimientos siguen, y no vuelve sola al recargar) y recuperarla con «Mostrar tarjeta en Gastos».
# Los <select> se tocan de verdad (se comprueba que el toque cae en ellos) y luego se elige la opción, como en el
# selector del sistema. Uso: MOTOR=webkit python movil_pw.py 390 844 esc_cuentas_inversion.py (y chromium; 360 640)
import json, datetime, tempfile
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto')); }})()")
valor = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? Number(e.getAttribute('data-valor')) : null; }})()")
ls = lambda k: js(f"JSON.parse(localStorage.getItem({json.dumps(k)}) || 'null')")
cerca = lambda a, b: a is not None and b is not None and abs(a - b) < 0.01

def cerrar_ventanas():
    for _ in range(4):
        if not js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): return
        tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(450)
def a_seccion(s):
    cerrar_ventanas(); tap(f'.nav-item[data-seccion="{s}"]'); wait(700)
def elegir(sel, v):
    llega = tap(sel)
    js(f"(() => {{ const s = document.querySelector({json.dumps(sel)}); s.value = {json.dumps(v)}; s.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()")
    wait(400)
    return llega
def cuentas_de(isin):
    return [op.get('cuentaId', '') for op in ls('inversiones') if op.get('isin') == isin]
def importar(nombre, filas):
    ruta = os.path.join(tempfile.gettempdir(), nombre)
    with open(ruta, 'w', encoding='utf-8') as f:
        f.write('Fecha de la orden;ISIN;Nombre;Importe;Nº de participaciones;Estado\n' + '\n'.join(';'.join(map(str, x)) for x in filas) + '\n')
    a_seccion('ajustes')
    c = js("(() => { const r = document.getElementById('btn-importar-json'); r.scrollIntoView({block: 'center'}); const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()")
    wait(200)
    check('el toque cae en el input de archivo', 'input#input-archivo-json' in que_hay(c[0], c[1]), que_hay(c[0], c[1]))
    with page.expect_file_chooser(timeout=4000) as fc:
        tap_xy(c[0], c[1])
    fc.value.set_files(ruta); wait(1500)

hoy = datetime.date.today()
dia = lambda d: hoy.replace(day=min(d, hoy.day)).isoformat()
log(f'== {MOTOR} {ANCHO}x{ALTO}')
ir(BASE + '/index.html')
inv = [{'nombre': 'Fondo A', 'isin': 'IE0000000011', 'tipo': 'Fondo', 'cantidad': 10, 'precio': 100, 'comision': 0, 'fecha': dia(1)},
       {'nombre': 'Fondo B', 'isin': 'IE0000000022', 'tipo': 'Fondo', 'cantidad': 5, 'precio': 100, 'comision': 0, 'fecha': dia(1)},
       {'nombre': 'Acción C', 'isin': 'US0000000033', 'tipo': 'Acción', 'cantidad': 2, 'precio': 150, 'comision': 0, 'fecha': dia(1)}]
js(f"""(() => {{ localStorage.clear();
  Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', seccionActiva: 'inversiones', mostrarPistas: '0', importarInversiones: 'nunca', avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString() }}).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.setItem('cuentas', JSON.stringify([
    {{ id: 'c1', nombre: 'Banco', saldoInicial: 2000, fechaSaldoInicial: '{dia(1)}', saldo: 2000, fecha: '{dia(1)}', paraGastos: true, paraInversiones: false }},
    {{ id: 'c2', nombre: 'MyInvestor', saldoInicial: 500, fechaSaldoInicial: '{dia(1)}', saldo: 500, fecha: '{dia(1)}', paraGastos: false, paraInversiones: true }}]));
  localStorage.setItem('inversiones', JSON.stringify({json.dumps(inv)}));
  localStorage.setItem('valoraciones', JSON.stringify({{ IE0000000011: {{ tipo: 'precio', valor: 110, fecha: '{dia(1)}' }}, US0000000033: {{ tipo: 'precio', valor: 180, fecha: '{dia(1)}' }} }}));
  localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Comida', 'Otros'], ingreso: ['Nómina', 'Otros'] }})); }})()""")
recargar(); wait(1000)
cerrar_ventanas()
# A: 1100 (precio 110) · B: 500 (sin valorar) · C: 360 (precio 180) · Banco 2000 · MyInvestor 500
PAT = 2000 + 500 + 1100 + 500 + 360

log('== 1. Inversiones sin cuenta')
a_seccion('inversiones')
check('aviso visible: 3 inversiones sin cuenta', visible('#inv-sin-cuenta') and '3 inversiones sin cuenta' in (txt('#inv-sin-cuenta') or ''), txt('#inv-sin-cuenta'))
a_seccion('resumen')
check('patrimonio total', cerca(valor('#r-patrimonio .pat-total'), PAT), valor('#r-patrimonio .pat-total'))
check('en el patrimonio salen aparte como "Inversiones"', 'Inversiones' in (txt('#r-patrimonio .pat-filas') or ''), txt('#r-patrimonio .pat-filas'))
check('MyInvestor solo su saldo', cerca(valor('#lista-cuentas [data-cuenta="c2"] .cta-saldo'), 500), valor('#lista-cuentas [data-cuenta="c2"] .cta-saldo'))

log('== 2. Asignar a mano: Editar operación > Cuenta')
a_seccion('inversiones')
fila = js("(() => { const f = [...document.querySelectorAll('#lista-inversiones .mov')].find(m => m.textContent.includes('Fondo A')); return f ? f.getAttribute('data-indice') : null; })()")
tap(f'#lista-inversiones .mov[data-indice="{fila}"] .mov-fila'); wait(700)
check('se abre Editar operación', visible('#modal-inversion') and txt('#titulo-form-inversion') == 'Editar operación')
check('campo Cuenta visible, "Sin cuenta"', visible('#inv-cuenta') and js("document.getElementById('inv-cuenta').value") == '', js("document.getElementById('inv-cuenta').value"))
check('opciones: las de Inversiones primero', js("[...document.getElementById('inv-cuenta').options].map(o => o.textContent)") == ['MyInvestor', 'Banco', 'Sin cuenta'], js("[...document.getElementById('inv-cuenta').options].map(o => o.textContent)"))
check('el toque cae en el selector Cuenta', elegir('#inv-cuenta', 'c2'))
tap('#btn-guardar-inversion'); wait(900)
check('Fondo A guardado en MyInvestor', cuentas_de('IE0000000011') == ['c2'], cuentas_de('IE0000000011'))
check('aviso: 2 inversiones sin cuenta', '2 inversiones sin cuenta' in (txt('#inv-sin-cuenta') or ''), txt('#inv-sin-cuenta'))
tap(f'#lista-inversiones .mov[data-indice="{fila}"] .mov-fila'); wait(700)
check('al volver a abrirla, sale su cuenta', js("document.getElementById('inv-cuenta').value") == 'c2')
cerrar_ventanas()
tap('#btn-abrir-formulario'); wait(700)
check('nueva operación: cuenta de la última con cuenta', js("document.getElementById('inv-cuenta').value") == 'c2', js("document.getElementById('inv-cuenta').value"))
cerrar_ventanas()

log('== 3. Ventana Asignar: una a una y todas a la vez')
tap('#btn-asignar-cuentas'); wait(700)
check('se abre la ventana', visible('#modal-sin-cuenta'), txt('#sin-cuenta-resumen'))
check('lista con las 2 sin cuenta', js("document.querySelectorAll('#sin-cuenta-lista .sin-cuenta-fila').length") == 2)
check('el toque cae en el selector de Fondo B', elegir('#sin-cuenta-lista [data-clave="IE0000000022"]', 'c1'))
check('Fondo B en Banco', cuentas_de('IE0000000022') == ['c1'], cuentas_de('IE0000000022'))
check('queda 1 en la lista', js("document.querySelectorAll('#sin-cuenta-lista .sin-cuenta-fila').length") == 1)
check('el toque cae en "Todas a la misma cuenta"', elegir('#sin-cuenta-todas', 'c2'))
tap('#btn-sin-cuenta-todas'); wait(900)
check('Acción C en MyInvestor', cuentas_de('US0000000033') == ['c2'], cuentas_de('US0000000033'))
check('la ventana se cierra', not visible('#modal-sin-cuenta'))
check('sin aviso', not visible('#inv-sin-cuenta'))
a_seccion('resumen')
check('patrimonio igual (una sola vez)', cerca(valor('#r-patrimonio .pat-total'), PAT), valor('#r-patrimonio .pat-total'))
check('MyInvestor = 500 + 1100 + 360', cerca(valor('#lista-cuentas [data-cuenta="c2"] .cta-saldo'), 1960), valor('#lista-cuentas [data-cuenta="c2"] .cta-saldo'))
check('Banco = 2000 + 500', cerca(valor('#lista-cuentas [data-cuenta="c1"] .cta-saldo'), 2500), valor('#lista-cuentas [data-cuenta="c1"] .cta-saldo'))
check('ya no sale "Inversiones" aparte', 'Inversiones' not in (txt('#r-patrimonio .pat-filas') or ''), txt('#r-patrimonio .pat-filas'))

log('== 4. Importar órdenes eligiendo cuenta')
importar('ordenes-cuenta.csv', [(dia(1), 'LU0000000044', 'Fondo D', '200', '2', 'Finalizada'), (dia(1), 'LU0000000055', 'Fondo E', '300', '3', 'Finalizada')])
check('se abre Importar órdenes', visible('#modal-importar-ordenes'))
check('selector de cuenta para todas, sin elegir', visible('#importar-cuenta') and js("document.getElementById('importar-cuenta').value") == '')
check('el toque cae en la cuenta de las órdenes', elegir('#importar-cuenta', 'c2'))
check('todas las órdenes pasan a MyInvestor', js("[...document.querySelectorAll('.orden-cuenta')].map(s => s.value)") == ['c2', 'c2'])
check('el toque cae en la cuenta de la segunda orden', elegir('.orden-fila:nth-child(2) .orden-cuenta', 'c1'))
tap('#btn-confirmar-importacion'); wait(1200)
check('Fondo D en MyInvestor y Fondo E en Banco', cuentas_de('LU0000000044') == ['c2'] and cuentas_de('LU0000000055') == ['c1'], [cuentas_de('LU0000000044'), cuentas_de('LU0000000055')])
check('sin aviso', not visible('#inv-sin-cuenta'))

log('== 5. Importar órdenes sin elegir cuenta')
importar('ordenes-sin-cuenta.csv', [(dia(1), 'LU0000000066', 'Fondo F', '150', '1', 'Finalizada')])
check('se abre Importar órdenes', visible('#modal-importar-ordenes'))
tap('#btn-confirmar-importacion'); wait(1200)
check('Fondo F sin cuenta', cuentas_de('LU0000000066') == [''], cuentas_de('LU0000000066'))
check('aviso: 1 inversión sin cuenta', visible('#inv-sin-cuenta') and '1 inversión sin cuenta' in (txt('#inv-sin-cuenta') or ''), txt('#inv-sin-cuenta'))
a_seccion('resumen')
check('patrimonio = antes + 200 + 300 + 150 (sin duplicar)', cerca(valor('#r-patrimonio .pat-total'), PAT + 650), valor('#r-patrimonio .pat-total'))

log('== 6. Cuenta independiente: su tarjeta en Gastos')
tap('#btn-nueva-cuenta'); wait(700)
tap('#cuenta-nombre'); wait(150); teclear('Tarjeta comida')
tap('#cuenta-saldo'); wait(150); teclear('100')
tap('#cuenta-uso [data-valor="independiente"]'); wait(300)
check('"Mostrar tarjeta en Gastos" encendido', visible('#cuenta-tarjeta-gastos') and js("document.getElementById('cuenta-tarjeta-gastos').checked"))
tap('#formulario-cuenta .btn-guardar'); wait(900)
cuenta = next((c for c in ls('cuentas') if c['nombre'] == 'Tarjeta comida'), None)
cid = cuenta['id'] if cuenta else ''
js(f"""(() => {{ const m = JSON.parse(localStorage.getItem('gastos') || '[]'); m.push({{ fecha: '{dia(1)}', tipo: 'gasto', cantidad: 12, categoria: 'Comida', concepto: 'Menú', cuentaId: '{cid}' }}); localStorage.setItem('gastos', JSON.stringify(m)); }})()""")
recargar(); wait(1000); cerrar_ventanas()
a_seccion('gastos')
if not visible('#g-vista-grupos'): tap('#selector-vista-gastos [data-vista="grupos"]'); wait(500)
tarjeta = f'[data-tarjeta="cuenta-{cid}"]'
check('sale su tarjeta en Gastos', visible(tarjeta), txt(tarjeta))

log('== 7. Quitar la tarjeta con ⋯ > Eliminar')
tap(f'{tarjeta} .g-tarjeta-mas'); wait(500)
check('menú con Eliminar', visible('#modal-acciones-tarjeta') and visible('#btn-accion-eliminar'))
tap('#btn-accion-eliminar'); wait(900)
check('la tarjeta ya no está', not js(f"!!document.querySelector('{tarjeta}')"))
cuenta = next((c for c in ls('cuentas') if c['id'] == cid), None)
check('la cuenta sigue (tarjetaGastos: false)', cuenta and cuenta.get('tarjetaGastos') is False and cuenta.get('uso') == 'independiente', cuenta)
check('su movimiento sigue', any(m.get('cuentaId') == cid for m in ls('gastos')))
recargar(); wait(1000); cerrar_ventanas()
if not visible('#g-vista-grupos'): tap('#selector-vista-gastos [data-vista="grupos"]'); wait(500)
check('al recargar no vuelve sola', visible('#seccion-gastos') and not js(f"!!document.querySelector('{tarjeta}')"))

log('== 8. Recuperarla desde Editar cuenta')
a_seccion('resumen')
tap(f'#lista-cuentas [data-cuenta="{cid}"]'); wait(700)
check('Editar cuenta: "Mostrar tarjeta en Gastos" apagado', visible('#cuenta-tarjeta-gastos') and not js("document.getElementById('cuenta-tarjeta-gastos').checked"))
tap('#cuenta-tarjeta-bloque .interruptor'); wait(300)
check('encendido', js("document.getElementById('cuenta-tarjeta-gastos').checked"))
tap('#formulario-cuenta .btn-guardar'); wait(900)
check('la cuenta ya no lleva tarjetaGastos', 'tarjetaGastos' not in next((c for c in ls('cuentas') if c['id'] == cid), {}))
a_seccion('gastos')
check('su tarjeta vuelve a Gastos', visible(tarjeta), txt(tarjeta))
check('con lo gastado (12 €)', '12' in (txt(f'{tarjeta} .g-grupo-importe') or ''), txt(f'{tarjeta} .g-grupo-importe'))

log(f"RESULTADO: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
