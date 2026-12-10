# Pestaña Inversiones (inversiones-vista.js), con toques reales:
#  1. Reparto en bloques con 1, 3, 4 (igualados y con uno grande) y 7 activos y con un nombre muy largo: como mucho 4
#     bloques, "Otros (n)" cuando hace falta, ningún texto cortado (solo el nombre puede acabar en "…"), nada se sale
#     del bloque ni se solapa.
#  2. Tocar un bloque lleva a su fila de la lista (a la vista y destacada); tocar "Otros" abre su lista y desde ella
#     se llega a cada activo.
#  3. Selector de la gráfica 3M · 6M · 1A · Todo; la gráfica no tiene áreas con borde y termina en el punto de hoy.
#  4. El ojo oculta los importes en toda la pestaña y los vuelve a mostrar.
#  5. "Asignar" del aviso de inversiones sin cuenta abre su ventana.
#  6. Contraste AA en las 6 paletas, en claro y en oscuro (CONTRASTE=0 para solo salvia).
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_inversiones.py   (y MOTOR=chromium; también 360 640)
import json, re
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond))
    if not cond or os.environ.get('DETALLE'): log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
exec(open(os.path.join(S, 'datos_inversiones.py'), encoding='utf-8').read())
marca = len(errores)

BLOQUES = """[...document.querySelectorAll('.inv-bloque')].map(b => {
    const caja = b.getBoundingClientRect(), est = getComputedStyle(b);
    const textos = [...b.querySelectorAll('.inv-bloque-nombre, .inv-bloque-pct, .inv-bloque-valor, .inv-bloque-cambio')].filter(e => e.getClientRects().length);
    const rects = textos.map(e => { const r = document.createRange(); r.selectNodeContents(e); const q = r.getBoundingClientRect(), p = e.getBoundingClientRect();
        return { cls: e.className, l: Math.max(q.left, p.left), r: Math.min(q.right, p.right), t: Math.max(q.top, p.top), b: Math.min(q.bottom, p.bottom) }; });
    const fuera = textos.filter(e => { const r = e.getBoundingClientRect();
        return r.right > caja.right - parseFloat(est.paddingRight) + 1 || r.bottom > caja.bottom - parseFloat(est.paddingBottom) + 1 || r.left < caja.left + parseFloat(est.paddingLeft) - 1 || r.top < caja.top + parseFloat(est.paddingTop) - 1; }).map(e => e.className);
    const cortados = textos.filter(e => !e.classList.contains('inv-bloque-nombre') && e.scrollWidth > e.clientWidth + 0.5).map(e => e.className);
    const nombre = b.querySelector('.inv-bloque-nombre');
    const solapes = [];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], c = rects[j];
        if (a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5) solapes.push(a.cls + '/' + c.cls);
    }
    return { nombre: nombre.textContent, tam: (b.className.match(/tam-\\w+/) || [''])[0], w: Math.round(caja.width), h: Math.round(caja.height),
        visibles: textos.map(e => e.className.replace('inv-bloque-', '')), fuera, cortados, solapes,
        nombreVisible: nombre.clientWidth >= Math.min(nombre.scrollWidth, 30), ancho: b.clientWidth };
})"""

log('== 1. Bloques')
casos = [('1 activo', 1, False, None), ('3 activos y nombre largo', 3, True, None), ('4 activos igualados', 4, False, [100, 90, 80, 70]),
         ('4 activos, uno grande', 4, False, None), ('7 activos', 7, False, None), ('7 activos y nombre largo', 7, True, None)]
for nombre, n, largo, ap in casos:
    poner_inversiones(n, nombre_largo=largo, aportes=ap)
    wait(300)
    b = js(BLOQUES)
    check(f'{nombre}: entre 1 y 4 bloques', 1 <= len(b) <= 4, len(b))
    for x in b:
        check(f'{nombre}: "{x["nombre"][:20]}" ({x["tam"]} {x["w"]}x{x["h"]}) sin texto cortado, fuera ni solapado',
              not x['fuera'] and not x['cortados'] and not x['solapes'] and x['nombreVisible'], json.dumps(x, ensure_ascii=False))
        check(f'{nombre}: "{x["nombre"][:20]}" muestra lo de su tamaño', x['tam'] in ('tam-grande', 'tam-mediano', 'tam-pequeno') and
              {'tam-grande': {'nombre', 'pct', 'valor'}, 'tam-mediano': {'nombre', 'pct', 'valor'}, 'tam-pequeno': {'nombre', 'pct'}}[x['tam']] <= set(x['visibles']), x['visibles'])
    if n == 7: check(f'{nombre}: sale "Otros"', any(x['nombre'].startswith('Otros (') for x in b), [x['nombre'] for x in b])
    if n == 1: check('1 activo: un bloque grande al 100 %', b[0]['tam'] == 'tam-grande' and '100' in js("document.querySelector('.inv-bloque-pct').textContent"))
    filas = js("document.querySelectorAll('#lista-activos [data-fila-clave]').length")
    check(f'{nombre}: la lista tiene todos los activos', filas == n, filas)

