# Desplegable de mis activos en el nombre del formulario de la operación (inversiones.js), con toques reales:
#  1. La flecha abre la lista de la app (sin datalist nativo): agrupada por cartera, con color, nombre e ISIN.
#  2. Al escribir se filtra por nombre o ISIN y al final sale «Crear «…» como activo nuevo».
#  3. Elegir uno rellena nombre, ISIN y cuenta y la operación se suma a ese activo (no crea otro).
#  4. Crear uno nuevo.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_lista_activos.py   (y MOTOR=chromium; también 360 640)
import json
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond))
    log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra if not cond else ''}")
exec(open(os.path.join(S, 'datos_inversiones.py'), encoding='utf-8').read())
marca = len(errores)

poner_inversiones(4)
js("localStorage.setItem('carteras', JSON.stringify([{ id: 'k1', nombre: 'Cartera Indexada', activos: ['IE0000000014', 'ES0000000011'] }]))")
recargar(); wait(700)
claves = lambda: js("[...new Set(JSON.parse(localStorage.inversiones).map(o => o.isin ? o.isin.toUpperCase() : (o.nombre || '').trim().toLowerCase()))].length")
ops_de = lambda isin: js(f"JSON.parse(localStorage.inversiones).filter(o => o.isin === '{isin}').length")
lista_visible = lambda: js("!document.getElementById('inv-nombre-lista').classList.contains('oculto')")
opciones = lambda: js("[...document.querySelectorAll('#inv-nombre-lista .lista-activos-opcion')].map(b => [...b.querySelectorAll('.lista-activos-texto > *')].map(e => e.textContent.trim()).join(' '))")

def rellenar_y_guardar():
    tap('#modo-importe-inversion [data-valor="total"]'); wait(200)
    escribir('#inv-importe-solo', '25')
    js("document.activeElement.blur()"); wait(200)
    tap('#btn-guardar-inversion'); wait(600)

log('== 1. La flecha')
tap('#btn-abrir-formulario'); wait(500)
check('se abre el formulario', js("!document.getElementById('modal-inversion').classList.contains('oculto')"))
check('sin desplegable nativo en el nombre', js("!document.getElementById('inv-nombre').hasAttribute('list')"))
check('la flecha llega a su botón', tap('#btn-lista-activos'))
check('la flecha abre la lista', lista_visible())
o = opciones()
check('la lista tiene los 4 activos', len(o) == 4, o)
grupos = js("[...document.querySelectorAll('#inv-nombre-lista .lista-activos-grupo')].map(g => g.textContent)")
check('agrupados por cartera', grupos == ['Cartera Indexada', 'Sin cartera'], grupos)
check('con su ISIN', any('IE0000000014' in x for x in o), o)
check('con su color', js("[...document.querySelectorAll('#inv-nombre-lista .inv-fila-color')].every(e => e.style.getPropertyValue('--g-desde'))"))
caja = js("(() => { const r = document.getElementById('inv-nombre-lista').getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; })()")
check('la lista cabe en la pantalla', caja[1] <= caja[2] + 1, caja)
tap('#btn-lista-activos')
check('la flecha la vuelve a cerrar', not lista_visible())

log('== 2. Filtrar y elegir uno existente')
check('tocar el campo del nombre', tap('#inv-nombre'))
teclear('van')
o = opciones()
check('al escribir se filtra (Vanguard + crear)', len(o) == 2 and 'Vanguard' in o[0] and o[1].startswith('Crear «van»'), o)
escribir('#inv-nombre', 'ES000000001')
page.keyboard.type('2'); wait(300)
o = opciones()
check('también por ISIN', len(o) >= 1 and 'Cobas' in o[0], o)
escribir('#inv-nombre', '')
teclear('vang')
check('elegir Vanguard llega a su opción', tap('#inv-nombre-lista .lista-activos-opcion[data-clave="IE0000000014"]'))
datos = js("[document.getElementById('inv-nombre').value, document.getElementById('inv-isin').value, document.getElementById('inv-cuenta').value, document.getElementById('inv-activo-destino').textContent]")
check('rellena nombre, ISIN, cuenta y cartera', datos[0] == 'Vanguard Global Stock' and datos[1] == 'IE0000000014' and datos[2] == 'cb' and 'Cartera Indexada' in datos[3], datos)
check('la lista se cierra', not lista_visible())
antes, n_claves = ops_de('IE0000000014'), claves()
rellenar_y_guardar()
check('se guarda', js("document.getElementById('modal-inversion').classList.contains('oculto')"))
check('se suma a ese activo (no crea otro)', ops_de('IE0000000014') == antes + 1 and claves() == n_claves, [ops_de('IE0000000014'), antes, claves(), n_claves])
check('sigue en su cartera', js("document.querySelectorAll('#lista-activos .fila-cartera .inv-fila-hija').length") == 2)

log('== 3. Crear uno nuevo')
tap('#btn-abrir-formulario'); wait(500)
tap('#inv-nombre')
teclear('Fondo Nuevo')
o = opciones()
check('sale «Crear «Fondo Nuevo» como activo nuevo» al final', o and o[-1] == 'Crear «Fondo Nuevo» como activo nuevo', o)
check('tocar crear llega a la opción', tap('#inv-nombre-lista [data-crear]'))
check('la lista se cierra y avisa de que es nuevo', not lista_visible() and js("document.getElementById('inv-activo-destino').textContent") == 'Activo nuevo')
rellenar_y_guardar()
check('se crea un activo nuevo', claves() == n_claves + 1 and js("JSON.parse(localStorage.inversiones).some(o => o.nombre === 'Fondo Nuevo' && !o.isin)"))

check('sin errores de JavaScript', not errores[marca:] and not [c for c in consola if c.startswith('error')], (errores[marca:] + consola)[:5])
log(f"RESULTADO lista activos {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
