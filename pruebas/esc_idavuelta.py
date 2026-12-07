# Prueba de ida y vuelta de la copia de seguridad.
#   Modo 'origen' (por defecto): datos completos → exportar (sin cifrar y cifrada) → borrar todo → restaurar → comparar.
#   Guarda la copia, la cifrada y la foto de lo guardado en archivos para el modo 'destino'.
#   Modo 'destino': navegador con perfil nuevo y vacío → restaurar → comparar con la foto del origen.
#   Modo 'antigua': restaurar copias de versiones anteriores (sin campos nuevos) sin errores.
import json, sys, os, tempfile
MODO = sys.argv[4] if len(sys.argv) > 4 else 'origen'
S2 = os.path.dirname(os.path.abspath(ESCENARIO))
# Las copias exportadas y la foto del origen se dejan fuera del proyecto, para el modo 'destino'
SALIDA = os.path.join(tempfile.gettempdir(), 'gestor-idavuelta'); os.makedirs(SALIDA, exist_ok=True)
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
# Lo único que no viaja: propio del dispositivo (ver CLAUDE.md y datos.js)
DISPOSITIVO = {'bloqueo', 'contrasenaCopia', 'exportaciones'}
foto_almacen = lambda: js("Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]))")
def pantallas():
    # Texto de cada pantalla (lo que se ve), para comparar
    r = {}
    for sec, vistas in [('resumen', [None]), ('gastos', ['grupos', 'lista', 'calendario', 'meses']), ('inversiones', [None]), ('ajustes', [None])]:
        js(f"document.querySelector('.nav-item[data-seccion=\"{sec}\"]').click()"); wait(500)
        for v in vistas:
            if v: js(f"document.querySelector('#selector-vista-gastos [data-vista=\"{v}\"]').click()"); wait(400)
            r[sec + (f'/{v}' if v else '')] = js(f"document.getElementById('seccion-{sec}').innerText.replace(/\\s+/g, ' ').replace(/[\\d.,]+ (KB|MB|B)\\b/g, '(tamaño, propio del dispositivo)').trim()")
    return r
def donde(a, b):
    a = a or ''; b = b or ''
    i = next((n for n in range(min(len(a), len(b))) if a[n] != b[n]), min(len(a), len(b)))
    return f"desde el carácter {i}: «…{a[max(0,i-60):i+80]}» ≠ «…{b[max(0,i-60):i+80]}»"
def _valor(t):
    try: return json.loads(t)
    except Exception: return t
def _ruta_dif(x, y, ruta=''):
    if type(x) != type(y): return f"{ruta}: {json.dumps(x, ensure_ascii=False)[:70]} ≠ {json.dumps(y, ensure_ascii=False)[:70]}"
    if isinstance(x, dict):
        for k in sorted(set(x) | set(y)):
            if k not in x or k not in y: return f"{ruta}.{k}: {'falta' if k not in y else 'de más'} ({json.dumps(x.get(k, y.get(k)), ensure_ascii=False)[:60]})"
            d = _ruta_dif(x[k], y[k], f"{ruta}.{k}")
            if d: return d
    elif isinstance(x, list):
        if len(x) != len(y): return f"{ruta}: {len(x)} elementos ≠ {len(y)}"
        for i, (u, v) in enumerate(zip(x, y)):
            d = _ruta_dif(u, v, f"{ruta}[{i}]")
            if d: return d
    elif x != y: return f"{ruta}: {json.dumps(x, ensure_ascii=False)[:70]} ≠ {json.dumps(y, ensure_ascii=False)[:70]}"
    return None
def comparar(a, b, titulo):
    faltan = [k for k in a if k not in DISPOSITIVO and k not in b]
    distintas = [k for k in a if k not in DISPOSITIVO and k in b and _ruta_dif(_valor(a[k]), _valor(b[k]))]
    sobran = [k for k in b if k not in a and k not in DISPOSITIVO]
    check(f'{titulo}: todas las claves', not faltan, f'faltan {faltan}' if faltan else '')
    check(f'{titulo}: valores idénticos', not distintas, '' if not distintas else ' | '.join(f"{k}{_ruta_dif(_valor(a[k]), _valor(b[k]))}" for k in distintas))
    check(f'{titulo}: nada de más', not sobran, f'sobran {sobran}' if sobran else '')
    return faltan, distintas
