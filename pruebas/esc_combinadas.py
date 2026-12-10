# Tarjetas combinadas con las pistas de la primera vez ACTIVADAS: crear una desde Gastos (nombre, grupos, límite y
# "En el Resumen"), verla en Gastos y en el Resumen, abrir su Lista, editarla y eliminarla desde su menú. Las pistas
# no pueden tapar botones ni mover el contenido. Máximo 2 minutos.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_combinadas.py   (y MOTOR=chromium; también 360 640)
import json, datetime, time
INICIO = time.time()
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto') && getComputedStyle(e).visibility !== 'hidden'); }})()")
grupos_ls = lambda: js("JSON.parse(localStorage.getItem('grupos'))")
exec(open(os.path.join(S, 'vigilar_pistas.py'), encoding='utf-8').read())

def cerrar_ventanas():
    for _ in range(4):
        if not js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): return
        tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(450)
def sin_aviso():
    for _ in range(40):
        if not js("document.getElementById('toast-notificacion').classList.contains('mostrar')"): return
        wait(200)
def a_grupos():
    cerrar_ventanas()
    tap('.nav-item[data-seccion="gastos"]'); wait(500)
    tap('#selector-vista-gastos [data-vista="grupos"]'); wait(600)

hoy = datetime.date.today()
dia = lambda d: hoy.replace(day=min(d, hoy.day)).isoformat()
log(f'== {MOTOR} {ANCHO}x{ALTO} (pistas activadas)')
ir(BASE + '/index.html')
gastos = [{'fecha': dia(1), 'tipo': 'ingreso', 'cantidad': 1800, 'categoria': 'Nómina', 'concepto': 'Nómina'},
          {'fecha': dia(2), 'tipo': 'gasto', 'cantidad': 60, 'categoria': 'Supermercado', 'concepto': 'Compra'},
          {'fecha': dia(3), 'tipo': 'gasto', 'cantidad': 45, 'categoria': 'Ocio', 'concepto': 'Cine'},
          {'fecha': dia(4), 'tipo': 'gasto', 'cantidad': 650, 'categoria': 'Alquiler', 'concepto': 'Alquiler'}]
grupos = {'lista': [{'id': 'fijos', 'nombre': 'Fijos', 'color': '#1d5c3f', 'limite': None, 'orden': 0}, {'id': 'dia', 'nombre': 'Día a día', 'color': '#5aa784', 'limite': None, 'orden': 1},
                    {'id': 'caprichos', 'nombre': 'Caprichos', 'color': '#c4572f', 'limite': None, 'orden': 2}, {'id': 'inversion', 'nombre': 'Inversión', 'color': '#1d6a8a', 'limite': None, 'orden': 3}],
          'categorias': {'Supermercado': 'dia', 'Ocio': 'caprichos', 'Alquiler': 'fijos', 'Otros': 'dia'}, 'combinadas': [], 'aviso80': False, 'sobrante': 'pierde'}
# Sin mostrarPistas = '0': las pistas están activadas y ninguna se ha visto
js(f"""(() => {{ localStorage.clear();
  Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', seccionActiva: 'resumen', vistaGastos: 'grupos', avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString() }}).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.setItem('gastos', JSON.stringify({json.dumps(gastos)}));
  localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Supermercado', 'Ocio', 'Alquiler', 'Otros'], ingreso: ['Nómina', 'Otros'] }}));
  localStorage.setItem('grupos', JSON.stringify({json.dumps(grupos)})); }})()""")
recargar(); wait(800)
instalar_vigilante()
check('pistas activadas', js("localStorage.getItem('mostrarPistas')") is None)

log('== 1. Gastos > Grupos: la pista sale al final del contenido, sin mover nada')
tap('.nav-item[data-seccion="gastos"]')  # la vista guardada es Grupos (otro toque cerraría la pista: tocar fuera)
salio = esperar_pista(4500)
check('sale la pista de las tarjetas (tras 1,5 s sin tocar)', salio, txt('#pista-texto'))
check('la pista está dentro del contenido, al final', js("(() => { const p = document.getElementById('pista'); return !!p && p.parentElement && p.parentElement.id === 'seccion-gastos' && !p.nextElementSibling; })()"))

