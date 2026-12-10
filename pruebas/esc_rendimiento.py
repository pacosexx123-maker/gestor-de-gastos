# Rendimiento con datos realistas (10 meses de movimientos) y, en Chromium, la CPU ralentizada 4× (móvil de gama media).
# Mide con toques reales: respuesta al toque (hasta el primer fotograma tras atenderlo), abrir "Nuevo movimiento",
# guardar (y la animación de vuelta), cambiar de pestaña deslizando (fotogramas), abrir Gastos en cada vista y
# abrir Ajustes; además la carga inicial. Tareas largas (>50 ms) con PerformanceObserver donde el motor lo tiene.
# Uso: MOTOR=chromium python movil_pw.py 390 844 esc_rendimiento.py   (y MOTOR=webkit)
#   CPU=12: ralentiza más (móvil lento) · RONDAS=n (3 por defecto; se da la mediana) · PERFIL=1: funciones que más tardan
#   · TRAZA=1: tiempo en estilos, diseño y pintado (estos dos, solo Chromium).
#      Guarda el resultado en JSON si se da RENDIMIENTO_SALIDA=archivo.json
import json, random, datetime, os
random.seed(7)
LENTO = int(os.environ.get('CPU', '4')) if MOTOR == 'chromium' else 1  # CPU=12: móvil lento

# --- Datos: 10 meses con nómina, ~55 gastos al mes, Hogar, inversiones, traspasos, objetivos y divididos ---
hoy = datetime.date.today()
CATS = ['Comida', 'Supermercado', 'Transporte', 'Ocio', 'Restaurantes', 'Compras', 'Salud', 'Suscripciones', 'Gasolina', 'Ropa', 'Regalos', 'Otros']
gastos = []
for m in range(10, -1, -1):
    base = (hoy.replace(day=1) - datetime.timedelta(days=30 * m)).replace(day=1)
    ultimo = 28
    gastos.append({'fecha': base.replace(day=27 if m else min(hoy.day, 27)).isoformat(), 'tipo': 'ingreso', 'cantidad': 2100, 'categoria': 'Nómina', 'concepto': 'Nómina', 'cuentaId': 'c1'})
    for i in range(55 if m else max(5, hoy.day * 2)):
        d = base.replace(day=random.randint(1, ultimo if m else max(1, hoy.day)))
        g = {'fecha': d.isoformat(), 'tipo': 'gasto', 'cantidad': round(random.uniform(2, 90), 2), 'categoria': random.choice(CATS),
             'concepto': random.choice(['Mercadona', 'Bar', 'Metro', 'Amazon', 'Cine', 'Farmacia', 'Netflix', 'Repsol', 'Zara', 'Lidl', 'Café']), 'cuentaId': random.choice(['c1', 'c1', 'c2'])}
        gastos.append(g)
    for c, v in [('Alquiler', 650), ('Luz', 60), ('Agua', 25)]:
        gastos.append({'fecha': base.replace(day=3).isoformat(), 'tipo': 'gasto', 'cantidad': v, 'categoria': c, 'concepto': c, 'apartado': 'hogar', 'cuentaId': 'c1'})
    gastos.append({'id': f'inv{m}', 'fecha': base.replace(day=5).isoformat(), 'tipo': 'inversion', 'cantidad': 150, 'categoria': 'Inversión', 'concepto': 'Aportación', 'cuentaId': 'c1'})
inversiones = [{'nombre': f'Fondo {k}', 'isin': f'ES00000000{k:02d}', 'tipo': 'Fondo', 'cantidad': 2, 'precio': 70 + k, 'comision': 0,
                'fecha': (hoy - datetime.timedelta(days=30 * k + 3)).isoformat(), 'desdePendiente': [{'id': f'inv{k}', 'importe': 140}]} for k in range(1, 10)]
traspasos = [{'id': f't{k}', 'desde': 'c1', 'a': 'c3', 'importe': 100, 'fecha': (hoy - datetime.timedelta(days=30 * k + 1)).isoformat()} for k in range(10)]
aport = [{'id': f'a{k}', 'objetivoId': 'o1', 'cuentaId': 'c1', 'importe': 50, 'fecha': (hoy - datetime.timedelta(days=30 * k + 2)).isoformat(), 'tipo': 'aportacion'} for k in range(10)]
CATEG = {'gasto': CATS + ['Alquiler', 'Luz', 'Agua'], 'ingreso': ['Nómina', 'Bizum', 'Otros']}

