# iPhone / Android: importe con el teclado del móvil, calendario propio, Guardar encima del teclado, teclado de la app,
# traspaso con fecha, deslizar entre pestañas (y el borde izquierdo libre para "atrás" de Safari), avisos de iPhone.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_iphone.py   (también MOTOR=chromium, y 820 1180 para iPad)
import json, datetime
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto') && getComputedStyle(e).visibility !== 'hidden'); }})()")
ls = lambda k: js(f"localStorage.getItem({json.dumps(k)})")
activo = lambda: js("document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : ''")
valor = lambda: js("document.getElementById('mf-campo-importe').value")
cursor = lambda: js("document.getElementById('mf-campo-importe').selectionStart")
rect = lambda sel: js(f"(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }})()")
ultimo = lambda: js("(() => { const l = JSON.parse(localStorage.getItem('gastos') || '[]'); return l[l.length - 1] || null; })()")
def poner_cursor(n):
    js(f"document.getElementById('mf-campo-importe').setSelectionRange({n}, {n})")
def seccion():
    return js("['resumen','gastos','inversiones','archivos','ajustes'].find(s => !document.getElementById('seccion-' + s).classList.contains('oculto'))")
def a_ajustes_apariencia():
    tap('.nav-item[data-seccion="ajustes"]'); wait(500)
    tap('.ajustes-menu-fila[data-apartado="apariencia"]'); wait(500)

hoy = datetime.date.today()
mes_ant = (hoy.replace(day=1) - datetime.timedelta(days=1)).replace(day=10)

log(f'== {MOTOR} {ANCHO}x{ALTO}')
ir(BASE + '/index.html')
js("""(() => { localStorage.clear();
  Object.entries({ bienvenidaVista: '1', configInicialVista: '1', mostrarPistas: '0', seccionActiva: 'gastos', avisoInstalarVisto: '1' }).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.setItem('cuentas', JSON.stringify([
    { id: 'c1', nombre: 'Banco', saldoInicial: 2000, fechaSaldoInicial: '2026-01-01', saldo: 2000, fecha: '2026-01-01' },
    { id: 'c2', nombre: 'Ahorro', saldoInicial: 500, fechaSaldoInicial: '2026-01-01', saldo: 500, fecha: '2026-01-01' }])); })()""")
recargar(); wait(500)

log('== 1. Botón + : el importe recibe el foco en el mismo toque')
tap('#btn-abrir-formulario'); wait(700)
check('se abre el formulario', visible('#contenedor-formulario'))
check('el importe tiene el foco (sale el teclado del móvil)', activo() == 'mf-campo-importe', activo())
check('campo de texto con inputmode="decimal"', js("(() => { const c = document.getElementById('mf-campo-importe'); return c.type === 'text' && c.inputMode === 'decimal' && !c.readOnly; })()"))
check('sin el teclado propio de la app', not visible('#mf-teclado'))
check('aspecto: 60px y peso 800 (52px en pantallas estrechas)', js("(() => { const s = getComputedStyle(document.getElementById('mf-campo-importe')); return [s.fontSize, s.fontWeight]; })()") in (['60px', '800'], ['52px', '800']),
      js("(() => { const s = getComputedStyle(document.getElementById('mf-campo-importe')); return [s.fontSize, s.fontWeight]; })()"))
check('"€" detrás del importe', js("(() => { const c = document.getElementById('mf-campo-importe').getBoundingClientRect(), e = document.querySelector('#mf-importe .mf-euro').getBoundingClientRect(); return e.left >= c.right - 1; })()"))
inf_antes = rect('.mf-inferior'); imp_antes = rect('#mf-importe'); guardar_antes = rect('#btn-guardar-gasto')

log('== 2. Escribir: miles, coma, punto, decimales, máximo de cifras y borrar')
teclear('1234'); check('1234 → 1.234', valor() == '1.234', valor())
check('la pantalla no se mueve al escribir', rect('.mf-inferior') == inf_antes and rect('#btn-guardar-gasto') == guardar_antes and rect('#mf-importe')[1] == imp_antes[1],
      f"{inf_antes}→{rect('.mf-inferior')} {guardar_antes}→{rect('#btn-guardar-gasto')}")
