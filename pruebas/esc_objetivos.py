# Objetivos dentro de una cuenta ("huchas"): objetivos de antes tras la actualización, crear uno en Banco 1, aportar
# desde Banco 1 y desde Efectivo, retirar (a la misma cuenta y a otra), pagar un gasto con el objetivo, cambiarlo de
# cuenta, aviso de más dinero en objetivos que en la cuenta y patrimonio sin duplicados.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_objetivos.py   (y MOTOR=chromium; también 360 640)
import json, datetime
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto')); }})()")
ls = lambda k: js(f"JSON.parse(localStorage.getItem({json.dumps(k)}) || 'null')")
patrimonio = lambda: js("Number(document.querySelector('#r-patrimonio .pat-total').getAttribute('data-valor'))")
saldo = lambda id_: js(f"Number(document.querySelector('#lista-cuentas [data-cuenta=\"{id_}\"] .cta-saldo').getAttribute('data-valor'))")
def objetivo(nombre):
    return next((o for o in ls('objetivos') if o['nombre'] == nombre), None)
def en_objetivo(nombre):  # lo que dice su tarjeta: "X € de Y €"
    t = js(f"(() => {{ const o = JSON.parse(localStorage.getItem('objetivos')).find(x => x.nombre === {json.dumps(nombre)}); const e = o && document.querySelector(`[data-objetivo=\"${{o.id}}\"] small`); return e ? e.textContent : null; }})()")
    return float(t.split(' € de')[0].replace('.', '').replace(',', '.').replace('−', '-')) if t else None

def cerrar_ventanas():
    for _ in range(4):
        if not js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): return
        tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(450)
def a_resumen():
    cerrar_ventanas()
    if visible('#contenedor-formulario'): js("window.__confirmar = true"); tap('#btn-cerrar-formulario'); wait(500)
    tap('.nav-item[data-seccion="resumen"]'); wait(600)
def sin_aviso():  # el aviso con "deshacer" de lo anterior queda encima de los botones de abajo unos segundos
    for _ in range(40):
        if not js("document.getElementById('toast-notificacion').classList.contains('mostrar')"): return
        wait(200)
def aportar(nombre, importe, cuenta=None, retirar=False):
    sin_aviso()
    o = objetivo(nombre)
    tap(f'[data-aportar="{o["id"]}"]'); wait(600)
    if retirar: tap('#ap-cambiar-tipo'); wait(250)
    tap('#ap-cantidad'); escribir('#ap-cantidad', str(importe)); js("document.getElementById('ap-cantidad').dispatchEvent(new Event('input', { bubbles: true }))"); wait(200)
    if cuenta is not None:
        js(f"(() => {{ const s = document.getElementById('ap-cuenta'); s.value = {json.dumps(cuenta)}; s.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()"); wait(200)
    detalle, aviso = txt('#ap-detalle'), (txt('#ap-aviso') if visible('#ap-aviso') else '')
    tap('#ap-guardar'); wait(700)
    return detalle, aviso

hoy = datetime.date.today()
def hace_meses(n, d=10):
    y, m = hoy.year, hoy.month - n
    while m <= 0: m += 12; y -= 1
    return datetime.date(y, m, d).isoformat()

log(f'== {MOTOR} {ANCHO}x{ALTO}')
ir(BASE + '/index.html')
# Objetivos de antes (sin cuenta): Viaje (aportado desde Banco 1: va a Banco 1), Coche (sin aportaciones: duda) y
# Regalos (desde Banco 1 y desde Efectivo: duda). Antes, lo aportado salía de la cuenta.
js(f"""(() => {{ localStorage.clear();
  Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', seccionActiva: 'resumen', mostrarPistas: '0', avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString() }}).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.setItem('cuentas', JSON.stringify([
    {{ id: 'c1', nombre: 'Banco 1', saldoInicial: 2000, fechaSaldoInicial: '{hace_meses(4, 1)}', saldo: 2000, fecha: '{hace_meses(4, 1)}' }},
    {{ id: 'c2', nombre: 'Efectivo', saldoInicial: 300, fechaSaldoInicial: '{hace_meses(4, 1)}', saldo: 300, fecha: '{hace_meses(4, 1)}' }}]));
  localStorage.setItem('objetivos', JSON.stringify([
    {{ id: 'oA', nombre: 'Viaje', meta: 2000, ahorrado: 450 }}, {{ id: 'oB', nombre: 'Coche', meta: 5000, ahorrado: 100 }}, {{ id: 'oC', nombre: 'Regalos', meta: 300, ahorrado: 80 }}]));
  localStorage.setItem('aportaciones', JSON.stringify([
    {{ id: 'a1', objetivoId: 'oA', cuentaId: 'c1', importe: 200, fecha: '{hace_meses(3)}', tipo: 'aportacion' }},
    {{ id: 'a2', objetivoId: 'oA', cuentaId: 'c1', importe: 250, fecha: '{hace_meses(2)}', tipo: 'aportacion' }},
    {{ id: 'a3', objetivoId: 'oC', cuentaId: 'c1', importe: 50, fecha: '{hace_meses(2)}', tipo: 'aportacion' }},
    {{ id: 'a4', objetivoId: 'oC', cuentaId: 'c2', importe: 30, fecha: '{hace_meses(1)}', tipo: 'aportacion' }}]));
  localStorage.setItem('gastos', JSON.stringify([{{ fecha: '{hace_meses(1)}', tipo: 'gasto', cantidad: 100, categoria: 'Comida', concepto: 'Súper', cuentaId: 'c1' }},
    {{ fecha: '{hoy.isoformat()}', tipo: 'ingreso', cantidad: 1000, categoria: 'Nómina', concepto: 'Nómina' }}]));
  localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Comida', 'Otros'], ingreso: ['Nómina', 'Otros'] }})); }})()""")