def interceptar_compartir():
    js("""window.__compartido = null; Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', { value: async d => { window.__compartido = await d.files[0].text(); }, configurable: true });""")
def exportar(cifrada=False, contrasena='clave-larga-1'):
    interceptar_compartir()
    js("document.querySelector('.nav-item[data-seccion=\"ajustes\"]').click()"); wait(500)
    tap('[data-apartado="copia"].ajustes-menu-fila'); wait(500)
    tap('#btn-copia-ahora'); wait(600)
    activa = js("document.getElementById('copia-cifrar').checked")
    if activa != cifrada: js("document.getElementById('copia-cifrar').click()"); wait(300)
    if cifrada:
        escribir('#copia-contrasena', contrasena); escribir('#copia-contrasena-2', contrasena); wait(900)
    tap('#btn-generar-copia'); wait(1500)
    if not js("window.__compartido"):  # segundo toque (móvil)
        js("const b = document.getElementById('btn-compartir-copia'); if (b && !b.classList.contains('oculto')) b.click()"); wait(1500)
    return js("window.__compartido")
AVISO = ['']
def restaurar(texto, contrasena=None):
    js(f"""(() => {{ const f = new File([{json.dumps(texto)}], 'copia.json', {{ type: 'application/json' }}); const dt = new DataTransfer(); dt.items.add(f);
      const i = document.getElementById('input-archivo-json'); window.__sinRecargar = 1; i.files = dt.files; i.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()"""); wait(1200)
    if contrasena:
        escribir('#restaurar-contrasena', contrasena)
        tap('#btn-restaurar-copia'); wait(2500)
    # La app se recarga sola tras restaurar: se espera a que haya vuelto a abrir
    for _ in range(80):
        wait(250)
        try:
            if js("window.__sinRecargar === undefined && document.readyState === 'complete' && !!document.querySelector('.nav-item')"):
                wait(300); AVISO[0] = js("(document.querySelector('.toast-texto') || {}).textContent || ''"); break
        except Exception: pass
    wait(1500)
def borrar_todo():
    js("localStorage.clear(); indexedDB.databases && indexedDB.databases().then(l => l.forEach(d => indexedDB.deleteDatabase(d.name)))"); wait(300)
    recargar(); wait(800)
    js("localStorage.setItem('bienvenidaVista', '1')")  # para poder tocar la app (la bienvenida tapa todo)
    recargar(); wait(800)
    js("localStorage.clear(); localStorage.setItem('bienvenidaVista', '1')")