teclear('.5'); check('el punto se convierte en coma → 1.234,5', valor() == '1.234,5', valor())
teclear(','); check('una segunda coma no se escribe', valor() == '1.234,5', valor())
teclear('67'); check('máximo 2 decimales → 1.234,56', valor() == '1.234,56', valor())
check('Guardar con el importe', '1.234,56' in (txt('#btn-guardar-gasto') or ''), txt('#btn-guardar-gasto'))
borrar(1); check('borrar → 1.234,5', valor() == '1.234,5', valor())
borrar(2); check('borrar coma → 1.234', valor() == '1.234', valor())
borrar(1); check('borrar → 123 (sin punto)', valor() == '123', valor())
teclear('456789'); check('máximo 8 cifras → 12.345.678', valor() == '12.345.678', valor())
borrar(12); check('borrado todo', valor() == '' and 'Escribe' in (txt('#btn-guardar-gasto') or ''), valor())
teclear('12345'); poner_cursor(1); teclear('0')
check('escribir en medio: 102.345 y el cursor sigue tras lo escrito', valor() == '102.345' and cursor() == 2, f"{valor()} cursor={cursor()}")
poner_cursor(4); borrar(1)
check('borrar el punto de los miles borra la cifra de delante → 10.345', valor() == '10.345' and cursor() == 2, f"{valor()} cursor={cursor()}")
js("(() => { const c = document.getElementById('mf-campo-importe'); c.setSelectionRange(0, c.value.length); })()"); borrar(1); teclear(',5')
check('coma al principio → 0,5', valor() == '0,5', valor())
teclear('55'); check('3.er decimal no se escribe → 0,55', valor() == '0,55', valor())
js("(() => { const c = document.getElementById('mf-campo-importe'); c.setSelectionRange(0, c.value.length); })()"); teclear('25,5')
check('importe final 25,5', valor() == '25,5', valor())

log('== 3. Guardar se ve con el teclado abierto')
simular_teclado(336)
r = rect('#btn-guardar-gasto'); alto_visible = js('innerHeight') - 336
check('clase teclado-abierto', js("document.documentElement.classList.contains('teclado-abierto')"))
check('Guardar justo encima del teclado', r[1] >= 0 and r[3] <= alto_visible and r[3] >= alto_visible - 120, f"guardar={r} visible={alto_visible}")
check('lo que hay en el centro de Guardar es Guardar', 'btn-guardar-gasto' in que_hay((r[0] + r[2]) / 2, (r[1] + r[3]) / 2))
check('el importe sigue a la vista', rect('#mf-importe')[1] >= 0)

log('== 4. Tocar fuera del importe cierra el teclado')
tap('#mf-categorias .mf-cat:not(.mf-cat-todas)'); wait(300)
check('el importe pierde el foco', activo() != 'mf-campo-importe', activo())
simular_teclado(0)
check('la pantalla vuelve a su sitio', not js("document.documentElement.classList.contains('teclado-abierto')") and js('scrollY') == 0 and rect('#btn-guardar-gasto') == guardar_antes,
      rect('#btn-guardar-gasto'))
tap('#mf-concepto'); wait(200); teclear('Cena')
simular_teclado(300); tap('#mf-op-repetir'); tap('#mf-op-repetir'); simular_teclado(0)
check('concepto: al cerrar el teclado no queda descolocada', js('scrollY') == 0 and rect('#btn-guardar-gasto') == guardar_antes)

log('== 5. Otra fecha con el calendario propio')
tap('#mf-op-fecha'); wait(500)
tap('#mf-otra-fecha'); wait(500)
check('se abre el calendario', visible('#modal-calendario'))
check('hoy marcado', js("!!document.querySelector('#cal-dias .cal-dia.hoy')"))
check('días de lunes a domingo (7 columnas)', js("getComputedStyle(document.getElementById('cal-dias')).gridTemplateColumns.split(' ').length") == 7)
tap('#cal-anterior'); wait(300)
tap(f'#cal-dias [data-fecha="{mes_ant.isoformat()}"]'); wait(500)
check('se cierra al elegir', not visible('#modal-calendario') and not visible('#modal-mf-fecha'))
check('fecha elegida en el formulario', str(mes_ant.day) in (txt('#mf-op-fecha') or ''), txt('#mf-op-fecha'))
tap('#btn-guardar-gasto'); wait(900)
u = ultimo()
check('gasto guardado con importe y fecha', u and u['cantidad'] == 25.5 and u['fecha'] == mes_ant.isoformat() and u['concepto'] == 'Cena', u)

