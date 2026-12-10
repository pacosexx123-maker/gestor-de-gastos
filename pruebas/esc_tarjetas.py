# Gastos > Grupos: tarjetas (grupos, combinadas y grupo de una cuenta independiente).
# Sin "Sin límite"; tocar abre la Lista; "⋯" y mantener pulsada abren el menú (Editar, Límite, Tamaño, Eliminar);
# límite puesto y quitado desde el menú; tamaño Pequeño / Ancho; arrastrar mezclando tamaños; "Destacar arriba" migra a Ancho.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_tarjetas.py   (y MOTOR=chromium; también 360 640)
# PISTAS=1: con las pistas de la primera vez activadas (no deben estorbar)
import json, datetime
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto') && getComputedStyle(e).visibility !== 'hidden'); }})()")
grupos_ls = lambda: js("JSON.parse(localStorage.getItem('grupos'))")
orden_dom = lambda: js("[...document.querySelectorAll('#g-vista-grupos .g-grupos [data-tarjeta]')].map(t => t.getAttribute('data-tarjeta'))")
CON_PISTAS = os.environ.get('PISTAS') == '1'

def cerrar_ventanas():
    for _ in range(4):
        if not js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): return
        tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(450)

def centro_de(sel):
    centro(sel); wait(200)
    return js(f"(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")

def a_grupos():
    cerrar_ventanas()
    tap('.nav-item[data-seccion="gastos"]'); wait(500)
    tap('#selector-vista-gastos [data-vista="grupos"]'); wait(600)

hoy = datetime.date.today()
dia = lambda d: hoy.replace(day=min(d, hoy.day)).isoformat()
log(f'== {MOTOR} {ANCHO}x{ALTO} {"(pistas activadas)" if CON_PISTAS else ""}')
ir(BASE + '/index.html')
js(f"""(() => {{ localStorage.clear();
  const prefs = {{ bienvenidaVista: '1', configInicialVista: '1', seccionActiva: 'gastos', vistaGastos: 'grupos', avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString() }};
  if (!{json.dumps(CON_PISTAS)}) prefs.mostrarPistas = '0';
  Object.entries(prefs).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.setItem('cuentas', JSON.stringify([
    {{ id: 'c1', nombre: 'Banco', saldoInicial: 2000, fechaSaldoInicial: '2026-01-01', saldo: 2000, fecha: '2026-01-01' }},
    {{ id: 'c3', nombre: 'Tarjeta restaurante', saldoInicial: 100, fechaSaldoInicial: '2026-01-01', saldo: 100, fecha: '2026-01-01', paraGastos: true, paraInversiones: false, uso: 'independiente' }}]));
  localStorage.setItem('gastos', JSON.stringify([
    {{ fecha: '{dia(1)}', tipo: 'ingreso', cantidad: 2000, categoria: 'Nómina', concepto: 'Nómina', cuentaId: 'c1' }},
    {{ fecha: '{dia(2)}', tipo: 'gasto', cantidad: 600, categoria: 'Alquiler', concepto: 'Piso', cuentaId: 'c1' }},
    {{ fecha: '{dia(3)}', tipo: 'gasto', cantidad: 80, categoria: 'Comida', concepto: 'Súper', cuentaId: 'c1' }},
    {{ fecha: '{dia(4)}', tipo: 'gasto', cantidad: 40, categoria: 'Ocio', concepto: 'Cine', cuentaId: 'c1' }},
    {{ fecha: '{dia(5)}', tipo: 'gasto', cantidad: 12, categoria: 'Comida', concepto: 'Menú', cuentaId: 'c3' }}]));
  localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Comida', 'Ocio', 'Alquiler', 'Otros'], ingreso: ['Nómina', 'Otros'] }})); }})()""")
recargar(); wait(800)
# Una combinada "Destacar arriba" como las de antes (debe pasar a Ancho) y un límite en Día a día
js("""(() => { const g = JSON.parse(localStorage.getItem('grupos'));
  g.combinadas = [{ id: 'cb1', nombre: 'Personales', grupos: ['dia', 'caprichos'], limite: null, limiteDesde: '', destacar: true, enResumen: false }];
  g.orden = [...g.orden.filter(x => x !== 'cb1'), 'cb1'];
  g.lista.find(x => x.id === 'dia').limite = 200;
  localStorage.setItem('grupos', JSON.stringify(g)); })()""")
recargar(); wait(800)
cerrar_ventanas()
a_grupos()

log('== 1. Sin "Sin límite" y el límite solo si lo hay')
check('ninguna tarjeta dice "Sin límite"', 'Sin límite' not in (txt('#g-vista-grupos') or ''), txt('#g-vista-grupos .g-grupos'))
check('sin límite: ni texto ni barra (Fijos)', not js("!!document.querySelector('[data-tarjeta=\"fijos\"] .g-grupo-pie, [data-tarjeta=\"fijos\"] .g-grupo-pista')"))
check('con límite: barra y "Te quedan X de Y" (Día a día)', visible('[data-tarjeta="dia"] .g-grupo-pista') and 'Te quedan' in (txt('[data-tarjeta="dia"] .g-grupo-pie') or ''), txt('[data-tarjeta="dia"] .g-grupo-pie'))
check('ninguna zona de la tarjeta abre el panel de límite', not js("!!document.querySelector('#g-vista-grupos [data-limite-tarjeta], #g-vista-grupos .g-limite-boton')"))

