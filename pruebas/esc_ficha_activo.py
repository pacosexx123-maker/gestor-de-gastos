# Ficha de un activo en Inversiones (inversiones.js), con toques reales:
#  1. La lista ya no tiene lápices; tocar la fila de un activo abre su ficha, y mantenerla pulsada también.
#  2. Un ISIN mal escrito (corto o con el dígito de control mal) da aviso y no se guarda.
#  3. Cambiar nombre, ISIN y color: se ve en la fila y en su bloque; el valor actual sigue al activo; las
#     operaciones guardan el color.
#  4. Tocar un bloque sigue llevando a su fila (sin abrir la ficha). Tocar una operación de la ficha la edita.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_ficha_activo.py   (y MOTOR=chromium; también 360 640)
import json
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond))
    log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra if not cond else ''}")
exec(open(os.path.join(S, 'datos_inversiones.py'), encoding='utf-8').read())
marca = len(errores)
abierta = lambda: js("!document.getElementById('modal-activo').classList.contains('oculto')")
def cerrar():
    tap('#btn-cerrar-activo'); wait(400)

poner_inversiones(3)
wait(400)
log('== 1. Abrir la ficha')
check('sin lápices en la lista', js("document.querySelectorAll('#lista-activos .btn-editar, #lista-activos svg path[d^=\"M12 20h9\"]').length") == 0)
fila = '#lista-activos .inv-fila-abrir[data-activo="ES0000000012"]'
check('tocar la fila llega a su botón', tap(fila))
wait(300)
check('tocar la fila abre la ficha', abierta())
check('la ficha trae su nombre e ISIN', js("[document.getElementById('activo-nombre').value, document.getElementById('activo-isin').value]") == ['Cobas Large Cap', 'ES0000000012'])
check('la ficha lista sus operaciones y tiene Eliminar', js("document.querySelectorAll('#activo-operaciones .mov').length") == 11 and js("!!document.getElementById('btn-eliminar-activo').getClientRects().length"))
cerrar()
check('se cierra', not abierta())

c = centro('#lista-activos .inv-fila-abrir[data-activo="ES0000000013"] .inv-fila-texto small'); wait(150)
c = js("(() => { const r = document.querySelector('#lista-activos .inv-fila-abrir[data-activo=\"ES0000000013\"] .inv-fila-texto small').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
encima = que_hay(c[0], c[1])
llega = js(f"document.querySelector('#lista-activos .inv-fila-abrir[data-activo=\"ES0000000013\"]').contains(document.elementFromPoint({c[0]}, {c[1]}))")
check('al mantener: el dedo cae en la fila de Nextil', llega, encima)
mantener_xy(c[0], c[1], espera=700)
check('mantener pulsada la fila abre la ficha', abierta() and js("document.getElementById('activo-nombre').value") == 'Nextil')
cerrar()

log('== 2. ISIN mal escrito')
tap(fila); wait(300)
escribir('#activo-isin', 'ES00000000')
tap('#btn-guardar-activo'); wait(300)
check('ISIN corto: aviso y no se guarda', abierta() and js("!document.getElementById('activo-error-isin').classList.contains('oculto')"), js("document.getElementById('activo-error-isin').textContent"))
escribir('#activo-isin', 'US0378331006')
check('al escribir se quita el aviso', js("document.getElementById('activo-error-isin').classList.contains('oculto')"))
tap('#btn-guardar-activo'); wait(300)
check('dígito de control mal: aviso y no se guarda', abierta() and js("!document.getElementById('activo-error-isin').classList.contains('oculto')") and
      js("JSON.parse(localStorage.inversiones).some(o => o.isin === 'ES0000000012')"))

log('== 3. Nombre, ISIN y color')
escribir('#activo-nombre', 'Cobas Renombrado')
escribir('#activo-isin', 'IE00B4L5Y983')
tap('#activo-colores [data-activo-color="#6a47b8"]'); wait(200)
check('el color queda marcado', js("document.querySelector('#activo-colores [data-activo-color=\"#6a47b8\"]').getAttribute('aria-checked')") == 'true')
tap('#btn-guardar-activo'); wait(500)
check('se guarda y se cierra', not abierta())
ops = js("JSON.parse(localStorage.inversiones).filter(o => o.isin === 'IE00B4L5Y983').map(o => [o.nombre, o.color])")
check('todas sus operaciones con nombre, ISIN y color', len(ops) == 11 and all(o == ['Cobas Renombrado', '#6a47b8'] for o in ops), ops[:2])
check('ninguna queda con el ISIN viejo', js("!JSON.parse(localStorage.inversiones).some(o => o.isin === 'ES0000000012')"))
check('el valor actual sigue al activo', js("(() => { const v = JSON.parse(localStorage.valoraciones); return !!v['IE00B4L5Y983'] && !v['ES0000000012']; })()"))
nuevo = '#lista-activos .inv-fila-abrir[data-activo="IE00B4L5Y983"]'
check('la fila muestra el nombre nuevo', js(f"(document.querySelector('{nuevo} .inv-fila-nombre-texto') || {{}}).textContent") == 'Cobas Renombrado')
color_fila = js(f"(() => {{ const e = document.querySelector('{nuevo} .inv-fila-color'); return [e.getAttribute('data-color'), e.style.getPropertyValue('--g-desde')]; }})()")
check('el cuadrado de la fila lleva su color', color_fila[0] == '#6a47b8' and color_fila[1], color_fila)
bloque = '.inv-bloque[data-ir="IE00B4L5Y983"]'
color_bloque = js(f"(() => {{ const e = document.querySelector('{bloque}'); return e && [e.getAttribute('data-color'), e.style.getPropertyValue('--g-desde'), e.querySelector('.inv-bloque-nombre').textContent]; }})()")
check('su bloque lleva su color y su nombre', color_bloque and color_bloque[0] == '#6a47b8' and color_bloque[1] and color_bloque[2] == 'Cobas Renombrado', color_bloque)

log('== 4. Bloque y operaciones')
js("window.scrollTo(0, 0)"); wait(200)
tap(bloque); wait(700)
check('tocar el bloque lleva a su fila sin abrir la ficha', not abierta() and js("!!document.querySelector('#lista-activos [data-fila-clave=\"IE00B4L5Y983\"].destacada')"))
tap(nuevo); wait(300)
tap('#activo-operaciones .mov .mov-fila'); wait(500)
check('tocar una operación abre su edición', js("!document.getElementById('modal-inversion').classList.contains('oculto')") and js("document.getElementById('inv-nombre').value") == 'Cobas Renombrado')
tap('#btn-cerrar-inversion'); wait(600)
check('al cerrarla vuelve la ficha', abierta())
cerrar()

check('sin errores de JavaScript', not errores[marca:] and not [c for c in consola if c.startswith('error')], (errores[marca:] + consola)[:5])
log(f"RESULTADO ficha activo {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
