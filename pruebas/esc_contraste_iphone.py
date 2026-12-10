# Contraste AA de lo nuevo de iPhone en las 6 paletas, en claro y en oscuro: importe con el teclado del móvil
# (cifra, placeholder y €), opción "Teclado para el importe", importe del traspaso y los avisos de iPhone.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_contraste_iphone.py
import json
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond))
    if not cond: log(f"  FALLA {nombre} {extra}")
FN = """(pares) => { const rgba = c => { const m = c.match(/[\\d.]+/g).map(Number); return c.startsWith('color(') ? m.map((v, i) => i < 3 ? v * 255 : v) : m; };
 const lum = m => { const [r,g,b] = m.slice(0,3).map(v => { v/=255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }); return 0.2126*r+0.7152*g+0.0722*b; };
 const fondo = el => { let e = el; while (e) { const c = getComputedStyle(e).backgroundColor; const m = rgba(c); if (m.length < 4 || m[3] > 0.5) return m; e = e.parentElement; } return [255,255,255]; };
 return pares.map(([s, min, prop]) => { const el = document.querySelector(s); if (!el || !el.getClientRects().length) return [s, null, min];
   const cs = getComputedStyle(el); const c = prop === 'placeholder' ? rgba(getComputedStyle(el, '::placeholder').color) : rgba(cs.color);
   const a = lum(c), b = lum(fondo(el)); return [s, +((Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)).toFixed(2), min]; }); }"""
def medir(pares, donde):
    for s, r, minimo in js(f"({FN})({json.dumps(pares)})"):
        check(f'{donde} {s}', r is not None and r >= minimo, f'{r} (mín {minimo})')

FORM_VACIO = [['#mf-campo-importe', 3, 'placeholder'], ['#mf-importe .mf-euro', 3]]
FORM = [['#mf-campo-importe', 4.5], ['#btn-guardar-gasto', 4.5]]
TECLADO_APP = [['#mf-teclado [data-tecla="1"]', 4.5]]
TRASPASO = [['#tr-campo-importe', 4.5], ['#tr-importe .mf-euro', 3]]
AJUSTES = [['[data-grupo="tecladoImporte"] [data-valor="movil"]', 4.5], ['[data-grupo="tecladoImporte"] [data-valor="app"]', 4.5]]
COPIA = [['#aviso-iphone-copias', 4.5]]
INSTALAR = [['.aviso-instalar-texto b', 4.5], ['.aviso-instalar-texto > span', 4.5], ['#aviso-instalar-cerrar', 4.5]]

ir(BASE + '/index.html')
for paleta in ['salvia', 'indigo', 'terracota', 'oceano', 'lavanda', 'grafito']:
    for tema in ['claro', 'oscuro']:
        js(f"""(() => {{ localStorage.clear(); Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', mostrarPistas: '0', seccionActiva: 'gastos',
            ultimaCopia: new Date().toISOString(), paleta: '{paleta}', tema: '{tema}' }}).forEach(([k, v]) => localStorage.setItem(k, v));
            localStorage.setItem('cuentas', JSON.stringify([{{ id: 'c1', nombre: 'Banco', saldoInicial: 100, fechaSaldoInicial: '2026-01-01' }}, {{ id: 'c2', nombre: 'Ahorro', saldoInicial: 0, fechaSaldoInicial: '2026-01-01' }}])); }})()""")
        recargar(); wait(3000)
        donde = f'[{paleta}/{tema}]'
        n0 = len(OK)
        if MOTOR == 'webkit': medir(INSTALAR, donde)
        js("document.getElementById('aviso-instalar') && document.getElementById('aviso-instalar').remove()")
        js("document.getElementById('btn-abrir-formulario').click()"); wait(600)
        medir(FORM_VACIO, donde)
        js("(() => { const c = document.getElementById('mf-campo-importe'); c.value = '1234'; c.dispatchEvent(new Event('input', { bubbles: true })); })()"); wait(400)  # Guardar cambia de color con una transición
        medir(FORM, donde)
        js("document.querySelector('.mf-tipo [data-tipo=\"ingreso\"]').click()"); wait(200)
        medir([['#mf-campo-importe', 4.5]], donde + ' ingreso')
        js("window.__confirmar = true; document.getElementById('btn-cerrar-formulario').click()"); wait(500)
        js("document.querySelector('.nav-item[data-seccion=\"resumen\"]').click()"); wait(600)
        js("document.getElementById('btn-traspasar-cuentas').click()"); wait(500)
        js("(() => { const c = document.getElementById('tr-campo-importe'); c.value = '50'; c.dispatchEvent(new Event('input', { bubbles: true })); })()"); wait(200)
        medir(TRASPASO, donde)
        js("document.querySelector('#modal-traspaso .btn-cerrar').click()"); wait(500)
        js("document.querySelector('.nav-item[data-seccion=\"ajustes\"]').click()"); wait(400)
        js("document.querySelector('.ajustes-menu-fila[data-apartado=\"apariencia\"]').click()"); wait(400)
        medir(AJUSTES, donde)
        js("document.querySelector('[data-grupo=\"tecladoImporte\"] [data-valor=\"app\"]').click()"); wait(200)
        medir(AJUSTES, donde + ' (app)')
        js("document.querySelector('.nav-item[data-seccion=\"gastos\"]').click()"); wait(400)
        js("document.getElementById('btn-abrir-formulario').click()"); wait(600)
        medir(TECLADO_APP, donde)
        js("window.__confirmar = true; document.getElementById('btn-cerrar-formulario').click()"); wait(500)
        if MOTOR == 'webkit':
            js("document.querySelector('.nav-item[data-seccion=\"ajustes\"]').click()"); wait(400)
            js("document.querySelector('.ajustes-menu-fila[data-apartado=\"copia\"]').click()"); wait(400)
            medir(COPIA, donde)
        log(f'  {donde}: {sum(OK[n0:])}/{len(OK) - n0}')
check('sin errores de consola', not errores, errores)
log(f"RESULTADO esc_contraste_iphone {MOTOR}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