log('== 2. "Destacar arriba" de antes pasa a Ancho')
check('la combinada destacada es ancha y está en la cuadrícula', js("!!document.querySelector('.g-grupos [data-tarjeta=\"cb1\"].g-ancha')"))
anchura = js("(() => { const g = document.querySelector('.g-grupos').getBoundingClientRect(), t = document.querySelector('[data-tarjeta=\"cb1\"]').getBoundingClientRect(); return [Math.round(g.width), Math.round(t.width)]; })()")
check('ocupa las 2 columnas', abs(anchura[0] - anchura[1]) <= 2, anchura)
check('ancha: con el desglose de la combinada', 'Día a día' in (txt('[data-tarjeta="cb1"] .g-comb-desglose') or ''), txt('[data-tarjeta="cb1"] .g-comb-desglose'))

log('== 3. Tocar la tarjeta abre la Lista filtrada')
c = centro_de('[data-tarjeta="caprichos"] .g-grupo-importe')
log('  en el punto:', que_hay(c[0], c[1]))
tap_xy(c[0], c[1]); wait(500)
check('abre la Lista', visible('#g-vista-lista'), js("localStorage.getItem('vistaGastos')"))
check('filtrada por el grupo', js("!!document.querySelector('#g-pildoras-grupos [data-grupo-filtro=\"caprichos\"].activo')"))
check('solo sus movimientos', js("[...document.querySelectorAll('#lista-gastos .mov')].length") == 1, js("[...document.querySelectorAll('#lista-gastos .mov b')].map(b => b.textContent)"))
a_grupos()

log('== 4. Menú con "⋯": Editar, Límite, Tamaño, Eliminar')
tap('[data-tarjeta="fijos"] .g-tarjeta-mas'); wait(500)
check('se abre el menú', visible('#modal-acciones-tarjeta'))
check('Editar, Límite, Tamaño y Eliminar', all(visible(s) for s in ['#btn-accion-editar', '#btn-accion-limite', '.acciones-tamano-opciones', '#btn-accion-eliminar']))
check('Límite dice que no tiene', 'Sin límite' in (txt('#acciones-tarjeta-limite') or ''), txt('#acciones-tarjeta-limite'))
check('botones de tamaño de 44px', js("[...document.querySelectorAll('.acciones-tamano-opciones button')].every(b => b.getBoundingClientRect().height >= 44)"))
log('== 5. Poner y quitar el límite desde el menú')
tap('#btn-accion-limite'); wait(600)
check('panel del límite', visible('#modal-limite-tarjeta'))
tap('#limite-tarjeta-atajos [data-limite="100"]'); wait(200)
tap('#btn-guardar-limite-tarjeta'); wait(700)
check('Fijos con límite: barra y texto', visible('[data-tarjeta="fijos"] .g-grupo-pista') and 'pasado' in (txt('[data-tarjeta="fijos"] .g-grupo-pie') or ''), txt('[data-tarjeta="fijos"] .g-grupo-pie'))
check('guardado', (next(g for g in grupos_ls()['lista'] if g['id'] == 'fijos'))['limite'] == 100)
tap('[data-tarjeta="fijos"] .g-tarjeta-mas'); wait(500)
check('el menú dice el límite', '100' in (txt('#acciones-tarjeta-limite') or ''), txt('#acciones-tarjeta-limite'))
tap('#btn-accion-limite'); wait(600)
tap('#btn-quitar-limite-tarjeta'); wait(700)
check('quitado: sin texto ni barra', not js("!!document.querySelector('[data-tarjeta=\"fijos\"] .g-grupo-pie, [data-tarjeta=\"fijos\"] .g-grupo-pista')"))
check('y sin "Sin límite"', 'Sin límite' not in (txt('#g-vista-grupos .g-grupos') or ''))

log('== 6. Tamaño: Ancho y Pequeño')
tap('[data-tarjeta="caprichos"] .g-tarjeta-mas'); wait(500)
check('Pequeño marcado', js("document.querySelector('.acciones-tamano-opciones [data-tamano=\"pequeno\"]').classList.contains('activo')"))
tap('.acciones-tamano-opciones [data-tamano="ancho"]'); wait(400)
check('Ancho marcado', js("document.querySelector('.acciones-tamano-opciones [data-tamano=\"ancho\"]').classList.contains('activo')"))
cerrar_ventanas()
check('Caprichos ancha', js("!!document.querySelector('[data-tarjeta=\"caprichos\"].g-ancha')"))
check('guardado en la lista de datos (grupos.anchas)', 'caprichos' in grupos_ls().get('anchas', []), grupos_ls().get('anchas'))
check('la combinada migrada ya no está como destacada', all(not c.get('destacar') for c in grupos_ls()['combinadas']))