log('== 2. Crear la combinada (con la pista en pantalla: los toques llegan)')
tap('[data-nueva-combinada]'); wait(700)
check('se abre la ventana de la combinada', visible('#modal-combinada'))
check('la pista se ha cerrado al tocar fuera', not pista_visible())
tap('#combinada-nombre'); wait(200); teclear('Personales'); wait(200)
tap('#combinada-grupos [data-grupo-comb="dia"]'); wait(250)
tap('#combinada-grupos [data-grupo-comb="caprichos"]'); wait(250)
tap('label.interruptor:has(#combinada-con-limite) span'); wait(400)
check('opciones del límite', visible('#combinada-limite-opciones'))
atajo = js("(() => { const b = document.querySelector('#combinada-limite-atajos [data-limite]'); return b ? b.getAttribute('data-limite') : null; })()")
tap(f'#combinada-limite-atajos [data-limite="{atajo}"]'); wait(250)
tap('label.interruptor:has(#combinada-resumen) span'); wait(300)
check('"En el Resumen" activado', js("document.getElementById('combinada-resumen').checked"))
tap('#btn-guardar-combinada'); wait(900)
c = next((x for x in grupos_ls()['combinadas'] if x['nombre'] == 'Personales'), None)
check('guardada con sus grupos y su límite', c and sorted(c['grupos']) == ['caprichos', 'dia'] and c.get('limite') == float(atajo) and c.get('enResumen'), c)
cid = c['id'] if c else ''
check('su tarjeta en Gastos suma 105 €', js(f"(() => {{ const t = document.querySelector('[data-tarjeta=\"{cid}\"]'); return t ? t.textContent : ''; }})()").find('105') >= 0,
      txt(f'[data-tarjeta="{cid}"]'))

log('== 3. Pista de la combinada: sin moverse ni tapar, y tocar detrás funciona')
sin_aviso()
salio = esperar_pista(5000)
check('sale la pista de la combinada', salio and 'combinada' in (txt('#pista-texto') or ''), txt('#pista-texto'))
tap(f'[data-tarjeta="{cid}"] .g-tarjeta-tocar'); wait(700)
check('tocar la tarjeta abre su Lista (la pista no bloquea el toque)', visible('#g-vista-lista') and js(f"!!document.querySelector('#g-pildoras-grupos [data-grupo-filtro=\"{cid}\"].activo')"))
check('solo sus 2 movimientos', js("document.querySelectorAll('#lista-gastos .mov').length") == 2)

log('== 4. En el Resumen')
cerrar_ventanas()
tap('.nav-item[data-seccion="resumen"]'); wait(700)
check('la combinada sale en "En qué se ha ido"', 'Personales' in (txt('#r-donde') or ''), txt('#r-donde'))

log('== 5. Editar y eliminar desde su menú')
a_grupos()
tap(f'[data-tarjeta="{cid}"] .g-tarjeta-mas'); wait(500)
check('menú de la combinada', visible('#modal-acciones-tarjeta'))
tap('#btn-accion-editar'); wait(700)
check('se abre para editarla', visible('#modal-combinada') and js("document.getElementById('combinada-nombre').value") == 'Personales')
tap('#combinada-nombre'); wait(150)
js("(() => { const i = document.getElementById('combinada-nombre'); i.setSelectionRange(i.value.length, i.value.length); })()")
teclear(' y caprichos'); wait(200)
tap('#btn-guardar-combinada'); wait(800)
check('nombre cambiado', any(x['nombre'] == 'Personales y caprichos' for x in grupos_ls()['combinadas']))
sin_aviso()
tap(f'[data-tarjeta="{cid}"] .g-tarjeta-mas'); wait(500)
tap('#btn-accion-eliminar'); wait(900)
cerrar_ventanas()
check('eliminada', not grupos_ls()['combinadas'] and not js(f"!!document.querySelector('[data-tarjeta=\"{cid}\"]')"))

log('== 6. Cierre solo a los 8 s y su hueco')
js("localStorage.removeItem('pistasVistas')")
tap('.nav-item[data-seccion="resumen"]'); wait(400)
a_grupos()
if esperar_pista(4500):
    t0 = time.time()
    while pista_visible() and time.time() - t0 < 11: wait(250)
    dura = time.time() - t0
    check('se cierra sola a los 8 s', 6.5 <= dura <= 10, f'{dura:.1f} s')
    check('al cerrarse conserva su hueco (no mueve nada)', js("(() => { const p = document.getElementById('pista'); return !!p && p.classList.contains('pista-cerrada') && p.parentElement.id === 'seccion-gastos' && p.getBoundingClientRect().height > 0; })()"))
else:
    check('sale otra vez tras reiniciar las vistas', False)
comprobar_vigilante(check, 'combinadas')
v = vigilante()
check('salieron pistas durante la prueba', len(v['apariciones']) >= 2, str(v['apariciones']))
check('sin errores de JavaScript', not errores, str(errores[-3:]))
dura = time.time() - INICIO
check('menos de 2 minutos', dura < 120, f'{dura:.0f} s')
log(f"RESULTADO combinadas {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