# Antes: Banco 1 = 2000 − 100 − 450 − 50 = 1400 · Efectivo = 300 − 30 = 270 · objetivos 630 · total 2300
TOTAL = 2300
js("window.__avisos = []; new MutationObserver(() => { const t = document.querySelector('.toast'); if (t && t.textContent && !window.__avisos.includes(t.textContent)) window.__avisos.push(t.textContent); }).observe(document.body, { subtree: true, childList: true, characterData: true })")
recargar(); wait(1200)
js("window.__avisos = window.__avisos || []; const ver = () => { document.querySelectorAll('.toast, #toast, [role=status]').forEach(t => { if (t.textContent && !window.__avisos.includes(t.textContent)) window.__avisos.push(t.textContent); }); }; setInterval(ver, 100);")
wait(1800)
cerrar_ventanas(); a_resumen()

log('== 1. Objetivos de antes, tras la actualización')
o = ls('objetivos')
check('cada uno tiene su cuenta: Viaje → Banco 1 (sus aportaciones)', objetivo('Viaje')['cuentaId'] == 'c1')
check('con duda (Coche, Regalos) → la principal (Banco 1)', objetivo('Coche')['cuentaId'] == 'c1' and objetivo('Regalos')['cuentaId'] == 'c1')
avisos = js("window.__avisos")
log('  avisos:', avisos)
check('avisa de cuáles fueron a la principal', any('«Coche»' in a and '«Regalos»' in a and 'Banco 1' in a and 'Viaje' not in a for a in avisos), avisos)
check('las aportaciones apuntan a la cuenta del objetivo', all(a.get('cuentaObjetivo') == 'c1' for a in ls('aportaciones')))
check('el total no cambia (nada se pierde ni se cuenta dos veces)', abs(patrimonio() - TOTAL) < 0.01, patrimonio())
check('Banco 1 = lo disponible + sus objetivos', abs(saldo('c1') - (1400 + 630)) < 0.01 and abs(saldo('c2') - 270) < 0.01, [saldo('c1'), saldo('c2')])
check('la tarjeta: "Disponible · En objetivos"', 'Disponible 1.400 € · En objetivos 630 €' in (txt('#lista-cuentas [data-cuenta="c1"]') or ''), txt('#lista-cuentas [data-cuenta="c1"]'))
check('el objetivo dice "en Banco 1"', 'en Banco 1' in (txt('[data-objetivo="oA"]') or ''), txt('[data-objetivo="oA"]'))
check('patrimonio sin fila "Objetivos" aparte', 'Objetivos' not in js("[...document.querySelectorAll('#r-patrimonio .pat-nombre')].map(e => e.textContent).join(',')"))
subs = js("(() => { const f = [...document.querySelectorAll('#r-patrimonio .pat-fila')].find(x => x.textContent.includes('Banco 1')); const u = f && f.nextElementSibling; return u && u.classList.contains('pat-subs') ? [...u.querySelectorAll('.pat-sub')].map(s => s.textContent.replace(/\\s+/g, ' ').trim()) : []; })()")
check('desglose de Banco 1: Disponible y ◎ objetivos', any(s.startswith('Disponible') for s in subs) and sum(1 for s in subs if '◎' in s) == 3, subs)
recargar(); wait(1200); cerrar_ventanas(); a_resumen()
check('al volver a abrir no se migra otra vez', abs(patrimonio() - TOTAL) < 0.01 and abs(saldo('c1') - 2030) < 0.01, [patrimonio(), saldo('c1')])