log('== 2. Tocar los bloques')
poner_inversiones(7, sin_cuenta=2)
wait(300)
clave = 'ES0000000012'
tap(f'.inv-bloque[data-ir="{clave}"]'); wait(900)
en_vista = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }})()")
check('bloque → su fila a la vista y destacada', en_vista(f'[data-fila-clave="{clave}"]') and js(f"document.querySelector('[data-fila-clave=\"{clave}\"]').classList.contains('destacada')"))
check('la lista de Otros empieza cerrada', js("document.getElementById('inv-otros-lista').classList.contains('oculto')"))
tap('.inv-bloque[data-otros]'); wait(400)
check('tocar "Otros" abre su lista', not js("document.getElementById('inv-otros-lista').classList.contains('oculto')") and js("document.querySelector('[data-otros]').getAttribute('aria-expanded')") == 'true')
n_otros = js("document.querySelectorAll('#inv-otros-lista [data-ir]').length")
check('la lista de Otros tiene los activos agrupados', n_otros and js("document.querySelector('[data-otros] .inv-bloque-nombre').textContent") == f'Otros ({n_otros})', n_otros)
ultimo = js("[...document.querySelectorAll('#inv-otros-lista [data-ir]')].pop().getAttribute('data-ir')")
tap(f'#inv-otros-lista [data-ir="{ultimo}"]'); wait(900)
check('desde Otros → la fila del activo', en_vista(f'[data-fila-clave="{ultimo}"]') and js(f"document.querySelector('[data-fila-clave=\"{ultimo}\"]').classList.contains('destacada')"))

log('== 3. Gráfica')
ejes = lambda: js("document.querySelector('.inv-evo-ejes small').textContent")
check('empieza en "Todo"', js("document.querySelector('#inv-evo-rangos .activo').getAttribute('data-rango')") == 'todo')
todo = ejes()
fechas = {}
for r in ['3m', '6m', '1a', 'todo']:
    tap(f'#inv-evo-rangos [data-rango="{r}"]'); wait(300)
    fechas[r] = ejes()
    check(f'selector {r}: marcado y dibujado', js(f"document.querySelector('#inv-evo-rangos [data-rango=\"{r}\"]').classList.contains('activo')") and js("!!document.querySelector('.inv-evo-valor')"))
check('cada rango empieza en otra fecha y "Todo" vuelve al principio', len({fechas['3m'], fechas['6m'], fechas['todo']}) == 3 and fechas['todo'] == todo, fechas)
estilo = js("""(() => { const area = document.querySelector('.inv-evo-area'), svg = document.querySelector('.inv-evo-svg');
    const p = document.querySelector('.inv-evo-punto'), linea = document.querySelector('.inv-evo-valor');
    const fin = linea.getPointAtLength(linea.getTotalLength());
    return { borde: getComputedStyle(area).stroke, heroBorde: getComputedStyle(document.querySelector('.inv-hero-area')).stroke,
        ancho: svg.getBoundingClientRect().width, caja: svg.parentElement.clientWidth,
        punto: Math.hypot(fin.x - p.cx.baseVal.value, fin.y - p.cy.baseVal.value) }; })()""")
check('las áreas no tienen borde, la gráfica ocupa todo el ancho y termina en el punto', estilo['borde'] == 'none' and estilo['heroBorde'] == 'none' and abs(estilo['ancho'] - estilo['caja']) < 1 and estilo['punto'] < 0.5, estilo)
check('mini gráfica de la tarjeta principal al ancho', abs(js("document.querySelector('.inv-hero-svg').getBoundingClientRect().width") - js("document.getElementById('inv-hero-grafica').clientWidth")) < 1)
check('aportaciones: 12 meses y la racha', js("document.querySelectorAll('.inv-meses li').length") == 12 and 'meses seguidos' in js("document.getElementById('inv-racha').textContent"), js("document.getElementById('inv-racha').textContent"))

log('== 4. El ojo')
IMPORTES = "['#inv-valor-total', '#inv-hero-ganancia', '#inv-hero-aportado', '.inv-bloque-valor', '#lista-activos .inv-fila-valor b', '#lista-activos .inv-fila-texto small', '#inv-ultima', '.inv-otros-valor'].map(s => document.querySelector(s).textContent)"
tap('.inv-hero .btn-discreto'); wait(700)
ocultos = js(IMPORTES)
check('con el ojo: todos los importes ocultos', all('••••' in t for t in ocultos), ocultos)
check('con el ojo: ningún importe en cifras', not any(re.search(r'\d[\d.]*,\d\d\s*€', t) for t in ocultos), ocultos)
check('el ojo marcado', js("document.querySelector('.inv-hero .btn-discreto').getAttribute('aria-pressed')") == 'true')
tap('.inv-hero .btn-discreto'); wait(700)
check('sin el ojo: los importes se ven', all('••••' not in t for t in js(IMPORTES)), js(IMPORTES))