log('== 6. Editar uno que ya existe: el teclado no se abre solo')
tap('#selector-vista-gastos [data-vista="lista"]'); wait(400)
abierto = False
if not js("!!document.querySelector('#lista-gastos .g-mov-fila')"):
    tap('#g-mes-anterior'); wait(600)  # el gasto es del mes anterior
if js("!!document.querySelector('#lista-gastos .g-mov-fila')"):
    tap('#lista-gastos .g-mov-fila'); wait(700); abierto = visible('#contenedor-formulario')
check('se abre para editar', abierto)
check('sin foco en el importe', activo() != 'mf-campo-importe', activo())
check('con su importe', valor() == '25,5', valor())
tap('#btn-cerrar-formulario'); wait(500)

log('== 7. Opción "El de la app"')
a_ajustes_apariencia()
check('opción en Ajustes, por defecto "El del móvil"', js("document.querySelector('[data-grupo=\"tecladoImporte\"] [data-valor=\"movil\"]').classList.contains('activo')"))
tap('[data-grupo="tecladoImporte"] [data-valor="app"]'); wait(300)
check('se guarda tecladoImporte=app', ls('tecladoImporte') == 'app')
tap('.nav-item[data-seccion="gastos"]'); wait(500)
tap('#btn-abrir-formulario'); wait(700)
check('sale el teclado de la app', visible('#mf-teclado'))
check('el importe no tiene el foco', activo() != 'mf-campo-importe', activo())
inf_antes = rect('.mf-inferior'); guardar_antes = rect('#btn-guardar-gasto')
for t in ['4', '2']: tap(f'#mf-teclado [data-tecla="{t}"]')
check('la pantalla no se mueve al escribir (teclado de la app)', rect('.mf-inferior') == inf_antes and rect('#btn-guardar-gasto') == guardar_antes)
for t in [',', '5', '0', '1']: tap(f'#mf-teclado [data-tecla="{t}"]')
check('teclas 4 2 , 5 0 1 → 42,50 (máx. 2 decimales)', valor() == '42,50', valor())
tap('#mf-importe'); wait(200)
check('tocar el importe no abre el teclado del móvil', activo() != 'mf-campo-importe', activo())
tap('#btn-guardar-gasto'); wait(900)
check('guardado 42,5', (ultimo() or {}).get('cantidad') == 42.5, ultimo())
a_ajustes_apariencia()
tap('[data-grupo="tecladoImporte"] [data-valor="movil"]'); wait(300)
check('vuelve a "El del móvil" (sin guardar nada)', ls('tecladoImporte') is None)

log('== 8. Traspaso con fecha')
tap('.nav-item[data-seccion="resumen"]'); wait(700)
tap('#btn-traspasar-cuentas'); wait(700)
check('se abre el traspaso', visible('#modal-traspaso'))
check('importe con el teclado del móvil (sin teclado propio)', not visible('#tr-teclado') and js("document.getElementById('tr-campo-importe').inputMode") == 'decimal')
tap('#tr-campo-importe'); wait(200)
check('tocar el importe le da el foco', activo() == 'tr-campo-importe', activo())
teclear('1500.5')
check('1.500,5', js("document.getElementById('tr-campo-importe').value") == '1.500,5', js("document.getElementById('tr-campo-importe').value"))
simular_teclado(336)
r = rect('#btn-traspasar'); alto_visible = js('innerHeight') - 336
check('Traspasar se ve con el teclado abierto', r[1] >= 0 and r[3] <= alto_visible + 1, f"{r} visible={alto_visible}")
tap('#tr-otra'); wait(500); simular_teclado(0)
check('Otra fecha abre el calendario', visible('#modal-calendario'))
check('al tocar fuera se cerró el teclado', activo() != 'tr-campo-importe', activo())
tap('#cal-anterior'); wait(300)
tap(f'#cal-dias [data-fecha="{mes_ant.isoformat()}"]'); wait(500)
check('fecha en el traspaso', str(mes_ant.day) in (txt('#tr-otra') or ''), txt('#tr-otra'))
tap('#btn-traspasar'); wait(900)
tr = js("JSON.parse(localStorage.getItem('traspasos') || '[]')")
check('traspaso guardado', len(tr) == 1 and tr[0]['importe'] == 1500.5 and tr[0]['fecha'] == mes_ant.isoformat(), tr)