ir(BASE + '/index.html')
if MODO == 'origen':
    exec(open(os.path.join(S2, 'datos_completos.py'), encoding='utf-8').read())
    js("window.confirm = () => true")
    for nombre, cifrar, clave, archivo in [('sin cifrar', False, None, 'copia'), ('cifrada', True, 'clave-larga-1', 'cifrada')]:
        texto = exportar(cifrada=cifrar)
        check(f'exporta la copia {nombre}', bool(texto) and (('cifrado' in texto) if cifrar else texto.startswith('{')))
        recargar(); wait(800)
        A = foto_almacen(); P = pantallas()
        sin_clasificar = js("(async () => { const d = await import('/js/datos.js'); return Object.keys(localStorage).filter(k => !(k in d.CLAVES_APP)); })()")
        check('todas las claves guardadas están en la lista central', not sin_clasificar, sin_clasificar)
        if not cifrar:
            d = json.loads(texto)
            check('la copia lleva formato, versión y fecha', d.get('formato') == 'gestor-gastos-copia' and d.get('version') == 3 and 'T' in d.get('fecha', ''), {k: d.get(k) for k in ('formato', 'version', 'fecha')})
            log('  claves guardadas:', len(A), '| claves en la copia:', len(d.get('almacen', {})))
        check(f'copia {nombre}: no viajan el PIN ni la contraseña recordada', 'secreta123' not in texto and '"contrasenaCopia"' not in texto)
        json.dump({'almacen': A, 'pantallas': P}, open(os.path.join(SALIDA, f'idavuelta-{archivo}-foto.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        open(os.path.join(SALIDA, f'idavuelta-{archivo}.json'), 'w', encoding='utf-8').write(texto)
        borrar_todo()
        restaurar(texto, clave)
        B = foto_almacen()
        comparar(A, B, f'misma app, copia {nombre}')
        Q = pantallas()
        dif = [k for k in P if P[k] != Q.get(k)]
        check(f'misma app, copia {nombre}: pantallas iguales', not dif, ' | '.join(f"{k} {donde(P[k], Q.get(k))}" for k in dif[:3]))
elif MODO == 'destino':
    for nombre, base, clave in [('sin cifrar', 'copia', None), ('cifrada', 'cifrada', 'clave-larga-1')]:
        foto = json.load(open(os.path.join(SALIDA, f'idavuelta-{base}-foto.json'), encoding='utf-8'))
        A, P = foto['almacen'], foto['pantallas']
        archivo = f'idavuelta-{base}.json'
        borrar_todo()
        check(f'perfil nuevo y vacío ({nombre})', js("Object.keys(localStorage).length") <= 1)
        restaurar(open(os.path.join(SALIDA, archivo), encoding='utf-8').read(), clave)
        B = foto_almacen()
        comparar(A, B, f'otro dispositivo, copia {nombre}')
        Q = pantallas()
        dif = [k for k in P if P[k] != Q.get(k)]
        check(f'otro dispositivo, copia {nombre}: pantallas iguales', not dif, ' | '.join(f"{k} {donde(P[k], Q.get(k))}" for k in dif[:3]))
elif MODO == 'antigua':
    js("window.confirm = () => true")
    js("window.__alertas = []; window.alert = m => window.__alertas.push(String(m))")
    v3 = json.loads(open(os.path.join(SALIDA, 'idavuelta-copia.json'), encoding='utf-8').read())
    v2 = {k: v for k, v in v3.items() if k not in ('formato', 'version', 'fecha', 'almacen')}
    vieja = {k: v for k, v in v2.items() if k not in ('traspasos', 'divididos', 'grupos', 'preferencias', 'apartados', 'reglas', 'historicoValor')}
    n_mov = len(v2['movimientos'])
    for nombre, copia in [('versión 2 (sin la lista completa)', v2), ('antigua (sin traspasos, divididos, grupos ni preferencias)', vieja), ('muy antigua (solo movimientos)', v2['movimientos'])]:
        borrar_todo()
        js("window.confirm = () => true; window.__alertas = []; window.alert = m => window.__alertas.push(String(m)); window.addEventListener('error', e => window.__alertas.push('JS: ' + e.message))")
        restaurar(json.dumps(copia, ensure_ascii=False))
        alertas = js("window.__alertas || []")
        movs = js("JSON.parse(localStorage.getItem('gastos') || '[]').length")
        check(f'copia {nombre}: se restaura sin errores', not alertas and movs == n_mov, f'alertas={alertas} movimientos={movs}/{n_mov}')
        check(f'copia {nombre}: avisa de que se ha restaurado', 'Copia restaurada' in AVISO[0], AVISO[0])
        P = pantallas()
        check(f'copia {nombre}: las pantallas se dibujan', all(len(t) > 40 for t in P.values()), {k: len(t) for k, t in P.items()})
        if copia is v2:
            cuentas = js("JSON.parse(localStorage.getItem('cuentas') || '[]').length"); objetivos = js("JSON.parse(localStorage.getItem('objetivos') || '[]').length")
            check('copia versión 2: trae cuentas y objetivos', cuentas == len(v2.get('cuentas', [])) and objetivos == len(v2.get('objetivos', [])), f'{cuentas} cuentas, {objetivos} objetivos')
        js("window.__alertas = []")
log(f"RESULTADO {MODO}: {sum(OK)}/{len(OK)} pasan")