log('== 2. Crear un objetivo en Banco 1')
tap('#btn-nuevo-objetivo'); wait(600)
check('sale "Cuenta donde se guarda" con Banco 1 elegida', visible('#objetivo-cuenta') and txt('#objetivo-cuenta .activo') == 'Banco 1', txt('#objetivo-cuenta'))
tap('#objetivo-nombre'); escribir('#objetivo-nombre', 'Vacaciones')
tap('#objetivo-meta'); escribir('#objetivo-meta', '1000')
tap('#formulario-objetivo .btn-guardar'); wait(800)
check('se guarda en Banco 1', (objetivo('Vacaciones') or {}).get('cuentaId') == 'c1', objetivo('Vacaciones'))

log('== 3. Aportar desde Banco 1 (la misma cuenta)')
b1, ef, tot = saldo('c1'), saldo('c2'), patrimonio()
detalle, _ = aportar('Vacaciones', 100, 'c1')
check('explica que solo se aparta', 'Se aparta en Banco 1' in (detalle or ''), detalle)
check('el saldo de Banco 1 no cambia', abs(saldo('c1') - b1) < 0.01, [b1, saldo('c1')])
check('el objetivo sube 100', en_objetivo('Vacaciones') == 100, en_objetivo('Vacaciones'))
check('baja lo disponible', 'Disponible 1.300 €' in (txt('#lista-cuentas [data-cuenta="c1"]') or ''), txt('#lista-cuentas [data-cuenta="c1"]'))
check('el patrimonio no cambia', abs(patrimonio() - tot) < 0.01)

log('== 4. Aportar desde Efectivo (otra cuenta): un traspaso')
detalle, _ = aportar('Vacaciones', 50, 'c2')
check('explica el traspaso', 'Traspaso de Efectivo a Banco 1' in (detalle or ''), detalle)
check('Efectivo baja 50 y Banco 1 sube 50', abs(saldo('c2') - (ef - 50)) < 0.01 and abs(saldo('c1') - (b1 + 50)) < 0.01, [saldo('c1'), saldo('c2')])
check('el objetivo sube a 150', en_objetivo('Vacaciones') == 150)
check('el patrimonio no cambia', abs(patrimonio() - tot) < 0.01)

log('== 5. Retirar')
detalle, _ = aportar('Vacaciones', 30, 'c1', retirar=True)
check('a la misma cuenta: vuelve a lo disponible', 'Vuelve a lo disponible de Banco 1' in (detalle or '') and abs(saldo('c1') - (b1 + 50)) < 0.01 and en_objetivo('Vacaciones') == 120, [detalle, saldo('c1')])
detalle, _ = aportar('Vacaciones', 20, 'c2', retirar=True)
check('a otra cuenta: traspaso de Banco 1 a Efectivo', 'Traspaso de Banco 1 a Efectivo' in (detalle or '') and abs(saldo('c1') - (b1 + 30)) < 0.01 and abs(saldo('c2') - (ef - 30)) < 0.01, [detalle, saldo('c1'), saldo('c2')])
check('el objetivo queda en 100', en_objetivo('Vacaciones') == 100)
check('el patrimonio no cambia', abs(patrimonio() - tot) < 0.01)

log('== 6. Pagar un gasto con el objetivo')
sin_aviso()
tap('#btn-abrir-formulario'); wait(700)
teclear('40'); wait(200)
tap('#mf-op-cuenta'); wait(600)
check('en la cuenta del gasto sale "Pagar con un objetivo"', visible('#mf-pagar-objetivo') and js("document.querySelectorAll('[data-objetivo-pago]').length") == 4)
idv = objetivo('Vacaciones')['id']
tap(f'[data-objetivo-pago="{idv}"]'); wait(500)
check('la opción dice "Objetivo Vacaciones"', txt('#mf-op-cuenta .mf-op-texto') == 'Objetivo Vacaciones', txt('#mf-op-cuenta .mf-op-texto'))
tap('#btn-guardar-gasto'); wait(1200)
m = ls('gastos')[-1]
check('el gasto lleva el objetivo y su cuenta', m.get('objetivoId') == idv and m.get('cuentaId') == 'c1' and m.get('tipo') == 'gasto', m)
a_resumen()
check('el objetivo baja a 60', en_objetivo('Vacaciones') == 60, en_objetivo('Vacaciones'))
check('Banco 1 baja 40 (es un gasto)', abs(saldo('c1') - (b1 + 30 - 40)) < 0.01, saldo('c1'))
check('cuenta como gasto del periodo (ahorro 1000 − 40)', '960' in (txt('#r-ahorro-cifra') or ''), txt('#r-ahorro-cifra'))
check('el patrimonio baja solo 40', abs(patrimonio() - (tot - 40)) < 0.01, patrimonio())
tot = patrimonio()