log('== 8b. Te deben: compartir y portapapeles')
tap('.nav-item[data-seccion="gastos"]'); wait(500)
tap('#btn-abrir-formulario'); wait(700); teclear('30')
tap('#mf-para-opciones [data-dividir]'); wait(700)
tap('#btn-dividir-hecho'); wait(600)
tap('#btn-guardar-gasto'); wait(1200)
tap('.nav-item[data-seccion="resumen"]'); wait(800)
js("""(() => { window.__compartido = null; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__compartido = d.text; } }); })()""")
tap('.td-compartir'); wait(600)
check('compartir con Web Share', 'Me debes' in (js('window.__compartido') or ''), js('window.__compartido'))
js("""(() => { window.__copiado = null; Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copiado = t; } } }); })()""")
tap('.td-compartir'); wait(600)
check('sin Web Share: se copia al portapapeles', 'Me debes' in (js('window.__copiado') or '') and 'copiado' in (txt('#toast-notificacion') or ''), txt('#toast-notificacion'))

log('== 9. Deslizar para cambiar de pestaña (y borde izquierdo libre)')
tap('.nav-item[data-seccion="gastos"]'); wait(600)
y = rect('#seccion-gastos .g-titulo')[3] - 8  # sobre el título (nada con scroll lateral)
log('  en ese punto hay:', que_hay(ANCHO * 0.7, y))
swipe_xy(ANCHO * 0.7, y, -ANCHO * 0.5); wait(500)
check('deslizar a la izquierda → Inversiones', seccion() == 'inversiones', seccion())
y = rect('#seccion-inversiones h1')[3] - 8
swipe_xy(ANCHO * 0.3, y, ANCHO * 0.5); wait(500)
check('deslizar a la derecha → Gastos', seccion() == 'gastos', seccion())
y = rect('#seccion-gastos .g-titulo')[3] - 8
js("window.__capaDeslizar = false; new MutationObserver(() => { if (document.querySelector('.capa-deslizar')) window.__capaDeslizar = true; }).observe(document.body, { childList: true, subtree: true })")
swipe_xy(8, y, ANCHO * 0.6); wait(500)
# Si el propio navegador hace "atrás" con ese gesto (Chrome lo hace con toques de verdad), la app no ha hecho nada
fuera = js("location.pathname") != '/index.html' or js("!document.getElementById('seccion-gastos')")
check('desde el borde izquierdo la app no cambia de pestaña (queda para el "atrás" del navegador)',
      fuera or (seccion() == 'gastos' and not js('window.__capaDeslizar')), 'el navegador hizo atrás' if fuera else seccion())
if fuera: ir(BASE + '/index.html'); wait(500)

log('== 10. Restaurar copia: el toque cae sobre el selector de archivo')
tap('.nav-item[data-seccion="ajustes"]'); wait(500)
for _ in range(3):  # avisos que salgan solos (p. ej. el recordatorio de hacer una copia)
    if js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(500)
