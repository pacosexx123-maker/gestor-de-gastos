# Tutoriales guiados: 3 recorridos completos (uno con datos de ejemplo), saltar, Atrás, datos de ejemplo sin guardar
import json
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto')); }})()")
almacen = lambda: js("JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])))")
HOY = js("(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()")

# Estado del paso: burbuja dentro de la pantalla, hueco alrededor del elemento destacado, burbuja sin taparlo
ESTADO = """(() => {
  const W = innerWidth, H = innerHeight, b = document.getElementById('guia-burbuja').getBoundingClientRect();
  const hueco = document.querySelector('.guia-hueco').getBoundingClientRect();
  const el = document.querySelector('[data-guia-destacado]'); const r = el ? el.getBoundingClientRect() : null;
  const lado = document.getElementById('guia-burbuja').getAttribute('data-lado');
  const dentro = b.left >= 0 && b.top >= 0 && b.right <= W + 0.5 && b.bottom <= H + 0.5;
  let rodea = true, solapa = false;
  if (r) {
    const x1 = Math.max(0, r.left), y1 = Math.max(0, r.top), x2 = Math.min(W, r.right), y2 = Math.min(H, r.bottom);
    rodea = hueco.left <= x1 + 6 && hueco.top <= y1 + 6 && hueco.right >= x2 - 6 && hueco.bottom >= y2 - 6 && hueco.width - (x2 - x1) <= 14 && hueco.height - (y2 - y1) <= 14;
    solapa = !(b.bottom <= hueco.top || b.top >= hueco.bottom);
  }
  return { contador: document.getElementById('guia-contador').textContent, titulo: document.getElementById('guia-titulo').textContent,
    dentro, rodea, solapa, lado, el: el ? __desc(el) : null, ejemplo: !document.getElementById('guia-ejemplo').classList.contains('oculto') };
})()"""

def a_ayuda():
    if not visible('#seccion-ajustes'): tap('.nav-item[data-seccion="ajustes"]'); wait(450)
    if not visible('[data-apartado="ayuda"].ajustes-apartado'): tap('[data-apartado="ayuda"].ajustes-menu-fila'); wait(450)