log('== 7. Grupo de la cuenta independiente: con Eliminar (quita la tarjeta, no la cuenta; esc_cuentas_inversion.py)')
tap('[data-tarjeta="cuenta-c3"] .g-tarjeta-mas'); wait(500)
check('menú con Eliminar', visible('#modal-acciones-tarjeta') and visible('#btn-accion-eliminar'))
cerrar_ventanas()

log('== 8. Mantener pulsada sin mover: el menú')
c = centro_de('[data-tarjeta="fijos"] .g-grupo-importe')
log('  en el punto:', que_hay(c[0], c[1]))
mantener_xy(c[0], c[1])
check('sale el menú', visible('#modal-acciones-tarjeta'), txt('#acciones-tarjeta-titulo'))
check('de esa tarjeta', txt('#acciones-tarjeta-titulo') == 'Fijos', txt('#acciones-tarjeta-titulo'))
cerrar_ventanas()
check('y no se ha ido a la Lista', visible('#g-vista-grupos'))

log('== 9. Arrastrar mezclando tamaños')
antes = orden_dom()
log('  orden antes:', antes)
primera = antes[0]
JS_VISIBLES = """((id, arriba) => {
  const t = document.querySelector(`[data-tarjeta="${id}"]`);
  const sc = document.scrollingElement;
  const r0 = t.getBoundingClientRect();
  window.scrollBy(0, arriba ? r0.top - 90 : r0.bottom - (innerHeight - 110));
  const alto = innerHeight - 100;
  return [...document.querySelectorAll('.g-grupos [data-tarjeta]')].map(x => {
    const r = x.getBoundingClientRect();
    return { id: x.dataset.tarjeta, x: r.left + r.width / 2, y: r.top + r.height / 2, ok: r.top + r.height / 2 > 80 && r.top + r.height / 2 < alto };
  });
})"""
def posiciones(id_, arriba):
    pos = js(f"{JS_VISIBLES}({json.dumps(id_)}, {'true' if arriba else 'false'})"); wait(300)
    return js(f"[...document.querySelectorAll('.g-grupos [data-tarjeta]')].map(x => {{ const r = x.getBoundingClientRect(); return {{ id: x.dataset.tarjeta, x: r.left + r.width / 2, y: r.top + r.height / 2, ok: r.top + r.height / 2 > 80 && r.top + r.height / 2 < innerHeight - 100 }}; }})")
pos = posiciones(primera, True)
visibles = [p for p in pos if p['ok']]
destino = visibles[-1]['id']
d = [visibles[-1]['x'], visibles[-1]['y']]
c = next([p['x'], p['y']] for p in pos if p['id'] == primera)
log('  coger en', [round(x) for x in c], que_hay(c[0], c[1]), '→ soltar en', [round(x) for x in d], que_hay(d[0], d[1]))
mantener_xy(c[0], c[1], [(c[0], (c[1] + d[1]) / 2), (d[0], d[1])], pasos=14, antes_de_soltar=400)
despues = orden_dom()
log('  orden después:', despues)
check('la tarjeta se ha movido', despues != antes and despues.index(primera) > antes.index(primera), f"{antes} → {despues}")
check('el orden se guarda', grupos_ls()['orden'][:len(despues)] == despues or [x for x in grupos_ls()['orden'] if x in despues] == despues, grupos_ls()['orden'])
check('no se abre el menú al soltar tras mover', not visible('#modal-acciones-tarjeta'))
check('no se ha ido a la Lista', visible('#g-vista-grupos') and not visible('#g-vista-lista'))
check('sin restos del arrastre', js("!document.querySelector('.levantada') && !document.body.classList.contains('reordenando') && [...document.querySelectorAll('.g-grupos [data-tarjeta]')].every(t => !t.style.transform)"))
# Y una ancha (la combinada) hacia arriba del todo
antes = orden_dom()
pos = posiciones('cb1', False)
visibles = [p for p in pos if p['ok'] and p['id'] != 'cb1']
c = js("(() => { const r = document.querySelector('[data-tarjeta=cb1] .g-grupo-importe').getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; })()")
d = [visibles[0]['x'], visibles[0]['y']]
log('  ancha: coger en', [round(x) for x in c], que_hay(c[0], c[1]), '→', [round(x) for x in d])
mantener_xy(c[0], c[1], [(c[0], (c[1] + d[1]) / 2), (d[0], d[1])], pasos=14, antes_de_soltar=400)
despues = orden_dom()
log('  orden después:', despues)
check('la ancha sube', despues.index('cb1') < antes.index('cb1'), f"{antes} → {despues}")
check('sigue ancha', js("!!document.querySelector('[data-tarjeta=\"cb1\"].g-ancha')"))
recargar(); wait(800); cerrar_ventanas(); a_grupos()
check('tras recargar: mismo orden y tamaños', orden_dom() == despues and js("!!document.querySelector('[data-tarjeta=\"caprichos\"].g-ancha')"), orden_dom())

log('== 10. Sin errores')
check('sin errores de JavaScript', not any('EXCEPCIÓN' in e for e in errores) and not any(c.startswith('error') for c in consola), (errores + [c for c in consola if c.startswith('error')])[:3])
log(f"RESULTADO tarjetas {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