c = rect('#btn-importar-json')
check('en "Importar datos" hay un input de archivo', 'input#input-archivo-json' in que_hay((c[0] + c[2]) / 2, (c[1] + c[3]) / 2), que_hay((c[0] + c[2]) / 2, (c[1] + c[3]) / 2))
import tempfile, os as _os
copia = {'formato': 'gestor-gastos-copia', 'version': 3, 'fecha': '2026-12-01T10:00:00.000Z',
         'almacen': {'gastos': json.dumps([{'tipo': 'gasto', 'concepto': f'Copia {i}', 'cantidad': 10 + i, 'fecha': hoy.isoformat(), 'categoria': 'Comida'} for i in range(5)]),
                     'bienvenidaVista': '1', 'configInicialVista': '1', 'mostrarPistas': '0', 'tecladoImporte': 'app'},
         'movimientos': [{'tipo': 'gasto', 'concepto': f'Copia {i}', 'cantidad': 10 + i, 'fecha': hoy.isoformat(), 'categoria': 'Comida'} for i in range(5)]}
ruta = _os.path.join(tempfile.gettempdir(), 'copia-prueba-iphone.json')
json.dump(copia, open(ruta, 'w', encoding='utf-8'), ensure_ascii=False)
with page.expect_file_chooser(timeout=4000) as fc:
    tap_xy((c[0] + c[2]) / 2, (c[1] + c[3]) / 2)
check('el toque abre el selector de archivos', fc.value is not None)
fc.value.set_files(ruta); wait(3500)
check('copia restaurada desde el archivo', js("JSON.parse(localStorage.getItem('gastos') || '[]').length") == 5 and ls('tecladoImporte') == 'app',
      js("JSON.parse(localStorage.getItem('gastos') || '[]').length"))
check('la app sigue funcionando tras restaurar', visible('.barra-navegacion'))

log('== 11. Datos en iPhone: avisos y almacenamiento persistente')
IOS = MOTOR == 'webkit'  # perfiles de iPhone/iPad; en Chromium, Android
page.add_init_script("""(() => { window.__persist = 0;
  const s = navigator.storage || {}; if (!navigator.storage) Object.defineProperty(navigator, 'storage', { configurable: true, value: s });
  s.persisted = async () => false; s.persist = async () => { window.__persist++; return true; }; })()""")
def cerrar_avisos():
    for _ in range(3):  # p. ej. el recordatorio de hacer una copia, que sale solo al abrir
        if js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(500)
js("localStorage.removeItem('avisoInstalarVisto')"); recargar(); wait(1500)
for _ in range(15):  # con la máquina cargada puede tardar algo más
    if js('window.__persist'): break
    wait(200)
check('pide almacenamiento persistente al abrir', js('window.__persist') >= 1, js('window.__persist'))
check('con una ventana abierta no sale encima', not visible('#aviso-instalar') or not js("!!document.querySelector('.modal-overlay:not(.oculto)')"))
cerrar_avisos(); wait(5500)
if IOS:
    check('Safari sin instalar: aviso para añadirla a la pantalla de inicio', visible('#aviso-instalar') and 'Añadir a pantalla de inicio' in (txt('#aviso-instalar') or ''),
          js("[document.documentElement.className, [...document.querySelectorAll('.modal-overlay:not(.oculto)')].map(m => m.id), localStorage.getItem('avisoInstalarVisto')]"))
    b = rect('#aviso-instalar'); nav = rect('.barra-navegacion')
    check('el aviso no tapa la barra de abajo', b[3] <= nav[1] + 1, f"aviso={b} barra={nav}")
    check('botón Entendido de 44px', rect('#aviso-instalar-cerrar')[3] - rect('#aviso-instalar-cerrar')[1] >= 44)
    tap('#aviso-instalar-cerrar'); wait(300)
    check('se cierra', not visible('#aviso-instalar'))
    recargar(); wait(1500); cerrar_avisos(); wait(5500)
    check('solo una vez', not visible('#aviso-instalar') and ls('avisoInstalarVisto') == '1')
    js("Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })")
else:
    check('en Android no sale el aviso de iPhone', not visible('#aviso-instalar'))
tap('.nav-item[data-seccion="ajustes"]'); wait(500)
tap('.ajustes-menu-fila[data-apartado="copia"]'); wait(500)
check('Ajustes > Copia: aviso de iPhone solo en iPhone/iPad', visible('#aviso-iphone-copias') == IOS, txt('#aviso-iphone-copias'))
if IOS: check('texto del aviso', 'Safari puede borrar los datos' in (txt('#aviso-iphone-copias') or ''))
js("localStorage.removeItem('avisoInstalarVisto')")
page.add_init_script("Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })")
recargar(); wait(1500); cerrar_avisos(); wait(5500)
check('instalada en la pantalla de inicio: sin aviso', not visible('#aviso-instalar'))