log('== 7. Cambiar el objetivo de cuenta (con confirmación)')
b1, ef = saldo('c1'), saldo('c2')
sin_aviso()
js("window.__preguntas = []; window.confirm = t => { window.__preguntas.push(t); return true; }")
tap(f'[data-objetivo="{idv}"] .r-objetivo-texto'); wait(700)
tap('#hist-editar-objetivo'); wait(700)
tap('#objetivo-cuenta [data-cuenta-objetivo="c2"]'); wait(200)
tap('#formulario-objetivo .btn-guardar'); wait(900)
preguntas = js("window.__preguntas")
check('pide confirmación con lo que se mueve', any('Vacaciones' in p and '60' in p and 'Banco 1' in p and 'Efectivo' in p for p in preguntas), preguntas)
check('el objetivo pasa a Efectivo', objetivo('Vacaciones')['cuentaId'] == 'c2')
a_resumen()
check('su dinero pasa con un traspaso (Banco 1 −60, Efectivo +60)', abs(saldo('c1') - (b1 - 60)) < 0.01 and abs(saldo('c2') - (ef + 60)) < 0.01 and any(t.get('nota') == 'Objetivo Vacaciones' and t['importe'] == 60 for t in ls('traspasos')), [saldo('c1'), saldo('c2')])
check('el objetivo sigue con 60, ahora "en Efectivo"', en_objetivo('Vacaciones') == 60 and 'en Efectivo' in (txt(f'[data-objetivo="{idv}"]') or ''))
check('el patrimonio no cambia', abs(patrimonio() - tot) < 0.01)
js("window.__confirmar = true; window.confirm = () => true")

log('== 8. Aviso: más dinero en objetivos que en la cuenta')
ef = saldo('c2')
o = objetivo('Vacaciones')
sin_aviso()
tap(f'[data-aportar="{o["id"]}"]'); wait(600)
tap('#ap-cantidad'); escribir('#ap-cantidad', str(int(ef) + 50)); js("document.getElementById('ap-cantidad').dispatchEvent(new Event('input', { bubbles: true }))"); wait(200)
js("(() => { const s = document.getElementById('ap-cuenta'); s.value = 'c2'; s.dispatchEvent(new Event('change', { bubbles: true })); })()"); wait(200)
check('avisa antes de aportar', visible('#ap-aviso') and 'Efectivo' in txt('#ap-aviso'), txt('#ap-aviso'))
check('no bloquea', not js("document.getElementById('ap-guardar').disabled"))
cerrar_ventanas()
tap('#btn-nuevo-objetivo'); wait(600)
tap('#objetivo-cuenta [data-cuenta-objetivo="c2"]'); wait(200)
tap('#objetivo-ahorrado'); escribir('#objetivo-ahorrado', '5000'); js("document.getElementById('objetivo-ahorrado').dispatchEvent(new Event('input', { bubbles: true }))"); wait(200)
check('y al crear un objetivo con más de lo que hay', visible('#objetivo-aviso') and 'Efectivo' in txt('#objetivo-aviso'), txt('#objetivo-aviso'))
cerrar_ventanas()

log('== 9. Las aportaciones no son gasto ni ingreso, y salen en el mensaje del Resumen')
ingresos = js("JSON.parse(localStorage.getItem('gastos')).filter(m => m.tipo !== 'gasto').length")
check('no se crean movimientos por aportar', ingresos == 1 and len(ls('gastos')) == 3)
check('salen en el mensaje del Resumen', visible('#r-aportes-periodo') and '100 €' in txt('#r-aportes-periodo'), txt('#r-aportes-periodo'))
check('el ahorro del periodo no cuenta las aportaciones (1000 − 40)', '960' in (txt('#r-ahorro-cifra') or ''), txt('#r-ahorro-cifra'))

log('== 10. Igual en todos los periodos y en los dos modos')
base = [patrimonio(), saldo('c1'), saldo('c2'), en_objetivo('Viaje')]
tap('#r-mes-anterior'); wait(500)
check('mismo patrimonio, saldos y objetivos en el periodo anterior', [patrimonio(), saldo('c1'), saldo('c2'), en_objetivo('Viaje')] == base)
js("localStorage.setItem('cicloCuentas', 'nomina'); localStorage.setItem('diaCobro', '25')"); recargar(); wait(1200); cerrar_ventanas(); a_resumen()
check('y de nómina a nómina', [patrimonio(), saldo('c1'), saldo('c2'), en_objetivo('Viaje')] == base, [patrimonio(), saldo('c1'), saldo('c2')])

log('== 11. Sin errores')
check('sin errores de JavaScript', not any('EXCEPCIÓN' in e for e in errores) and not any(c.startswith('error') for c in consola), (errores + [c for c in consola if c.startswith('error')])[:3])
log(f"RESULTADO objetivos {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
