# Cuentas con saldo independiente con las pistas de la primera vez ACTIVADAS: crear una (Resumen > Añadir cuenta >
# Saldo independiente), que no cuente en el patrimonio, su grupo en Gastos con su saldo, un gasto con ella (baja su
# saldo y su grupo, y no cambia el ahorro ni lo que sobra) y su Lista. Las pistas no pueden tapar botones ni mover
# el contenido. Máximo 2 minutos. Uso: MOTOR=webkit python movil_pw.py 390 844 esc_cuentas_independientes.py (y chromium; 360 640)
import json, datetime, time
INICIO = time.time()
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto') && getComputedStyle(e).visibility !== 'hidden'); }})()")
valor = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? Number(e.getAttribute('data-valor')) : null; }})()")
ls = lambda k: js(f"JSON.parse(localStorage.getItem({json.dumps(k)}) || 'null')")
cerca = lambda a, b: a is not None and b is not None and abs(a - b) < 0.01
exec(open(os.path.join(S, 'vigilar_pistas.py'), encoding='utf-8').read())

def cerrar_ventanas():
    for _ in range(4):
        if not js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): return
        tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(450)
def sin_aviso():
    for _ in range(40):
        if not js("document.getElementById('toast-notificacion').classList.contains('mostrar')"): return
        wait(200)
def a_seccion(s):
    cerrar_ventanas(); tap(f'.nav-item[data-seccion="{s}"]'); wait(700)

hoy = datetime.date.today()
dia = lambda d: hoy.replace(day=min(d, hoy.day)).isoformat()
log(f'== {MOTOR} {ANCHO}x{ALTO} (pistas activadas)')
ir(BASE + '/index.html')
gastos = [{'fecha': dia(1), 'tipo': 'ingreso', 'cantidad': 1800, 'categoria': 'Nómina', 'concepto': 'Nómina', 'cuentaId': 'c1'},
          {'fecha': dia(2), 'tipo': 'gasto', 'cantidad': 60, 'categoria': 'Supermercado', 'concepto': 'Compra', 'cuentaId': 'c1'},
          {'fecha': dia(3), 'tipo': 'gasto', 'cantidad': 45, 'categoria': 'Restaurantes', 'concepto': 'Cena', 'cuentaId': 'c1'}]
js(f"""(() => {{ localStorage.clear();
  Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', seccionActiva: 'resumen', vistaGastos: 'grupos', avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString() }}).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.setItem('cuentas', JSON.stringify([{{ id: 'c1', nombre: 'Banco', saldoInicial: 2000, fechaSaldoInicial: '{dia(1)}', saldo: 2000, fecha: '{dia(1)}' }}]));
  localStorage.setItem('gastos', JSON.stringify({json.dumps(gastos)}));
  localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Supermercado', 'Restaurantes', 'Otros'], ingreso: ['Nómina', 'Otros'] }})); }})()""")
recargar(); wait(500)
instalar_vigilante()
check('pistas activadas', js("localStorage.getItem('mostrarPistas')") is None)
PAT = 2000 + 1800 - 60 - 45
log('== 1. Resumen: la pista del patrimonio no mueve nada')
salio = esperar_pista(4500)
check('sale la pista del patrimonio, al final del Resumen', salio and js("document.getElementById('pista').parentElement.id") == 'seccion-resumen', txt('#pista-texto'))
pat0, ahorro0 = valor('#r-patrimonio .pat-total'), valor('#r-ahorro-cifra')
check('patrimonio de partida', cerca(pat0, PAT), f'{pat0}')

log('== 2. Añadir una cuenta con saldo independiente')
tap('#btn-nueva-cuenta'); wait(700)
check('se abre Añadir cuenta', visible('#modal-cuenta'))
tap('#cuenta-nombre'); wait(150); teclear('Tarjeta restaurante')
tap('#cuenta-saldo'); wait(150); teclear('150')
tap('#cuenta-uso [data-valor="independiente"]'); wait(300)
check('Saldo independiente elegido', js("document.querySelector('#cuenta-uso [data-valor=\"independiente\"]').classList.contains('activo')"))
check('apagada en el patrimonio', not js("document.getElementById('cuenta-en-patrimonio').checked"))
tap('#formulario-cuenta .btn-guardar'); wait(900)
cuenta = next((c for c in ls('cuentas') if c['nombre'] == 'Tarjeta restaurante'), None)
check('guardada como independiente', cuenta and cuenta.get('uso') == 'independiente', cuenta)
cid = cuenta['id'] if cuenta else ''
check('no suma en el patrimonio', cerca(valor('#r-patrimonio .pat-total'), pat0), f"{valor('#r-patrimonio .pat-total')}")
check('su tarjeta dice que no cuenta en el patrimonio', 'No cuenta en el patrimonio' in (txt(f'#lista-cuentas [data-cuenta="{cid}"]') or ''), txt(f'#lista-cuentas [data-cuenta="{cid}"]'))