log('== 12. Otros detalles de iPhone')
check('navigator.vibrate no da error', not any('vibrate' in e for e in errores + consola))
check('100dvh en el formulario', js("CSS.supports('height', '100dvh')"))

log('== 13. Rendimiento: lo optimizado sigue funcionando igual')
js("localStorage.removeItem('tecladoImporte'); localStorage.setItem('seccionActiva', 'gastos')")  # el teclado del móvil
recargar(); wait(1500); cerrar_avisos(); wait(300)
cx, cy = ANCHO // 2, ALTO // 2
check('el formulario cerrado (montado e invisible) no recibe toques',
      not js(f"!!(document.elementFromPoint({cx}, {cy}) || document.body).closest('#contenedor-formulario')"), que_hay(cx, cy))
tap('#selector-vista-gastos [data-vista="grupos"]'); wait(600)
resumen_antes = js("(() => { const e = document.querySelector('#seccion-resumen [data-cifra]'); return e ? e.getAttribute('data-cifra') + '=' + e.getAttribute('data-valor') : null; })()")
tap('#btn-abrir-formulario'); wait(700)
check('el importe recibe el foco al abrir', activo() == 'mf-campo-importe', activo())
teclear('25'); wait(200)
tap('#btn-guardar-gasto'); wait(450)
check('al guardar, una cifra a la vista cuenta y sale la diferencia',
      js("!!document.querySelector('.cifra-contando') || !!document.querySelector('.cifra-diferencia')"))
wait(1800)
check('al terminar, cifras con su valor nuevo y sin restos de la animación',
      js("!document.querySelector('.cifra-contando') && !document.querySelector('.cifra-diferencia')"))
tap('.nav-item[data-seccion="resumen"]'); wait(700)
resumen_despues = js("(() => { const e = document.querySelector('#seccion-resumen [data-cifra]'); return e ? e.getAttribute('data-cifra') + '=' + e.getAttribute('data-valor') : null; })()")
check('Resumen se vuelve a pintar al entrar si cambió algo', resumen_antes != resumen_despues, f"{resumen_antes} → {resumen_despues}")
js("document.querySelector('#seccion-resumen [data-cifra]').setAttribute('data-marca', '1')")
tap('.nav-item[data-seccion="gastos"]'); wait(500)
tap('.nav-item[data-seccion="resumen"]'); wait(700)
check('y no se vuelve a pintar si no cambió nada', js("!!document.querySelector('#seccion-resumen [data-marca]')"))
check('la pestaña activa se guarda (después de la animación)', ls('seccionActiva') == 'resumen', ls('seccionActiva'))
# Lista larga: se pinta por trozos y acaba entera
js("""(() => { const l = JSON.parse(localStorage.getItem('gastos') || '[]'); const hoy = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < 300; i++) l.push({ fecha: hoy, tipo: 'gasto', cantidad: 1 + i % 7, categoria: 'Comida', concepto: 'Prueba ' + i });
  localStorage.setItem('gastos', JSON.stringify(l)); localStorage.setItem('vistaGastos', 'lista'); localStorage.setItem('seccionActiva', 'gastos'); })()""")
recargar(); wait(1500); cerrar_avisos()
total = js("JSON.parse(localStorage.getItem('gastos')).filter(m => m.fecha.slice(0, 7) === new Date().toISOString().slice(0, 7)).length")
filas = js("document.querySelectorAll('#lista-gastos .mov').length")
check('lista larga: todas las filas del periodo acaban pintadas', filas == total, f"{filas}/{total}")
fila = js("(() => { const r = document.querySelector('#lista-gastos .mov:last-of-type'); return !!r; })()")
check('lista larga: sin errores de JavaScript', not any('EXCEPCIÓN' in e for e in errores), errores[-3:])

log(f"RESULTADO {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