def recorrer(id, esperados, ejemplo, accion_en=None):
    log(f'== Tutorial {id}')
    a_ayuda()
    antes = almacen()
    tap(f'#lista-tutoriales [data-tutorial="{id}"]')
    wait(3200 if ejemplo else 800)
    check(f'{id}: tutorial en marcha', visible('#guia'))
    n = len(esperados)
    for i, sel in enumerate(esperados):
        e = js(ESTADO)
        ok_el = sel is None or (e['el'] is not None and js(f"document.querySelector('[data-guia-destacado]').matches({json.dumps(sel)})"))
        check(f'{id} paso {i+1}: "{e["titulo"]}"', e['contador'] == f'{i+1} de {n}' and e['dentro'] and e['rodea'] and (not e['solapa'] or e['lado'] == 'tapando') and ok_el and e['ejemplo'] == ejemplo,
              f"{e['contador']} lado={e['lado']} el={e['el']} dentro={e['dentro']} rodea={e['rodea']} solapa={e['solapa']}")
        if ejemplo and i == 0:
            check(f'{id}: los datos de ejemplo no están guardados', js("window.capaGuia.leerReal('gastos')") == json.loads(antes).get('gastos') and js("JSON.parse(localStorage.getItem('gastos')).length") > 5)
        if accion_en == i:
            sel_acc = js("(() => { const el = document.querySelector('[data-guia-destacado]'); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
            encima = que_hay(sel_acc[0], sel_acc[1])
            tap_xy(sel_acc[0], sel_acc[1]); wait(900)
            check(f'{id}: tocar el elemento destacado hace su acción y pasa al siguiente', js(ESTADO)['contador'] == f'{i+2} de {n}', f'encima: {encima}')
            continue
        tap('#guia-siguiente'); wait(800)
    wait(3200 if ejemplo else 600)
    check(f'{id}: termina y vuelve a Cómo funciona', not visible('#guia') and visible('[data-apartado="ayuda"].ajustes-apartado'))
    check(f'{id}: marcado como visto (✓)', js(f"!document.querySelector('[data-tutorial=\"{id}\"] .tutorial-visto').classList.contains('invisible')"))
    despues = json.loads(almacen()); antes_d = json.loads(antes)
    for k in ('tutorialesVistos', 'seccionActiva'): despues.pop(k, None); antes_d.pop(k, None)
    check(f'{id}: nada guardado salvo lo visto', despues == antes_d, [k for k in set(despues) | set(antes_d) if despues.get(k) != antes_d.get(k)])

ir(BASE + '/index.html')
js("localStorage.clear(); localStorage.setItem('bienvenidaVista', '1'); localStorage.setItem('avisoInstalarVisto', '1'); localStorage.setItem('seccionActiva', 'ajustes');")
recargar()

# 1. Resumen sin datos: con datos de ejemplo
recorrer('resumen', ['.r-ahorro', '.r-cabecera', 'section', 'section', 'section'], True)
check('resumen: sin datos de ejemplo después', not js("window.capaGuia.activa()") and js("JSON.parse(localStorage.getItem('gastos') || '[]').length") == 0)

# Datos de la persona para los demás
mov = lambda f, t, c, cat, **e: {'fecha': f, 'tipo': t, 'cantidad': c, 'categoria': cat, 'concepto': cat, **e}
gastos = [mov(HOY, 'ingreso', 2000, 'Nómina'), mov(HOY, 'gasto', 40, 'Comida'), mov(HOY, 'gasto', 25, 'Ocio'), mov(HOY, 'gasto', 12, 'Transporte')]
js(f"localStorage.setItem('gastos', {json.dumps(json.dumps(gastos))}); localStorage.setItem('ultimaCopia', new Date().toISOString()); localStorage.setItem('vistaGastos', 'calendario');")
recargar(); a_ayuda()

# 2. Añadir un movimiento: el primer paso se hace tocando el botón + destacado
recorrer('anadir', ['#btn-abrir-formulario', '.mf-tipo', '#mf-importe', '.mf-categorias-marco', '#mf-para', '.mf-opciones', '#btn-guardar-gasto'], False, accion_en=0)
check('anadir: el formulario se cierra al terminar', not visible('#contenedor-formulario'))

# 3. Vistas: cambia de vista y al terminar vuelve la que había
recorrer('vistas', ['#selector-vista-gastos', '#g-vista-calendario', '#g-vista-meses', '.g-filtros', '#btn-buscar-gastos'], False)
check('vistas: vuelve la vista que había', js("localStorage.getItem('vistaGastos')") == 'calendario' and js("document.querySelector('#selector-vista-gastos .activo').getAttribute('data-vista')") == 'calendario')

# 4. Saltar y Atrás
log('== Saltar y Atrás (deslizar)')
a_ayuda()
antes = almacen()
tap('#lista-tutoriales [data-tutorial="deslizar"]'); wait(900)
check('deslizar: con los datos de la persona (sin ejemplo)', visible('#guia') and not js(ESTADO)['ejemplo'])
check('Atrás oculto en el primer paso', js("getComputedStyle(document.getElementById('guia-atras')).visibility") == 'hidden')
tap('#guia-siguiente'); wait(800)
check('paso 2', js(ESTADO)['contador'] == '2 de 3')
tap('#guia-atras'); wait(800)
check('Atrás vuelve al paso 1', js(ESTADO)['contador'] == '1 de 3')
tap('#guia-siguiente'); wait(800); tap('#guia-siguiente'); wait(900)
check('paso 3 con el movimiento abierto', js(ESTADO)['contador'] == '3 de 3' and visible('#contenedor-formulario') and js(ESTADO)['rodea'], js(ESTADO))
tap('#guia-saltar'); wait(900)
check('Saltar vuelve a Cómo funciona y cierra el movimiento', not visible('#guia') and not visible('#contenedor-formulario') and visible('[data-apartado="ayuda"].ajustes-apartado'))
check('Saltar no lo marca como visto', js("document.querySelector('[data-tutorial=\"deslizar\"] .tutorial-visto').classList.contains('invisible')"))
d = json.loads(almacen()); a = json.loads(antes); d.pop('seccionActiva', None); a.pop('seccionActiva', None)
check('saltar no guarda nada', d == a, [k for k in set(d) | set(a) if d.get(k) != a.get(k)])

# 5. Un tutorial con datos de ejemplo se puede saltar a medias y no deja nada
log('== Saltar con datos de ejemplo (combinadas)')
antes = almacen()
tap('#lista-tutoriales [data-tutorial="combinadas"]'); wait(3200)
check('combinadas: con datos de ejemplo', visible('#guia') and js(ESTADO)['ejemplo'], js(ESTADO))
tap('#guia-saltar'); wait(3200)
d = json.loads(almacen()); a = json.loads(antes); d.pop('seccionActiva', None); a.pop('seccionActiva', None)
check('combinadas: vuelve sin datos de ejemplo', not visible('#guia') and d == a and visible('[data-apartado="ayuda"].ajustes-apartado'), [k for k in set(d) | set(a) if d.get(k) != a.get(k)])
# 6. Patrimonio y cuentas (sin cuentas: con datos de ejemplo); los de cuentas abren Editar cuenta
recorrer('patrimonio', ['.pat-total', '.pat-filas', '.pat-variacion'], True)
recorrer('cuentas', ['section', '#cuenta-previa', None, '#btn-traspasar-cuentas', '#btn-nueva-cuenta', None], True)
check('cuentas: sin ventanas abiertas al terminar', not js("!!document.querySelector('.modal-overlay:not(.oculto)')"))
recorrer('objetivos', [None, '#lista-objetivos [data-aportar]', '#objetivo-cuenta-bloque', '#btn-nuevo-objetivo'], True)
recorrer('previstos', ['#r-mes-siguiente', '#r-ahorro', '#g-periodo-boton', 'section'], False)
check('sin errores de consola', not errores, errores)
log(f"RESULTADO esc_tutoriales: {sum(OK)}/{len(OK)}")
