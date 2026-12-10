"""Móvil emulado con Playwright, en WebKit (motor de Safari, iPhone/iPad) o en Chromium (Chrome de Android).
Mismo uso y mismas funciones que movil.py, para que los escenarios valgan en los dos motores:
    MOTOR=webkit   python movil_pw.py 390 844 escenario.py [modo]     (iPhone 14)
    MOTOR=webkit   python movil_pw.py 820 1180 escenario.py           (iPad)
    MOTOR=chromium python movil_pw.py 390 844 escenario.py            (Android, con el Chrome instalado)
El escenario usa: tap(sel), tap_xy(x,y), swipe(sel, dx), js(expr), wait(ms), log(...), recargar(), ir(url),
escribir(sel, texto), teclear(texto), borrar(n), capas(), foto(nombre), que_hay(x,y), MOTOR, page.

Los toques son reales (touchscreen.tap: touchstart/touchend y el clic que genera el navegador) y antes de cada uno
se comprueba qué elemento hay en ese punto. Deslizar: en Chromium con toques reales por CDP; en WebKit, Playwright
no puede mover un dedo, así que se lanzan touchstart/touchmove/touchend sobre el elemento que hay en ese punto.
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright

ANCHO, ALTO = int(sys.argv[1]), int(sys.argv[2])
ESCENARIO = sys.argv[3]
MOTOR = os.environ.get('MOTOR', 'webkit')
S = os.path.dirname(os.path.abspath(__file__))
BASE = os.environ.get('APP_URL', 'http://127.0.0.1:8766')
perfil = None  # cada ejecución empieza con un navegador limpio (como un dispositivo nuevo)

consola, errores, red = [], [], []
salida = []

def log(*a):
    t = ' '.join(str(x) for x in a); salida.append(t); print(t, flush=True)

INICIO = """
window.__clics = [];
const desc = el => el ? (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')) : 'nada';
window.__desc = desc;
document.addEventListener('click', e => window.__clics.push(desc(e.target)), true);
window.addEventListener('error', e => console.error('window.error', e.message, e.filename, e.lineno));
window.addEventListener('unhandledrejection', e => console.error('promesa sin capturar', String(e.reason && (e.reason.stack || e.reason))));
window.confirm = () => (window.__confirmar !== undefined ? window.__confirmar : true);
// Teclado del móvil simulado (en el emulador no sale): la parte visible encoge como en el móvil y avisa con 'resize'
(() => { const real = window.visualViewport; if (!real) return;
    const vv = new EventTarget();
    const prop = (k, f) => Object.defineProperty(vv, k, { get: f });
    prop('height', () => real.height - (window.__teclado || 0)); prop('width', () => real.width);
    prop('offsetTop', () => real.offsetTop); prop('offsetLeft', () => real.offsetLeft); prop('scale', () => real.scale);
    prop('pageTop', () => real.pageTop); prop('pageLeft', () => real.pageLeft);
    ['resize', 'scroll'].forEach(t => real.addEventListener(t, () => vv.dispatchEvent(new Event(t))));
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
    window.__ponerTeclado = alto => { window.__teclado = alto; vv.dispatchEvent(new Event('resize')); };
})();
"""

pw = sync_playwright().start()
if MOTOR == 'webkit':
    navegador = pw.webkit.launch()
    base = dict(pw.devices['iPad (gen 7)'] if ANCHO >= 700 else pw.devices['iPhone 14'])
else:
    navegador = pw.chromium.launch(channel='chrome')
    base = dict(pw.devices['Pixel 7'])
base.pop('default_browser_type', None)
base['viewport'] = {'width': ANCHO, 'height': ALTO}
base['screen'] = {'width': ANCHO, 'height': ALTO}
base.update(has_touch=True, is_mobile=True, locale='es-ES', accept_downloads=True)
contexto = navegador.new_context(**base)
contexto.add_init_script(INICIO)
page = contexto.new_page()
cdp_sesion = contexto.new_cdp_session(page) if MOTOR == 'chromium' else None

def al_consola(m):
    consola.append(f"{m.type}: {m.text}")
page.on('console', al_consola)
page.on('pageerror', lambda e: errores.append(f"EXCEPCIÓN: {e}"))
page.on('requestfailed', lambda r: errores.append(f"RED FALLÓ: {r.failure} {r.url}") if 'favicon' not in r.url else None)
page.on('dialog', lambda d: d.accept())

def wait(ms):
    page.wait_for_timeout(ms)

def js(expr):
    try:
        return page.evaluate(f"(async () => {{ return ({expr}); }})()")
    except Exception as e:
        try:  # sentencias sueltas (no una expresión)
            return page.evaluate(f"(async () => {{ {expr} }})()")
        except Exception:
            return 'ERROR JS: ' + str(e).split('\n')[0]

def cdp(metodo, **params):
    if cdp_sesion: return cdp_sesion.send(metodo, params)
    if metodo == 'Emulation.setEmulatedMedia':
        for f in params.get('features', []):
            if f['name'] == 'prefers-reduced-motion': page.emulate_media(reduced_motion=f['value'])
        return {}
    raise RuntimeError(f'{metodo}: no disponible en {MOTOR}')

def ir(url):
    page.goto(url); wait(2500)

def recargar():
    page.reload(); wait(2500)

def centro(sel):
    return js(f"""(() => {{ const el = document.querySelector({json.dumps(sel)}); if (!el) return null;
        el.scrollIntoView({{block: 'center', inline: 'nearest'}}); const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }})()""")

def que_hay(x, y):
    return js(f"window.__desc(document.elementFromPoint({x}, {y}))")

def tap_xy(x, y):
    js('window.__clics = []')
    page.touchscreen.tap(x, y)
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

def swipe_xy(x, y, dx, dy=0, pasos=8):
    if cdp_sesion:
        cdp_sesion.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}]})
        for i in range(1, pasos + 1):
            wait(16)
            cdp_sesion.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx * i / pasos, 'y': y + dy * i / pasos, 'id': 1}]})
        wait(30)
        cdp_sesion.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        js(f"""(() => {{ window.__dedo = document.elementFromPoint({x}, {y});
            const t = (x, y) => [{{ clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY, screenX: x, screenY: y, identifier: 1, target: window.__dedo }}];
            window.__toque = (tipo, x, y) => {{ const e = new TouchEvent(tipo, {{ bubbles: true, cancelable: true, composed: true }});
                const lista = tipo === 'touchend' ? [] : t(x, y);
                Object.defineProperty(e, 'touches', {{ value: lista }}); Object.defineProperty(e, 'targetTouches', {{ value: lista }});
                Object.defineProperty(e, 'changedTouches', {{ value: t(x, y) }}); window.__dedo.dispatchEvent(e); }};
            window.__toque('touchstart', {x}, {y}); }})()""")
        for i in range(1, pasos + 1):
            wait(16)
            js(f"window.__toque('touchmove', {x + dx * i / pasos}, {y + dy * i / pasos})")
        wait(30)
        js(f"window.__toque('touchend', {x + dx}, {y + dy})")
    wait(400)

# Mantener el dedo en (x, y) "espera" ms y luego llevarlo por los puntos de "ruta" (en pasos de 16 ms), y soltar.
# Con ruta vacía es mantener pulsado sin mover. Toques reales: CDP en Chromium, TouchEvent en WebKit.
def mantener_xy(x, y, ruta=(), espera=650, pasos=10, antes_de_soltar=150):
    puntos = []
    px, py = x, y
    for (nx, ny) in ruta:
        for i in range(1, pasos + 1): puntos.append((px + (nx - px) * i / pasos, py + (ny - py) * i / pasos))
        px, py = nx, ny
    if cdp_sesion:
        cdp_sesion.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y, 'id': 1}]})
        wait(espera)
        for (mx, my) in puntos:
            cdp_sesion.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': mx, 'y': my, 'id': 1}]}); wait(16)
        wait(antes_de_soltar)
        cdp_sesion.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        js(f"""(() => {{ window.__dedo = document.elementFromPoint({x}, {y});
            const t = (x, y) => [{{ clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY, screenX: x, screenY: y, identifier: 1, target: window.__dedo }}];
            window.__toque = (tipo, x, y) => {{ const e = new TouchEvent(tipo, {{ bubbles: true, cancelable: true, composed: true }});
                const lista = tipo === 'touchend' ? [] : t(x, y);
                Object.defineProperty(e, 'touches', {{ value: lista }}); Object.defineProperty(e, 'targetTouches', {{ value: lista }});
                Object.defineProperty(e, 'changedTouches', {{ value: t(x, y) }}); window.__dedo.dispatchEvent(e); }};
            window.__toque('touchstart', {x}, {y}); }})()""")
        wait(espera)
        for (mx, my) in puntos:
            js(f"window.__toque('touchmove', {mx}, {my})"); wait(16)
        wait(antes_de_soltar)
        js(f"window.__toque('touchend', {px}, {py})")
    wait(450)

def swipe(sel, dx, dy=0):
    c = centro(sel); wait(150)
    c = js(f"(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; }})()")
    swipe_xy(c[0], c[1], dx, dy)

def escribir(sel, texto):
    js(f"(() => {{ const el = document.querySelector({json.dumps(sel)}); el.focus(); el.value = ''; }})()")
    page.keyboard.insert_text(texto); wait(200)

# Teclea en el campo que tiene el foco, tecla a tecla (como el teclado del móvil)
def teclear(texto):
    for ch in texto:
        page.keyboard.type(ch); wait(40)
    wait(150)

def borrar(n=1):
    for _ in range(n):
        page.keyboard.press('Backspace'); wait(40)
    wait(150)

def capas():
    return js("""(() => {
        const W = innerWidth, H = innerHeight, res = [];
        document.querySelectorAll('body *').forEach(el => {
            const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none') return;
            const r = el.getBoundingClientRect();
            if (r.width >= W * 0.9 && r.height >= H * 0.6 && r.top < H && r.bottom > 0 && (+cs.opacity < 0.05 || ['INPUT', 'SELECT'].includes(el.tagName)))
                res.push(__desc(el) + ` ${Math.round(r.width)}x${Math.round(r.height)} op=${cs.opacity} pos=${cs.position} z=${cs.zIndex}`);
        });
        const cuenta = {};
        for (let y = 60; y < H - 100; y += 60) for (let x = 30; x < W; x += 80) { const d = __desc(document.elementFromPoint(x, y)); if (/input/.test(d)) cuenta[d] = (cuenta[d] || 0) + 1; }
        return { capas: res, toquesEnInputs: cuenta };
    })()""")

def foto(nombre):
    page.screenshot(path=os.path.join(S, nombre))

def errores_nuevos(marca):
    return errores[marca:]

# Teclado del móvil abierto (simulado: en el emulador no sale uno de verdad). 0 = cerrado.
def simular_teclado(alto_teclado):
    js(f"window.__ponerTeclado({alto_teclado})"); wait(250)

g = dict(globals())
try:
    exec(open(ESCENARIO, encoding='utf-8').read(), g)
except Exception:
    import traceback; log('FALLO DEL ESCENARIO', traceback.format_exc())
finally:
    log(f'--- CONSOLA (errores/avisos) [{MOTOR} {ANCHO}x{ALTO}] ---')
    for c in consola:
        if c.startswith(('error', 'warning', 'assert')): log(' ', c[:400])
    log('--- EXCEPCIONES Y LOG ---')
    for e in errores: log(' ', e[:400])
    try: navegador.close()
    except Exception: pass
    pw.stop()