ir(BASE + '/index.html')
js(f"""(() => {{ localStorage.clear();
  localStorage.setItem('gastos', {json.dumps(json.dumps(gastos))});
  localStorage.setItem('inversiones', {json.dumps(json.dumps(inversiones))});
  localStorage.setItem('traspasos', {json.dumps(json.dumps(traspasos))});
  localStorage.setItem('aportaciones', {json.dumps(json.dumps(aport))});
  localStorage.setItem('categorias', {json.dumps(json.dumps(CATEG))});
  localStorage.setItem('cuentas', JSON.stringify([
    {{ id: 'c1', nombre: 'Banco', saldoInicial: 3000, fechaSaldoInicial: '2025-01-01' }},
    {{ id: 'c2', nombre: 'Tarjeta', saldoInicial: 500, fechaSaldoInicial: '2025-01-01' }},
    {{ id: 'c3', nombre: 'Ahorro', saldoInicial: 2000, fechaSaldoInicial: '2025-01-01' }}]));
  localStorage.setItem('objetivos', JSON.stringify([{{ id: 'o1', nombre: 'Viaje', meta: 3000, ahorrado: 500 }}, {{ id: 'o2', nombre: 'Colchón', meta: 6000, ahorrado: 1000 }}]));
  Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', mostrarPistas: '0', avisoInstalarVisto: '1', seccionActiva: 'gastos', ultimaCopia: new Date().toISOString() }})
    .forEach(([k, v]) => localStorage.setItem(k, v)); }})()""")

# --- Instrumentos dentro de la página ---
page.add_init_script("""(() => {
  window.__largas = []; window.__frames = [];
  try { new PerformanceObserver(l => l.getEntries().forEach(e => __largas.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true }); } catch (e) { window.__sinLongtask = true; }
  // Fotogramas: marca de tiempo de cada requestAnimationFrame
  const bucle = t => { __frames.push(t); if (__frames.length > 4000) __frames.splice(0, 2000); requestAnimationFrame(bucle); };
  requestAnimationFrame(bucle);
  // Toque: momento del touchstart y primer fotograma después de atender el clic (ya pintado lo que hizo el toque)
  window.__t0 = 0; window.__respuesta = 0;
  addEventListener('touchstart', e => { __t0 = performance.now(); __respuesta = 0; }, { capture: true, passive: true });
  addEventListener('click', () => { const t = __t0; requestAnimationFrame(() => setTimeout(() => { if (t === __t0 && !__respuesta) __respuesta = performance.now() - t; }, 0)); });
  window.__listo = 0;
  addEventListener('load', () => requestAnimationFrame(() => setTimeout(() => { __listo = performance.now(); }, 0)));
})()""")
if LENTO > 1: cdp('Emulation.setCPUThrottlingRate', rate=LENTO)
recargar(); wait(1500)
for _ in range(3):
    if js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(600)

R = {}
def ventana(t_desde, t_hasta):
    # Tareas largas y fotogramas lentos entre dos instantes de la página
    largas = js(f"__largas.filter(([s, d]) => s + d >= {t_desde} && s <= {t_hasta}).map(([s, d]) => Math.round(d))") or []
    fr = js(f"(() => {{ const f = __frames.filter(t => t >= {t_desde} && t <= {t_hasta}); const d = f.slice(1).map((t, i) => t - f[i]); return d; }})()") or []
    return largas, fr

PERFIL = os.environ.get('PERFIL') and MOTOR == 'chromium'
# TRAZA=1 (Chromium): cuánto se va en cada fase del navegador (estilos, diseño, pintado, JS) durante cada medida
TRAZA = os.environ.get('TRAZA') and MOTOR == 'chromium'
def perfil_empieza():
    if TRAZA: navegador.start_tracing(page=page, categories=['devtools.timeline'])
    if PERFIL: cdp('Profiler.enable'); cdp('Profiler.setSamplingInterval', interval=200); cdp('Profiler.start')
def traza_termina(nombre):
    eventos = json.loads(navegador.stop_tracing())['traceEvents']
    # hilo principal de la página: el que tiene los eventos de diseño
    hilos = {}
    for e in eventos:
        if e.get('name') in ('Layout', 'UpdateLayoutTree'): hilos[(e['pid'], e['tid'])] = hilos.get((e['pid'], e['tid']), 0) + 1
    if not hilos: return
    principal = max(hilos, key=hilos.get)
    fases = {}
    for e in eventos:
        if (e.get('pid'), e.get('tid')) != principal or e.get('ph') != 'X' or 'dur' not in e: continue
        n = e['name']
        if n in ('UpdateLayoutTree', 'Layout', 'Paint', 'PrePaint', 'Layerize', 'FunctionCall', 'EventDispatch', 'TimerFire', 'FireAnimationFrame', 'ParseHTML', 'HitTest', 'Commit', 'RunTask'):
            fases[n] = fases.get(n, 0) + e['dur']
    log(f"    traza {nombre}: " + ', '.join(f"{k} {v/1000:.0f}ms" for k, v in sorted(fases.items(), key=lambda kv: -kv[1])))