log('== 3. Gastos: su grupo con el saldo (y la pista de las tarjetas no estorba)')
sin_aviso()
a_seccion('gastos')
if not visible('#g-vista-grupos'): tap('#selector-vista-gastos [data-vista="grupos"]'); wait(500)
tarjeta = f'[data-tarjeta="cuenta-{cid}"]'
check('su grupo en Gastos con Saldo 150 €', visible(tarjeta) and '150' in (txt(f'{tarjeta} .g-grupo-saldo') or ''), txt(tarjeta))
sobra0 = valor('#g-vista-grupos [data-cifra="g:sobra"]')
esperar_pista(4500)

log('== 4. Un gasto con la cuenta independiente')
tap('#btn-abrir-formulario'); wait(700)
teclear('12'); wait(200)
tap('#mf-categorias .mf-cat:not(.mf-cat-todas)'); wait(300)
tap('#mf-op-cuenta'); wait(600)
tap(f'.mf-panel-fila[data-cuenta="{cid}"]'); wait(500)
check('la cuenta elegida es la tarjeta', 'Tarjeta restaurante' in (txt('#mf-op-cuenta') or ''), txt('#mf-op-cuenta'))
tap('#btn-guardar-gasto'); wait(1200)
m = ls('gastos')[-1]
check('el gasto va a la tarjeta', m.get('cuentaId') == cid and float(m.get('cantidad')) == 12, m)
sin_aviso()
if not visible('#g-vista-grupos'): tap('#selector-vista-gastos [data-vista="grupos"]'); wait(500)
check('su grupo: 12 € gastados y saldo 138 €', '12' in (txt(f'{tarjeta} .g-grupo-importe') or '') and '138' in (txt(f'{tarjeta} .g-grupo-saldo') or ''), txt(tarjeta))
check('lo que sobra no cambia', cerca(valor('#g-vista-grupos [data-cifra="g:sobra"]'), sobra0), str(valor('#g-vista-grupos [data-cifra="g:sobra"]')) + f' vs {sobra0}')
tap(f'{tarjeta} .g-tarjeta-tocar'); wait(700)
check('tocar su grupo abre su Lista con su gasto', visible('#g-vista-lista') and js("document.querySelectorAll('#lista-gastos .mov').length") == 1)

log('== 5. Resumen: ahorro y patrimonio sin cambios')
a_seccion('resumen')
check('el ahorro no cambia', cerca(valor('#r-ahorro-cifra'), ahorro0), f"{valor('#r-ahorro-cifra')} vs {ahorro0}")
check('el patrimonio no cambia', cerca(valor('#r-patrimonio .pat-total'), pat0))
check('saldo de la tarjeta 138 €', cerca(valor(f'#lista-cuentas [data-cuenta="{cid}"] .cta-saldo'), 138), str(valor('#lista-cuentas [data-cuenta="' + cid + '"] .cta-saldo')))
check('aparte, en "En qué se ha ido"', 'Tarjeta restaurante' in (txt('#r-donde .r-ido-cuentas') or ''), txt('#r-donde .r-ido-cuentas'))

log('== 6. Excel: la cuenta independiente en su propia hoja')
hojas = js("(async () => { const v = [...document.scripts].map(s => s.src).find(s => s.includes('main.js')).split('?')[1]; const g = await import(`./js/gastos.js?${v}`); return g.hojasExcelGastos().map(h => [h.nombre, JSON.stringify(h.filas)]); })()")
nombres = [h[0] for h in hojas] if isinstance(hojas, list) else []
check('Excel: hoja propia de la cuenta independiente', 'Tarjeta restaurante' in nombres, str(nombres))
total_hoja = next((h[1] for h in hojas if h[0] == 'Total'), '') if isinstance(hojas, list) else ''
check('Excel: no suma en los totales generales (gastado 105, no 117)', '105' in total_hoja and '117' not in total_hoja, '')

comprobar_vigilante(check, 'cuentas independientes')
v = vigilante()
check('salieron pistas durante la prueba', len(v['apariciones']) >= 2, str(v['apariciones']))
check('sin errores de JavaScript', not errores, str(errores[-3:]))
dura = time.time() - INICIO
check('menos de 2 minutos', dura < 120, f'{dura:.0f} s')
log(f"RESULTADO cuentas independientes {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
