# Periodos futuros (previsiones.js): avanzar hasta 12 periodos en Resumen y Gastos, en "Mes natural" y en
# "De nómina a nómina"; los recurrentes y la nómina prevista, la previsión, lo apuntado con fecha futura (que no
# cuenta en el periodo actual ni en los saldos), saldos y patrimonio sin cambios, y varios periodos mezclando
# pasados y futuros. Uso: MOTOR=webkit python movil_pw.py 390 844 esc_previstos.py (y MOTOR=chromium; también 360 640)
import json, datetime
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto')); }})()")
valor = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? Number(e.getAttribute('data-valor')) : null; }})()")
patrimonio = lambda: valor('#r-patrimonio .pat-total')
saldo = lambda id_: valor(f'#lista-cuentas [data-cuenta="{id_}"] .cta-saldo')
cerca = lambda a, b: a is not None and b is not None and abs(a - b) < 0.01
# Las funciones de periodos de la propia app (el mismo módulo que usa la página)
def app(expr):
    return js(f"(async () => {{ const v = [...document.scripts].map(s => s.src).find(s => s.includes('main.js')).split('?')[1]; const p = await import(`./js/periodos.js?${{v}}`); return {expr}; }})()")

hoy = datetime.date.today()
def mes_mas(n, d=None):
    y, m = hoy.year, hoy.month + n
    while m <= 0: m += 12; y -= 1
    while m > 12: m -= 12; y += 1
    return f'{y}-{m:02d}' if d is None else f'{y}-{m:02d}-{d:02d}'
manana = hoy + datetime.timedelta(days=1)
fecha_futura_actual = manana.isoformat() if manana.month == hoy.month and hoy.day < 26 else None  # en el periodo actual, aún no llegado

def sin_aviso():
    for _ in range(40):
        if not js("document.getElementById('toast-notificacion').classList.contains('mostrar')"): return
        wait(200)
def a_seccion(s):
    tap(f'.nav-item[data-seccion="{s}"]'); wait(600)
def vista_gastos(v):
    tap(f'#selector-vista-gastos [data-vista="{v}"]'); wait(450)
def elegir_en_panel(prefijo, meses):
    """Varios periodos desde el panel (r = Resumen, g = Gastos), con toques en la rejilla y las flechas del año."""
    tap(f'#{prefijo}-periodo-boton'); wait(400)
    tap(f'[data-{"g-" if prefijo == "g" else ""}modo-meses="varios"]'); wait(300)
    tap(f'#{prefijo}-meses-borrar'); wait(250)
    for mes in meses:
        for _ in range(4):
            anio = int(txt(f'#{prefijo}-anio-texto'))
            if anio == int(mes[:4]): break
            tap(f'#{prefijo}-anio-{"siguiente" if anio < int(mes[:4]) else "anterior"}'); wait(250)
        tap(f'#{prefijo}-rejilla-meses [data-mes="{mes}"]'); wait(250)
    tap(f'#{prefijo}-meses-aceptar'); wait(600)

log(f'== {MOTOR} {ANCHO}x{ALTO}')
ir(BASE + '/index.html')
gastos = [
    {'fecha': mes_mas(-1, 27), 'tipo': 'ingreso', 'cantidad': 1500, 'categoria': 'Nómina', 'concepto': 'Nómina', 'cuentaId': 'c1'},
    {'fecha': mes_mas(-2, 27), 'tipo': 'ingreso', 'cantidad': 1500, 'categoria': 'Nómina', 'concepto': 'Nómina', 'cuentaId': 'c1'},
    {'fecha': mes_mas(-1, 3), 'tipo': 'gasto', 'cantidad': 120, 'categoria': 'Comida', 'concepto': 'Súper', 'cuentaId': 'c1'},
    {'fecha': mes_mas(0, 1), 'tipo': 'gasto', 'cantidad': 600, 'categoria': 'Alquiler', 'concepto': 'Alquiler', 'cuentaId': 'c1', 'recurrenteId': 'rA'},
    {'fecha': mes_mas(2, 5), 'tipo': 'gasto', 'cantidad': 80, 'categoria': 'Otros', 'concepto': 'Seguro coche', 'cuentaId': 'c1'},
]
if fecha_futura_actual:
    gastos.append({'fecha': fecha_futura_actual, 'tipo': 'gasto', 'cantidad': 50, 'categoria': 'Comida', 'concepto': 'Cena reservada', 'cuentaId': 'c1'})
