# Contraste AA de la bienvenida, la configuración inicial, las burbujas, las pistas y la lista de tutoriales
import json
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond))
    if not cond: log(f"  FALLA {nombre} {extra}")
FN = """(pares) => { const rgba = c => { const m = c.match(/[\d.]+/g).map(Number); return c.startsWith('color(') ? m.map((v, i) => i < 3 ? v * 255 : v) : m; };
 const lum = m => { const [r,g,b] = m.slice(0,3).map(v => { v/=255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }); return 0.2126*r+0.7152*g+0.0722*b; };
 const fondo = el => { let e = el; while (e) { const c = getComputedStyle(e).backgroundColor; const m = rgba(c); if (m.length < 4 || m[3] > 0.5) return m; e = e.parentElement; } return [255,255,255]; };
 return pares.map(([s, min, prop]) => { const el = document.querySelector(s); if (!el || !el.getClientRects().length) return [s, null, min];
   const cs = getComputedStyle(el); const c = prop === 'placeholder' ? rgba(getComputedStyle(el, '::placeholder').color) : rgba(cs.color);
   const a = lum(c), b = lum(fondo(el)); return [s, +((Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)).toFixed(2), min]; }); }"""
def medir(pares, donde):
    for s, r, minimo in js(f"({FN})({json.dumps(pares)})"):
        check(f'{donde} {s}', r is not None and r >= minimo, f'{r} (mín {minimo})')
ir(BASE + '/index.html')
HOY = js("(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()")
js(f"""localStorage.clear(); localStorage.setItem('bienvenidaVista','1'); localStorage.setItem('ultimaCopia', new Date().toISOString()); localStorage.setItem('seccionActiva','ajustes');
localStorage.setItem('gastos', JSON.stringify([{{fecha:'{HOY}',tipo:'gasto',cantidad:10,categoria:'Comida',concepto:'x'}}])); localStorage.setItem('tutorialesVistos', JSON.stringify(['anadir']));""")
recargar()
BIEN = [['#pantalla-bienvenida h2', 4.5], ['#pantalla-bienvenida .bienvenida-diapositiva p', 4.5], ['#bienvenida-saltar', 4.5], ['#bienvenida-siguiente', 4.5],
        ['.ilus-etiqueta', 4.5], ['.ilus-cifra', 4.5]]
BIEN2 = [['.ilus-teclas i', 4.5], ['.ilus-pildora', 4.5]]
BIEN3 = [['.ilus-grupo b', 4.5]]
CONF = [['#config-paso', 4.5], ['#config-salir', 4.5], ['.config-pantalla:not(.oculto) h2', 4.5], ['.config-pantalla:not(.oculto) .config-intro', 4.5], ['.config-vacio', 4.5], ['#config-anadir-cuenta', 4.5], ['#config-saltar-paso', 4.5], ['#config-siguiente', 4.5]]
CONF2 = [['#config-pregunta-nomina', 4.5], ['#config-modo button b', 4.5], ['#config-modo button small', 4.5], ['#config-ejemplo-ciclo', 4.5]]
CONF3 = [['.config-grupo-texto b', 4.5], ['.config-grupo-texto small', 4.5], ['.config-limite span', 4.5], ['.config-limite input', 4.5, 'placeholder']]
CONF4 = [['.config-muestra-etiqueta', 4.5], ['.config-muestra-cifra', 4.5], ['.config-muestra-chip', 4.5], ['.config-muestra-boton', 4.5]]
GUIA = [['#guia-contador', 4.5], ['#guia-saltar', 4.5], ['#guia-titulo', 4.5], ['#guia-texto', 4.5], ['#guia-siguiente', 4.5]]
GUIA2 = [['#guia-atras', 4.5]]
LISTA = [['.tutorial-texto b', 4.5], ['.tutorial-texto small', 4.5], ['.tutorial-visto', 3], ['.tutoriales-ayuda', 4.5]]
PISTA = [['.pista-texto', 4.5], ['.pista-texto b', 4.5], ['#pista-ver', 4.5], ['#pista-cerrar', 3]]
total = 0
for paleta in ['salvia', 'indigo', 'terracota', 'oceano', 'lavanda', 'grafito']:
    for tema in ['claro', 'oscuro']:
        js(f"localStorage.setItem('paleta', '{paleta}'); localStorage.setItem('tema', '{tema}'); localStorage.removeItem('pistasVistas'); localStorage.setItem('seccionActiva', 'ajustes'); localStorage.setItem('vistaGastos', 'grupos');")
        recargar(); wait(300)
        donde = f'[{paleta}/{tema}]'
        n0 = len(OK)
        js("document.querySelector('[data-apartado=\"ayuda\"].ajustes-menu-fila').click()"); wait(300)
        medir(LISTA, donde)
        js("document.getElementById('btn-ver-bienvenida').click()"); wait(500)
        medir(BIEN, donde)
        js("document.getElementById('bienvenida-siguiente').click()"); wait(450); medir(BIEN2, donde)
        js("document.getElementById('bienvenida-siguiente').click()"); wait(450); medir(BIEN3, donde)
        js("document.getElementById('bienvenida-saltar').click()"); wait(400)
        js("document.getElementById('btn-repetir-configuracion').click()"); wait(500)
        medir(CONF, donde)
        js("document.getElementById('config-saltar-paso').click()"); wait(300)
        js("document.querySelector('#config-nomina [data-valor=\"si\"]').click()"); wait(200)
        medir(CONF2, donde)
        js("document.getElementById('config-saltar-paso').click()"); wait(300); medir(CONF3, donde)
        js("document.getElementById('config-saltar-paso').click()"); wait(300); medir(CONF4, donde)
        js("document.getElementById('config-salir').click()"); wait(400)
        js("document.querySelector('[data-tutorial=\"vistas\"]').click()"); wait(900)
        medir(GUIA, donde)
        js("document.getElementById('guia-siguiente').click()"); wait(700); medir(GUIA2, donde)
        js("document.getElementById('guia-saltar').click()"); wait(900)
        js("document.querySelector('.nav-item[data-seccion=\"gastos\"]').click()"); wait(400)
        js("document.querySelector('#selector-vista-gastos [data-vista=\"grupos\"]').click()"); wait(200)
        js("document.querySelector('#selector-vista-gastos [data-vista=\"lista\"]').click()"); wait(1200)
        medir(PISTA, donde)
        log(f'  {donde}: {sum(OK[n0:])}/{len(OK) - n0}')
check('sin errores de consola', not errores, errores)
log(f"RESULTADO esc_contraste_guia: {sum(OK)}/{len(OK)}")