log('== 5. Asignar')
check('aviso: 2 inversiones sin cuenta', '2 inversiones sin cuenta' in js("document.getElementById('inv-sin-cuenta').innerText"))
alto = js("document.getElementById('btn-asignar-cuentas').getBoundingClientRect().height")
check('la píldora mide al menos 44 px de alto', alto >= 44, alto)
tap('#btn-asignar-cuentas'); wait(700)
check('Asignar abre la ventana', not js("document.getElementById('modal-sin-cuenta').classList.contains('oculto')"))

log('== 6. Contraste')
CONTRASTE = """(() => {
  const rgb = t => { const m = (t.match(/[\\d.]+/g) || []).map(Number); const f = t.startsWith('color(') ? 255 : 1; return m.length >= 3 ? [m[0] * f, m[1] * f, m[2] * f, m.length > 3 ? m[3] : 1] : null; };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const sobre = (c, f) => { const a = c[3] === undefined ? 1 : c[3]; return [0, 1, 2].map(i => c[i] * a + f[i] * (1 - a)); };
  // Fondos posibles detrás de un elemento: los colores sólidos de sus antepasados o los dos extremos del degradado
  // (lo más claro, con el círculo decorativo encima)
  const fondos = el => {
    const capas = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const desde = cs.getPropertyValue('--g-desde').trim();
      if (e.hasAttribute('data-color-var') && desde) {
        const b = parseFloat(e.getAttribute('data-burbuja')) || 0;
        const base = [sobre([255, 255, 255, b], hex(desde)), hex(cs.getPropertyValue('--g-hasta').trim())];
        return base.map(f => capas.reduceRight((acc, c) => sobre(c, acc), f));
      }
      const bg = rgb(cs.backgroundColor);
      if (bg && bg[3] > 0) { capas.push(bg); if (bg[3] >= 1) break; }
    }
    let f = [255, 255, 255];
    if (!capas.length || capas[capas.length - 1][3] < 1) { const b = rgb(getComputedStyle(document.body).backgroundColor); if (b) f = b; }
    return [capas.reduceRight((acc, c) => sobre(c, acc), f)];
  };
  const malos = [];
  const sel = '#seccion-inversiones .inv-hero *, #seccion-inversiones .inv-tarjeta *, #inv-sin-cuenta *';
  document.querySelectorAll(sel).forEach(el => {
    const texto = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!texto || !el.getClientRects().length || el.closest('.oculto')) return;
    const cs = getComputedStyle(el); const c = rgb(cs.color);
    const grande = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && parseInt(cs.fontWeight) >= 700);
    fondos(el).forEach(f => { const r = ratio(sobre(c, f), f); if (r < (grande ? 3 : 4.5)) malos.push(`${el.className || el.tagName}: ${r.toFixed(2)} «${el.textContent.trim().slice(0, 20)}»`); });
  });
  // Gráficos (3:1): líneas, círculos de los meses y cuadrados de color
  const tarjeta = rgb(getComputedStyle(document.querySelector('.inv-tarjeta')).backgroundColor);
  [['.inv-evo-valor', 'stroke'], ['.inv-evo-aportado', 'stroke'], ['.inv-meses li:not(.hecho) .inv-mes-punto', 'borderTopColor'], ['.inv-meses li.hecho .inv-mes-punto', 'backgroundColor']].forEach(([s, p]) => {
    const e = document.querySelector(s); if (!e) return; const r = ratio(rgb(getComputedStyle(e)[p]), tarjeta); if (r < 3) malos.push(`${s}: ${r.toFixed(2)}`); });
  return malos;
})()"""
paletas = ['salvia', 'indigo', 'terracota', 'oceano', 'lavanda', 'grafito'] if os.environ.get('CONTRASTE', '1') == '1' else ['salvia']
for paleta in paletas:
    for tema in ['claro', 'oscuro']:
        poner_inversiones(7, sin_cuenta=1, paleta=paleta, tema=tema)
        wait(300)
        tap('.inv-bloque[data-otros]'); wait(300)
        tap('#inv-evo-rangos [data-rango="6m"]'); wait(200)
        malos = js(CONTRASTE)
        check(f'contraste {paleta} {tema}', not malos, malos[:6])
        js("document.documentElement.classList.add('discreto')"); wait(100)
        malos = js(CONTRASTE)
        check(f'contraste {paleta} {tema} con el ojo', not malos, malos[:6])
        js("document.documentElement.classList.remove('discreto')")

check('sin errores de JavaScript', not errores[marca:] and not [c for c in consola if c.startswith('error')], (errores[marca:] + consola)[:5])
log(f"RESULTADO inversiones {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