recurrentes = [
    {'id': 'rA', 'ambito': 'gasto', 'datos': {'tipo': 'gasto', 'cantidad': 600, 'categoria': 'Alquiler', 'concepto': 'Alquiler', 'cuentaId': 'c1'}, 'dia': 1, 'ultimoMes': mes_mas(0), 'activo': True},
    {'id': 'rN', 'ambito': 'gasto', 'datos': {'tipo': 'gasto', 'cantidad': 12.99, 'categoria': 'Otros', 'concepto': 'Netflix', 'cuentaId': 'c1'}, 'dia': 15,
     'ultimoMes': mes_mas(0) if hoy.day >= 15 else mes_mas(-1), 'activo': True},
]
js(f"""(() => {{ localStorage.clear();
  Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', seccionActiva: 'resumen', mostrarPistas: '0', avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString() }}).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.setItem('cuentas', JSON.stringify([{{ id: 'c1', nombre: 'Banco 1', saldoInicial: 3000, fechaSaldoInicial: '{mes_mas(-4, 1)}', saldo: 3000, fecha: '{mes_mas(-4, 1)}' }}]));
  localStorage.setItem('gastos', JSON.stringify({json.dumps(gastos)}));
  localStorage.setItem('recurrentes', JSON.stringify({json.dumps(recurrentes)}));
  localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Comida', 'Alquiler', 'Otros'], ingreso: ['Nómina', 'Otros'] }})); }})()""")
recargar(); wait(1500)
sin_aviso()
# Saldo de hoy: 3000 + 3000 − 120 − 600 (lo de fecha futura no cuenta)
SALDO = 3000 + 3000 - 120 - 600
pat0, saldo0 = patrimonio(), saldo('c1')
check('saldo de la cuenta sin lo de fecha futura', cerca(saldo0, SALDO), f'{saldo0}')
check('patrimonio sin lo de fecha futura', cerca(pat0, SALDO), f'{pat0}')
ahorro_actual = valor('#r-ahorro-cifra')
check('el periodo actual no cuenta lo de fecha futura', cerca(ahorro_actual, -600), f'{ahorro_actual}')