def perfil_termina(nombre):
    if TRAZA: traza_termina(nombre)
    if not PERFIL: return
    p = cdp('Profiler.stop')['profile']
    nodos = {n['id']: n for n in p['nodes']}
    dt = {}
    for i, sid in enumerate(p['samples']):
        dt[sid] = dt.get(sid, 0) + (p['timeDeltas'][i] if i < len(p['timeDeltas']) else 0)
    propio = {}
    for nid, t in dt.items():
        f = nodos[nid]['callFrame']; clave = f"{f['functionName'] or '(anónima)'} {f['url'].split('/')[-1].split('?')[0]}:{f['lineNumber']+1}"
        propio[clave] = propio.get(clave, 0) + t
    # tiempo total (incluye lo que llama): se suma a cada antecesor
    padre = {}
    for n in p['nodes']:
        for c in n.get('children', []): padre[c] = n['id']
    total = {}
    for nid, t in dt.items():
        vistos = set(); x = nid
        while x is not None:
            f = nodos[x]['callFrame']; clave = f"{f['functionName'] or '(anónima)'} {f['url'].split('/')[-1].split('?')[0]}:{f['lineNumber']+1}"
            if clave not in vistos and f['url']: total[clave] = total.get(clave, 0) + t; vistos.add(clave)
            x = padre.get(x)
    top = lambda d: ', '.join(f"{k} {v/1000:.0f}ms" for k, v in sorted(d.items(), key=lambda kv: -kv[1])[:7] if not k.startswith(('(idle', '(program', '(root', '(garbage')))
    log(f"    perfil {nombre} · propio: {top(propio)}")
    log(f"    perfil {nombre} · total: {top(total)}")

def medir(nombre, accion, condicion, extra_ms=600):
    js("window.__t0 = 0; window.__respuesta = 0; window.__visto = 0")
    # Vigila desde antes del toque: primer fotograma en que se cumple la condición
    js(f"""(() => {{ const t1 = performance.now(); const mira = () => {{ let si = false; try {{ si = !!({condicion}); }} catch (e) {{}}
        if (si && __t0) return requestAnimationFrame(() => {{ __visto = performance.now(); }}); if (performance.now() - t1 > 8000) return; requestAnimationFrame(mira); }}; mira(); }})()""")
    perfil_empieza()
    accion()
    wait(extra_ms)
    perfil_termina(nombre)
    t0 = js('__t0'); resp = js('__respuesta'); fin = js('__visto') or -1
    largas, fr = ventana(t0, js('performance.now()'))
    r = {'respuesta': round(resp) if resp else None, 'hasta_visto': round(fin - t0) if fin > 0 and t0 else None,
         'tarea_larga_max': max(largas) if largas else 0, 'tareas_largas': len(largas),
         'frame_max': round(max(fr)) if fr else None, 'frames_>32ms': sum(1 for d in fr if d > 32)}
    R[nombre] = r
    log(f"  {nombre}: {r}")
    return r

visible = lambda sel: f"(() => {{ const e = document.querySelector('{sel}'); return e && e.getClientRects().length && !e.closest('.oculto'); }})()"

log(f'== Rendimiento {MOTOR} {ANCHO}x{ALTO} CPU÷{LENTO} · {len(gastos)} movimientos')
R['carga_inicial'] = {'listo_ms': round(js('__listo'))}
largas_carga = js("__largas.filter(([s]) => s < __listo + 500).map(([s, d]) => Math.round(d))") or []
R['carga_inicial'].update({'tareas_largas': len(largas_carga), 'tarea_larga_max': max(largas_carga) if largas_carga else 0})
log('  carga_inicial:', R['carga_inicial'])

RONDAS = int(os.environ.get('RONDAS', '3'))
TODAS = {}
def guardar_r():
    for k, v in list(R.items()):
        if k.startswith('carga'): continue
        TODAS.setdefault(k, []).append(v)
    for k in [k for k in R if not k.startswith('carga')]: del R[k]

