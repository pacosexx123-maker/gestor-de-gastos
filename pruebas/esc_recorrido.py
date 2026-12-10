# Recorrido rápido de CLAUDE.md con toques reales, en WebKit (iPhone) y Chromium (Android):
# Resumen, Gastos (4 vistas), Nuevo movimiento, Inversiones, Ajustes, sin errores de consola; y con datos de varios
# meses, que los acumulados (saldos de las cuentas, objetivos, Hogar, pendiente de invertir, invertido y "Todo" en
# la evolución) salen igual en "Mes natural" y en "De nómina a nómina" y al moverse con las flechas, y que los
# totales del periodo sí cambian.  Uso: MOTOR=webkit python movil_pw.py 390 844 esc_recorrido.py
import json
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto')); }})()")
texto = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.innerText.replace(/\\s+/g, ' ').trim() : null; }})()")
def seccion(s):
    tap(f'.nav-item[data-seccion="{s}"]'); wait(600)
def cerrar_ventanas():
    for _ in range(3):
        if js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(500)

exec(open(os.path.join(S, 'datos_ricos.py'), encoding='utf-8').read())
js("localStorage.setItem('configInicialVista', '1'); localStorage.setItem('mostrarPistas', '0'); localStorage.setItem('avisoInstalarVisto', '1')")
recargar(); wait(500); cerrar_ventanas()
marca = len(errores)

log('== Pestañas y vistas')
seccion('resumen'); check('Resumen', visible('#r-ahorro-cifra') and visible('#lista-cuentas'))
seccion('gastos')
for v in ['grupos', 'lista', 'calendario', 'meses']:
    tap(f'#selector-vista-gastos [data-vista="{v}"]'); wait(500)
    check(f'Gastos: vista {v}', js(f"document.querySelector('#selector-vista-gastos [data-vista=\"{v}\"]').classList.contains('activo')"))
tap('#selector-vista-gastos [data-vista="grupos"]'); wait(300)
tap('#btn-abrir-formulario'); wait(700)
check('Nuevo movimiento: foco en el importe', js("document.activeElement && document.activeElement.id") == 'mf-campo-importe')
teclear('12,3'); tap('#btn-guardar-gasto'); wait(900)
check('Nuevo movimiento guardado', js("JSON.parse(localStorage.getItem('gastos')).some(m => m.cantidad === 12.3)"))
seccion('inversiones'); check('Inversiones', visible('#seccion-inversiones'))
tap('#btn-abrir-formulario'); wait(700)
check('Nueva inversión: formulario', js("!!document.querySelector('.modal-overlay:not(.oculto)')"))
cerrar_ventanas()
seccion('archivos'); check('Archivos', visible('#seccion-archivos'))
seccion('ajustes'); check('Ajustes', visible('.ajustes-menu'))

log('== Acumulados iguales en los dos modos y entre periodos; totales del periodo cambian')
def resumen():
    tap('[data-evo="todo"]'); wait(400)
    return {'cuentas': texto('#lista-cuentas'), 'objetivos': texto('#lista-objetivos'), 'todo': texto('#r-evo-total')}, texto('#r-ahorro-cifra')
def hogar():
    return js("(() => { const t = [...document.querySelectorAll('#g-vista-grupos *')].find(e => e.children.length === 0 && e.textContent.trim() === 'Hogar'); const c = t && t.closest('[data-tarjeta], [class*=\"tarjeta\"], article, button'); return c ? c.innerText.replace(/\s+/g, ' ').trim() : null; })()")
def poner_modo(modo):
    js(f"localStorage.setItem('cicloCuentas', '{modo}')" if modo == 'nomina' else "localStorage.removeItem('cicloCuentas')")
    recargar(); wait(500); cerrar_ventanas()
res = {}
for modo, nombre in [('mes', 'Mes natural'), ('nomina', 'De nómina a nómina')]:
    poner_modo(modo)
    seccion('resumen'); A, ahorro1 = resumen()
    tap('#r-mes-anterior'); wait(600); B, ahorro2 = resumen()
    tap('#r-mes-anterior'); wait(600); B2, ahorro3 = resumen()
    check(f'{nombre}: saldos, objetivos y "Todo" no cambian con las flechas', A == B == B2, json.dumps([A, B, B2], ensure_ascii=False)[:500] if not A == B == B2 else '')
    check(f'{nombre}: el ahorro del periodo sí cambia', len({ahorro1, ahorro2, ahorro3}) > 1, f'{ahorro1} / {ahorro2} / {ahorro3}')
    seccion('gastos'); tap('#selector-vista-gastos [data-vista="grupos"]'); wait(400)
    H1, G1 = hogar(), texto('#g-vista-grupos')[:120]
    tap('#g-mes-anterior'); wait(600); H2, G2 = hogar(), texto('#g-vista-grupos')[:120]
    check(f'{nombre}: Hogar (acumulado) no cambia con las flechas', H1 and H1 == H2, f'{H1} / {H2}')
    check(f'{nombre}: los totales de Gastos sí cambian', G1 != G2)
    seccion('inversiones'); I = texto('#seccion-inversiones .contenedor-totales')
    res[modo] = (A, H1, I)
check('acumulados iguales en "Mes natural" y en "De nómina a nómina"', res['mes'] == res['nomina'], json.dumps(res, ensure_ascii=False)[:600] if res['mes'] != res['nomina'] else '')
check('los acumulados tienen contenido', all(res['mes']) and all(res['mes'][0].values()), json.dumps(res['mes'], ensure_ascii=False)[:300])
poner_modo('mes')

check('sin errores de JavaScript en ninguna pestaña', not errores[marca:] and not [c for c in consola if c.startswith('error')], (errores[marca:] + consola)[:5])
log(f"RESULTADO recorrido {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