def comprobar_modo(nomina):
    actual = app('p.periodoActual()')
    siguiente = app('p.periodoDesplazado(p.periodoActual(), 1)')
    seguro = app(f"p.periodoDeFecha('{mes_mas(2, 5)}')")
    log(f'== {"Nómina" if nomina else "Mes natural"}: actual {actual}, siguiente {siguiente}')
    a_seccion('resumen')
    check('Resumen: se puede avanzar desde el actual', not js("document.getElementById('r-mes-siguiente').disabled"))
    tap('#r-mes-siguiente'); wait(500)
    check('Resumen: el periodo futuro lleva "Previsto"', 'Previsto' in (txt('#r-periodo-texto') or ''), txt('#r-periodo-texto'))
    etiqueta = txt('#r-ahorro-etiqueta') or ''
    prevision = valor('#r-ahorro-cifra')
    esperado = -600 - 12.99 + (1500 if nomina else 0) - (80 if seguro == siguiente else 0)
    check('Resumen: "Previsión" con ingresos − gastos previstos', etiqueta.startswith('Previsión') and cerca(prevision, esperado), f'{etiqueta} {prevision} (esperado {esperado})')
    check('Resumen: saldo y patrimonio sin cambios', cerca(saldo('c1'), saldo0) and cerca(patrimonio(), pat0), f'{saldo("c1")} {patrimonio()}')
    # Hasta 12 periodos
    for _ in range(11):
        if js("document.getElementById('r-mes-siguiente').disabled"): break
        tap('#r-mes-siguiente'); wait(300)
    maximo = app('p.periodoDesplazado(p.periodoActual(), 12)')
    check('Resumen: llega a 12 periodos y no pasa de ahí', js("document.getElementById('r-mes-siguiente').disabled") and 'Previsto' in (txt('#r-periodo-texto') or ''), txt('#r-periodo-texto'))
    check('Resumen: el último previsto sigue con su previsión', (txt('#r-ahorro-etiqueta') or '').startswith('Previsión'))

    # Gastos: al siguiente
    a_seccion('gastos')
    vista_gastos('grupos')
    for _ in range(14):
        if js("document.getElementById('titulo-mes-actual').textContent.indexOf('Previsto') < 0"): break
        tap('#g-mes-anterior'); wait(250)
    for _ in range(3):
        if 'Previsto' in (txt('#titulo-mes-actual') or ''): break
        tap('#g-mes-siguiente'); wait(350)
    check('Gastos: el periodo futuro lleva "Previsto"', 'Previsto' in (txt('#titulo-mes-actual') or ''), txt('#titulo-mes-actual'))
    sobra = txt('#g-vista-grupos .g-sobra') or ''
    check('Gastos: el bloque principal muestra la previsión', 'Previsión' in sobra and cerca(valor('#g-vista-grupos [data-cifra="g:sobra"]'), esperado), sobra)
    tarjetas = js("[...document.querySelectorAll('#g-vista-grupos .g-grupo')].map(t => Number(t.querySelector('.g-grupo-importe').getAttribute('data-valor'))).reduce((a, b) => a + b, 0)")
    check('Gastos: los grupos se calculan con lo previsto', cerca(tarjetas, 612.99 + (80 if seguro == siguiente else 0)), f'{tarjetas}')
    vista_gastos('lista')
    filas = js("[...document.querySelectorAll('#lista-gastos .g-prevista')].map(f => f.textContent.replace(/\\s+/g, ' '))")
    check('Lista: los recurrentes previstos, con la etiqueta', any('Alquiler' in f and 'Previsto' in f for f in filas) and any('Netflix' in f for f in filas), str(filas))
    if nomina:
        check('Lista: la nómina prevista', any('Nómina prevista' in f and '1.500' in f for f in filas), str(filas))
    else:
        check('Lista: sin nómina prevista en mes natural', not any('Nómina prevista' in f for f in filas))
    # Tocar un previsto no abre nada (no se edita)
    if js("!!document.querySelector('#lista-gastos .g-prevista')"):
        tap('#lista-gastos .g-prevista .mov-fila'); wait(400)
        check('Lista: tocar un previsto no abre el formulario', not visible('#contenedor-formulario'))
    # El periodo del movimiento con fecha futura
    for _ in range(3):
        if js(f"document.querySelector('#selector-mes-activo').value") == seguro: break
        tap('#g-mes-siguiente'); wait(350)
    real = js("[...document.querySelectorAll('#lista-gastos .mov.mov-previsto')].map(f => f.textContent.replace(/\\s+/g, ' '))")
    check('Lista: el movimiento con fecha futura sale como previsto', any('Seguro coche' in f and 'Previsto' in f for f in real), str(real))
    vista_gastos('calendario'); vista_gastos('meses'); vista_gastos('grupos')
    check('Gastos: calendario y 12 periodos sin errores', not errores, str(errores[-3:]))
    # Varios periodos: uno pasado y uno futuro
    anterior = app('p.periodoDesplazado(p.periodoActual(), -1)')
    elegir_en_panel('g', [anterior, siguiente])
    check('Gastos: varios periodos mezclando pasado y futuro', 'Con previsto' in (txt('#titulo-mes-actual') or ''), txt('#titulo-mes-actual'))
    a_seccion('resumen')
    elegir_en_panel('r', [anterior])
    real_anterior = valor('#r-ahorro-cifra')
    elegir_en_panel('r', [anterior, siguiente])
    mezcla = valor('#r-ahorro-cifra')
    check('Resumen: varios periodos = lo real del pasado + lo previsto del futuro', cerca(mezcla, real_anterior + esperado) and 'incluye lo previsto' in (txt('#r-ahorro-linea') or ''), f'{mezcla} = {real_anterior} + {esperado} · {txt("#r-ahorro-linea")}')
    check('Resumen: la mezcla lleva "Con previsto"', 'Con previsto' in (txt('#r-periodo-texto') or ''), txt('#r-periodo-texto'))
    check('saldo y patrimonio siguen igual', cerca(saldo('c1'), saldo0) and cerca(patrimonio(), pat0))
    # Vuelta al actual: lo de fecha futura del periodo actual sale en la Lista como previsto, sin contar
    elegir_en_panel('r', [actual])
    if fecha_futura_actual:
        a_seccion('gastos'); elegir_en_panel('g', [actual]); vista_gastos('lista')
        cena = js("[...document.querySelectorAll('#lista-gastos .mov')].map(f => f.textContent.replace(/\\s+/g, ' ')).find(t => t.includes('Cena reservada')) || ''")
        check('periodo actual: lo de fecha futura se ve como previsto', 'Previsto' in cena, cena)
        vista_gastos('grupos')
        a_seccion('resumen')

comprobar_modo(False)
# De nómina a nómina (día de cobro 27)
js("localStorage.setItem('cicloCuentas', 'nomina'); localStorage.setItem('diaCobro', '27')")
recargar(); wait(1500); sin_aviso()
check('nómina: saldo y patrimonio iguales que en mes natural', cerca(saldo('c1'), saldo0) and cerca(patrimonio(), pat0))
comprobar_modo(True)

check('sin errores de JavaScript', not errores, str(errores[-5:]))
log(f"RESULTADO: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