def ronda():
    tap('.nav-item[data-seccion="gastos"]'); wait(800)
    tap('#selector-vista-gastos [data-vista="grupos"]'); wait(800)
    medir('abrir_formulario', lambda: tap('#btn-abrir-formulario'), "document.activeElement && document.activeElement.id === 'mf-campo-importe' && " + visible('#contenedor-formulario'), 500)
    teclear('23,5')
    medir('guardar', lambda: tap('#btn-guardar-gasto'), "document.getElementById('contenedor-formulario').classList.contains('oculto')", 1100)
    wait(400)
    for v in ['lista', 'calendario', 'meses', 'grupos']:
        medir(f'gastos_vista_{v}', lambda v=v: tap(f'#selector-vista-gastos [data-vista="{v}"]'), f"document.querySelector('#selector-vista-gastos [data-vista=\"{v}\"]').classList.contains('activo')", 500)
    medir('pestaña_resumen', lambda: tap('.nav-item[data-seccion="resumen"]'), visible('#seccion-resumen'), 600)
    medir('pestaña_gastos', lambda: tap('.nav-item[data-seccion="gastos"]'), visible('#seccion-gastos'), 600)
    medir('pestaña_ajustes', lambda: tap('.nav-item[data-seccion="ajustes"]'), visible('#seccion-ajustes'), 600)
    medir('pestaña_inversiones', lambda: tap('.nav-item[data-seccion="inversiones"]'), visible('#seccion-inversiones'), 600)
    tap('.nav-item[data-seccion="gastos"]'); wait(800)
    for nombre, dx, sec in [('deslizar_gastos_a_inversiones', -ANCHO * 0.6, 'inversiones'), ('deslizar_inversiones_a_gastos', ANCHO * 0.6, 'gastos'), ('deslizar_gastos_a_resumen', ANCHO * 0.6, 'resumen')]:
        t0 = js('performance.now()')
        perfil_empieza()
        swipe_xy(ANCHO * (0.75 if dx < 0 else 0.25), 130, dx, 0, pasos=20); wait(700)
        perfil_termina(nombre)
        largas, fr = ventana(t0, js('performance.now()'))
        ok = js(f"!document.getElementById('seccion-{sec}').classList.contains('oculto')")
        R[nombre] = {'cambia': ok, 'frame_max': round(max(fr)) if fr else None, 'frames_>32ms': sum(1 for d in fr if d > 32), 'fps_medio': round(1000 * len(fr) / max(1, sum(fr))) if fr else None,
                     'tarea_larga_max': max(largas) if largas else 0, 'tareas_largas': len(largas)}
        log(f"  {nombre}: {R[nombre]}")
    # Suelo: un cuadrado vacío animado con transform el mismo tiempo. Con la CPU ralentizada, el navegador ya pierde
    # fotogramas con esto solo; sirve para saber qué parte de los fotogramas lentos al deslizar es de la app.
    t0 = js('performance.now()')
    js("(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:40px;height:40px;z-index:9999;pointer-events:none'; document.body.appendChild(d); d.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(100px)' }], { duration: 650 }).onfinish = () => d.remove(); })()")
    wait(1050)
    largas, fr = ventana(t0, js('performance.now()'))
    R['suelo_animacion_vacia'] = {'frame_max': round(max(fr)) if fr else None, 'frames_>32ms': sum(1 for d in fr if d > 32), 'fps_medio': round(1000 * len(fr) / max(1, sum(fr))) if fr else None,
                                  'tarea_larga_max': max(largas) if largas else 0, 'tareas_largas': len(largas)}
    log(f"  suelo_animacion_vacia: {R['suelo_animacion_vacia']}")

R['carga_inicial']['dom'] = js("document.querySelectorAll('*').length")
log('  nodos en el DOM:', R['carga_inicial']['dom'])
for n in range(RONDAS):
    log(f'-- ronda {n + 1}')
    ronda(); guardar_r()
def mediana(xs):
    xs = sorted(x for x in xs if x is not None); return xs[len(xs) // 2] if xs else None
RES = {}
for k, lista in TODAS.items():
    RES[k] = {c: mediana([d.get(c) for d in lista]) for c in lista[0] if c != 'cambia'}
    if 'cambia' in lista[0]: RES[k]['cambia'] = all(d['cambia'] for d in lista)
R.update(RES)
log('== Resumen (mediana de las rondas):')
for k, v in RES.items(): log(f'  {k}: {v}')
R['_info'] = {'motor': MOTOR, 'cpu': LENTO, 'movimientos': len(gastos), 'longtask': not js('!!window.__sinLongtask')}
if os.environ.get('RENDIMIENTO_SALIDA'):
    json.dump(R, open(os.environ['RENDIMIENTO_SALIDA'], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
log('RESULTADO rendimiento', json.dumps(R, ensure_ascii=False))
