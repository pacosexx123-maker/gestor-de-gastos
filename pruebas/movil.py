"""Chrome emulando un móvil por CDP: toques reales (Input.dispatchTouchEvent), consola, red y service worker.
Uso: python movil.py ANCHO ALTO escenario.py
El escenario es código Python que usa: tap(sel), tap_xy(x,y), swipe(sel, dx), js(expr), wait(ms), log(...), seed(), recargar()
"""
import json, subprocess, sys, time, urllib.request, os, shutil, threading, itertools, tempfile

ANCHO, ALTO = int(sys.argv[1]), int(sys.argv[2])
ESCENARIO = sys.argv[3]
S = os.path.dirname(os.path.abspath(__file__))
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PUERTO = 9333 + (ANCHO % 50) + 60 * int(os.environ.get('MOVIL_ID', '0'))
BASE = 'http://127.0.0.1:8766'
perfil = os.path.join(tempfile.gettempdir(), f"gestor-perfil-movil-{ANCHO}-{os.environ.get('MOVIL_ID', '0')}")
shutil.rmtree(perfil, ignore_errors=True)
proc = subprocess.Popen([CHROME, '--headless=new', '--disable-gpu', f'--remote-debugging-port={PUERTO}', f'--user-data-dir={perfil}',
                         '--no-first-run', '--remote-allow-origins=*', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
import websocket
for _ in range(50):
    try:
        pestanas = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PUERTO}/json'))
        pagina = next(p for p in pestanas if p['type'] == 'page')
        break
    except Exception:
        time.sleep(0.2)
ws = websocket.create_connection(pagina['webSocketDebuggerUrl'], timeout=30)
ids = itertools.count(1)
eventos = []
consola, errores, red = [], [], []

def manejar(m):
    met = m.get('method')
    p = m.get('params', {})
    if met == 'Runtime.consoleAPICalled':
        texto = ' '.join(str(a.get('value', a.get('description', ''))) for a in p['args'])
        consola.append(f"{p['type']}: {texto}")
    elif met == 'Runtime.exceptionThrown':
        d = p['exceptionDetails']
        errores.append(f"EXCEPCIÓN: {d.get('exception', {}).get('description', d.get('text'))} @ {d.get('url', '')}:{d.get('lineNumber')}")
    elif met == 'Log.entryAdded':
        e = p['entry']
        if e['level'] in ('error', 'warning'): errores.append(f"LOG {e['level']}: {e['text']} {e.get('url', '')}")
    elif met == 'Network.responseReceived':
        r = p['response']
        red.append((r['url'], r['status'], r.get('fromServiceWorker'), r.get('fromDiskCache')))
    elif met == 'Network.loadingFailed':
        errores.append(f"RED FALLÓ: {p.get('errorText')} {p.get('requestId')}")

def cdp(metodo, **params):
    i = next(ids)
    ws.send(json.dumps({'id': i, 'method': metodo, 'params': params}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == i:
            if 'error' in m: raise RuntimeError(f'{metodo}: {m["error"]}')
            return m.get('result', {})
        manejar(m)

def bombear(segundos):
    fin = time.time() + segundos
    ws.settimeout(0.05)
    while time.time() < fin:
        try: manejar(json.loads(ws.recv()))
        except Exception: pass
    ws.settimeout(30)

def wait(ms): bombear(ms / 1000)

def js(expr):
    r = cdp('Runtime.evaluate', expression=expr, returnByValue=True, awaitPromise=True)
    if 'exceptionDetails' in r:
        return 'ERROR JS: ' + r['exceptionDetails'].get('exception', {}).get('description', r['exceptionDetails'].get('text'))
    return r['result'].get('value')

salida = []
def log(*a):
    t = ' '.join(str(x) for x in a); salida.append(t); print(t, flush=True)

for d in ('Runtime', 'Log', 'Network', 'Page'): cdp(f'{d}.enable')
cdp('Emulation.setDeviceMetricsOverride', width=ANCHO, height=ALTO, deviceScaleFactor=3, mobile=True)
cdp('Emulation.setTouchEmulationEnabled', enabled=True, maxTouchPoints=5)
cdp('Emulation.setEmitTouchEventsForMouse', enabled=True, configuration='mobile')
cdp('Emulation.setUserAgentOverride', userAgent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36')
# Cada clic que llega de verdad (tras el toque) se apunta: así se ve qué recibe el toque
cdp('Page.addScriptToEvaluateOnNewDocument', source="""
window.__clics = [];
const desc = el => el ? (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')) : 'nada';
window.__desc = desc;
document.addEventListener('click', e => window.__clics.push(desc(e.target)), true);
window.addEventListener('error', e => console.error('window.error', e.message, e.filename, e.lineno));
window.addEventListener('unhandledrejection', e => console.error('promesa sin capturar', String(e.reason && (e.reason.stack || e.reason))));
window.confirm = () => (window.__confirmar !== undefined ? window.__confirmar : true);
""")

def ir(url):
    cdp('Page.navigate', url=url); wait(2500)

def recargar():
    cdp('Page.reload', ignoreCache=False); wait(2500)

def centro(sel):
    return js(f"""(() => {{ const el = document.querySelector({json.dumps(sel)}); if (!el) return null;
        el.scrollIntoView({{block: 'center', inline: 'nearest'}}); const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }})()""")

def que_hay(x, y):
    return js(f"window.__desc(document.elementFromPoint({x}, {y}))")

def tap_xy(x, y):
    js('window.__clics = []')
    pt = [{'x': x, 'y': y, 'radiusX': 4, 'radiusY': 4, 'force': 1, 'id': 1}]
    cdp('Input.dispatchTouchEvent', type='touchStart', touchPoints=pt)
    wait(60)
    cdp('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])
    wait(350)
    return js('window.__clics.join(",")')

def tap(sel, esperado=None):
    c = centro(sel)
    if not c: log(f'  ✗ no existe {sel}'); return False
    wait(150)
    c = js(f"(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; }})()")
    encima = que_hay(c[0], c[1])
    llega = js(f"(() => {{ const el = document.querySelector({json.dumps(sel)}); const h = document.elementFromPoint({c[0]}, {c[1]}); return !!(el && h && (el === h || el.contains(h))); }})()")
    clics = tap_xy(c[0], c[1])
    log(f"  {'✓' if llega else '✗'} toque {sel} -> encima: {encima} | clic: {clics or '(ninguno)'}")
    return llega

def swipe(sel, dx, dy=0):
    c = centro(sel); wait(150)
    c = js(f"(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; }})()")
    x, y = c
    cdp('Input.dispatchTouchEvent', type='touchStart', touchPoints=[{'x': x, 'y': y, 'id': 1}])
    pasos = 8
    for i in range(1, pasos + 1):
        wait(16)
        cdp('Input.dispatchTouchEvent', type='touchMove', touchPoints=[{'x': x + dx * i / pasos, 'y': y + dy * i / pasos, 'id': 1}])
    wait(30)
    cdp('Input.dispatchTouchEvent', type='touchEnd', touchPoints=[])
    wait(400)

def escribir(sel, texto):
    js(f"(() => {{ const el = document.querySelector({json.dumps(sel)}); el.focus(); el.value = ''; }})()")
    cdp('Input.insertText', text=texto); wait(200)

# Teclea en el campo que tiene el foco, tecla a tecla (como el teclado del móvil)
def teclear(texto):
    for ch in texto:
        cdp('Input.insertText', text=ch); wait(40)
    wait(150)

def borrar(n=1):
    for _ in range(n):
        cdp('Input.dispatchKeyEvent', type='rawKeyDown', key='Backspace', code='Backspace', windowsVirtualKeyCode=8)
        cdp('Input.dispatchKeyEvent', type='keyUp', key='Backspace', code='Backspace', windowsVirtualKeyCode=8); wait(40)
    wait(150)

def capas():
    """Elementos que tapan casi toda la pantalla, se pueden tocar y no deberían estar encima."""
    return js("""(() => {
        const W = innerWidth, H = innerHeight, res = [];
        document.querySelectorAll('body *').forEach(el => {
            const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none') return;
            const r = el.getBoundingClientRect();
            if (r.width >= W * 0.9 && r.height >= H * 0.6 && r.top < H && r.bottom > 0 && (+cs.opacity < 0.05 || ['INPUT', 'SELECT'].includes(el.tagName)))
                res.push(__desc(el) + ` ${Math.round(r.width)}x${Math.round(r.height)} op=${cs.opacity} pos=${cs.position} z=${cs.zIndex}`);
        });
        // Rejilla de puntos: qué elemento recibe un toque en cada sitio
        const cuenta = {};
        for (let y = 60; y < H - 100; y += 60) for (let x = 30; x < W; x += 80) { const d = __desc(document.elementFromPoint(x, y)); if (/input/.test(d)) cuenta[d] = (cuenta[d] || 0) + 1; }
        return { capas: res, toquesEnInputs: cuenta };
    })()""")

def foto(nombre):
    import base64
    d = cdp('Page.captureScreenshot', format='png')['data']
    open(os.path.join(S, nombre), 'wb').write(base64.b64decode(d))

def errores_nuevos(marca):
    return errores[marca:]

g = dict(globals())
try:
    exec(open(ESCENARIO, encoding='utf-8').read(), g)
except Exception as e:
    import traceback; log('FALLO DEL ESCENARIO', traceback.format_exc())
finally:
    log('--- CONSOLA (errores/avisos) ---')
    for c in consola:
        if c.startswith(('error', 'warning', 'assert')): log(' ', c[:400])
    log('--- EXCEPCIONES Y LOG ---')
    for e in errores: log(' ', e[:400])
    ws.close(); proc.kill()
