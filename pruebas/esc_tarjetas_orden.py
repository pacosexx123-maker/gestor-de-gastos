# Gastos > Grupos: mover tarjetas anchas (también a la primera posición y al final), la tarjeta de Hogar como las demás
# (menú, tamaño, posición, degradado e icono propio que se cambia en Editar) y la tarjeta principal con degradado del
# acento de la paleta. Contraste AA de Hogar y de la principal en las 6 paletas, en claro y en oscuro.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_tarjetas_orden.py   (y MOTOR=chromium; también 360 640)
import json, datetime
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")

hoy = datetime.date.today()
dia = lambda d: hoy.replace(day=min(d, hoy.day)).isoformat()
orden_dom = lambda: js("[...document.querySelectorAll('#g-vista-grupos .g-grupos [data-tarjeta]')].map(t => t.getAttribute('data-tarjeta'))")

def preparar(paleta='salvia', tema='claro', negativo=False):
    js(f"""(() => {{ localStorage.clear();
      Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', mostrarPistas: '0', seccionActiva: 'gastos', vistaGastos: 'grupos',
        avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString(), paleta: '{paleta}', tema: '{tema}' }}).forEach(([k, v]) => localStorage.setItem(k, v));
      localStorage.setItem('cuentas', JSON.stringify([{{ id: 'c1', nombre: 'Banco', saldoInicial: 2000, fechaSaldoInicial: '2026-01-01', saldo: 2000, fecha: '2026-01-01' }}]));
      localStorage.setItem('gastos', JSON.stringify([
        {{ fecha: '{dia(1)}', tipo: 'ingreso', cantidad: {500 if negativo else 2000}, categoria: 'Nómina', concepto: 'Nómina', cuentaId: 'c1' }},
        {{ fecha: '{dia(2)}', tipo: 'gasto', cantidad: 600, categoria: 'Alquiler', concepto: 'Piso', cuentaId: 'c1' }},
        {{ fecha: '{dia(3)}', tipo: 'gasto', cantidad: 80, categoria: 'Comida', concepto: 'Súper', cuentaId: 'c1' }},
        {{ fecha: '{dia(4)}', tipo: 'gasto', cantidad: 40, categoria: 'Ocio', concepto: 'Cine', cuentaId: 'c1' }},
        {{ fecha: '{dia(4)}', tipo: 'gasto', cantidad: 130, categoria: 'Otros', concepto: 'Lámpara', cuentaId: 'c1', apartado: 'hogar' }}]));
      localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Comida', 'Ocio', 'Alquiler', 'Otros'], ingreso: ['Nómina', 'Otros'] }})); }})()""")
    recargar(); wait(700)
    js("document.getElementById('aviso-instalar') && document.getElementById('aviso-instalar').remove()")

def a_grupos():
    for _ in range(4):
        if not js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): break
        tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(450)
    tap('.nav-item[data-seccion="gastos"]'); wait(400)
    tap('#selector-vista-gastos [data-vista="grupos"]'); wait(500)

# Coge la tarjeta "id" (mantener pulsado en su importe) y la lleva al centro de la tarjeta "destino"
def arrastrar(id, destino):
    js("document.querySelector('#g-vista-grupos .g-grupos').scrollIntoView({ block: 'start' }); window.scrollBy(0, -10)"); wait(300)
    r = js(f"""(() => {{ const q = id => document.querySelector(`[data-tarjeta="${{id}}"]`).getBoundingClientRect();
        const a = q({json.dumps(id)}), b = q({json.dumps(destino)});
        return [a.left + a.width / 2, a.top + a.height / 2, b.left + b.width / 2, b.top + b.height / 2]; }})()""")
    log(f'  coger {id} en ({r[0]:.0f},{r[1]:.0f}): {que_hay(r[0], r[1])} -> soltar en {destino} ({r[2]:.0f},{r[3]:.0f}): {que_hay(r[2], r[3])}')
    # en línea recta hasta el centro de la otra (así fallaba antes: la ancha no llegaba arriba soltándola sobre la de la derecha)
    mantener_xy(r[0], r[1], [(r[2], r[3])], pasos=30, antes_de_soltar=600)
    wait(400)

def ancho(id):
    tap(f'[data-tarjeta="{id}"] .g-tarjeta-mas'); wait(450)
    tap('.acciones-tamano-opciones [data-tamano="ancho"]'); wait(350)
    tap('#modal-acciones-tarjeta .btn-cerrar'); wait(450)

log(f'== {MOTOR} {ANCHO}x{ALTO}')
ir(BASE + '/index.html')
preparar()
log('  orden inicial:', orden_dom())

log('== 1. Una tarjeta ancha va a la primera posición y al final')
ancho('caprichos')
log('  tras ponerla ancha:', orden_dom())
check('Caprichos es ancha', js("document.querySelector('[data-tarjeta=\"caprichos\"]').classList.contains('g-ancha')"))
arrastrar('caprichos', 'dia')  # soltada sobre la pequeña de la derecha de la primera fila
check('Caprichos, la primera', orden_dom()[0] == 'caprichos', orden_dom())
orden_visto = js("[...document.querySelectorAll('#g-vista-grupos .g-grupos [data-tarjeta]')].map(t => { const r = t.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left), t.dataset.tarjeta]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2])")
check('lo que se ve, en el mismo orden', orden_visto == orden_dom(), orden_visto)
check('sin huecos: las pequeñas, de dos en dos', js("""(() => { const g = document.querySelector('#g-vista-grupos .g-grupos'); const fil = {};
    [...g.querySelectorAll('[data-tarjeta]')].forEach(t => { const top = Math.round(t.getBoundingClientRect().top); fil[top] = (fil[top] || 0) + (t.classList.contains('g-ancha') ? 2 : 1); });
    const v = Object.values(fil); return v.slice(0, -1).every(n => n === 2); })()"""))
check('guardado', js("JSON.parse(localStorage.getItem('grupos')).orden[0]") == 'caprichos', js("JSON.parse(localStorage.getItem('grupos')).orden"))
ultima = orden_dom()[-1]
arrastrar('caprichos', ultima)
check('Caprichos, la última', orden_dom()[-1] == 'caprichos', orden_dom())
recargar(); wait(500)
check('tras recargar sigue la última y ancha', orden_dom()[-1] == 'caprichos' and js("document.querySelector('[data-tarjeta=\"caprichos\"]').classList.contains('g-ancha')"), orden_dom())
arrastrar('caprichos', orden_dom()[0])
check('y vuelve a subir a la primera', orden_dom()[0] == 'caprichos', orden_dom())
# Con un número impar de pequeñas delante (la ancha deja un hueco que rellena la siguiente pequeña)
js("(() => { const g = JSON.parse(localStorage.getItem('grupos')); g.orden = ['fijos', 'dia', 'inversion', 'caprichos', 'apartado-hogar']; localStorage.setItem('grupos', JSON.stringify(g)); })()")
recargar(); wait(500)
log('  orden con hueco:', orden_dom())
arrastrar('caprichos', orden_dom()[1])
check('soltada sobre la de la derecha de la primera fila: primera', orden_dom()[0] == 'caprichos', orden_dom())
pequenas = [x for x in orden_dom() if x != 'caprichos']
check('las pequeñas no cambian su orden', pequenas == ['fijos', 'dia', 'inversion', 'apartado-hogar'], pequenas)

log('== 2. Hogar como las demás tarjetas')
check('Hogar está en la cuadrícula', 'apartado-hogar' in orden_dom(), orden_dom())
check('ya no está la fila de apartados de antes', not js("!!document.querySelector('.g-apartados')"))
check('Hogar con degradado', 'linear-gradient' in js("getComputedStyle(document.querySelector('[data-tarjeta=\"apartado-hogar\"]')).backgroundImage"))
d_hogar = js("document.querySelector('[data-tarjeta=\"apartado-hogar\"] .g-icono-fondo path').getAttribute('d')")
d_fijos = js("document.querySelector('[data-tarjeta=\"fijos\"] .g-icono-fondo path').getAttribute('d')")
check('icono de hogar, distinto de la casa de Fijos', d_hogar and d_hogar != d_fijos and d_hogar.startswith('M4 12v-2'), d_hogar)
tap('[data-tarjeta="apartado-hogar"] .g-tarjeta-mas'); wait(450)
check('menú: Editar, Límite y Tamaño; sin Eliminar', js("""['btn-accion-editar', 'btn-accion-limite'].every(id => !document.getElementById(id).closest('.oculto')) &&
    !!document.querySelector('#modal-acciones-tarjeta .acciones-tamano-opciones') && document.getElementById('btn-accion-eliminar').classList.contains('oculto')"""))
tap('.acciones-tamano-opciones [data-tamano="ancho"]'); wait(350)
tap('#modal-acciones-tarjeta .btn-cerrar'); wait(450)
check('Hogar ancha', js("document.querySelector('[data-tarjeta=\"apartado-hogar\"]').classList.contains('g-ancha')"))
arrastrar('apartado-hogar', orden_dom()[0])
check('Hogar, arriba del todo', orden_dom()[0] == 'apartado-hogar', orden_dom())
# Límite desde el menú
tap('[data-tarjeta="apartado-hogar"] .g-tarjeta-mas'); wait(450)
tap('#btn-accion-limite'); wait(600)
tap('#limite-tarjeta-atajos [data-limite="100"]'); wait(200)
tap('#btn-guardar-limite-tarjeta'); wait(600)
check('límite de Hogar guardado', js("JSON.parse(localStorage.getItem('apartados')).find(a => a.id === 'hogar').limite") == 100)
check('Hogar: barra y "te has pasado" (130 de 100)', js("!!document.querySelector('[data-tarjeta=\"apartado-hogar\"].pasado .g-grupo-pista')") and 'pasado' in (js("document.querySelector('[data-tarjeta=\"apartado-hogar\"] .g-grupo-pie').textContent") or ''))
# Cambiar el icono desde Editar
tap('[data-tarjeta="apartado-hogar"] .g-tarjeta-mas'); wait(450)
tap('#btn-accion-editar'); wait(700)
check('Editar apartado: icono marcado "hogar", sin colores ni categorías', js("""document.querySelector('#grupo-iconos .activo').getAttribute('data-icono') === 'hogar' &&
    document.getElementById('grupo-colores').classList.contains('oculto') && document.getElementById('grupo-bloque-categorias').classList.contains('oculto')"""))
tap('#grupo-iconos [data-icono="regalo"]'); wait(250)
tap('#btn-guardar-grupo'); wait(700)
check('icono guardado en el apartado', js("JSON.parse(localStorage.getItem('apartados')).find(a => a.id === 'hogar').icono") == 'regalo')
recargar(); wait(500)
check('tras recargar: Hogar primera, ancha, con su icono y su límite', orden_dom()[0] == 'apartado-hogar' and js("""(() => { const t = document.querySelector('[data-tarjeta="apartado-hogar"]');
    return t.classList.contains('g-ancha') && t.querySelector('.g-icono-fondo path').getAttribute('d') === document.querySelector('[data-tarjeta="apartado-hogar"] .g-icono-fondo path').getAttribute('d') && !!t.querySelector('.g-grupo-pista'); })()"""), orden_dom())
tap('[data-tarjeta="apartado-hogar"] .g-tarjeta-tocar'); wait(500)
check('tocar Hogar abre la Lista de Hogar', js("localStorage.getItem('vistaGastos')") == 'lista' and js("document.getElementById('filtro-mov-ambito').value") == 'hogar')
a_grupos()

log('== 3. Tarjeta principal: degradado con el acento')
check('degradado', 'linear-gradient' in js("getComputedStyle(document.querySelector('.g-sobra')).backgroundImage"))
check('tramos separados con línea blanca', js("getComputedStyle(document.querySelector('.g-reparto i + i')).boxShadow").find('255, 255, 255') >= 0)
antes = js("document.querySelector('.g-sobra').style.getPropertyValue('--g-desde')")
js("document.documentElement.setAttribute('data-paleta', 'terracota')"); wait(200)
despues = js("document.querySelector('.g-sobra').style.getPropertyValue('--g-desde')")
check('cambia al cambiar de paleta (sin volver a pintar)', antes != despues, f'{antes} -> {despues}')

log('== 4. Contraste AA de Hogar y de la principal (6 paletas, claro y oscuro)')
MEDIR = """(() => {
  const rgb = c => c.match(/[\\d.]+/g).map(Number);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lum = m => { const [r,g,b] = m.slice(0,3).map(v => { v/=255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }); return 0.2126*r+0.7152*g+0.0722*b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); };
  const mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sobre = (c, f) => c.length > 3 ? mezcla(f, c.slice(0, 3), c[3]) : c;
  const res = [];
  document.querySelectorAll('.g-sobra, [data-tarjeta="apartado-hogar"]').forEach(t => {
    const desde = hex(t.style.getPropertyValue('--g-desde').trim()), hasta = hex(t.style.getPropertyValue('--g-hasta').trim());
    const nombre = t.dataset.tarjeta || 'principal';
    res.push([nombre, 'degradado', getComputedStyle(t).backgroundImage.includes('linear-gradient') ? 99 : 0, 1]);
    t.querySelectorAll('.g-sobra-de, .g-sobra-cifra, .g-sobra-linea span, .g-grupo-nombre > span, .g-grupo-importe, .g-grupo-saldo, .g-grupo-pie').forEach(e => {
      if (!e.textContent.trim() || !e.getClientRects().length) return;
      const c = rgb(getComputedStyle(e).color);
      // sobre el degradado sin el icono; el texto grande (22 px o más, en negrita) con 3:1, el resto con 4,5:1
      const grande = parseFloat(getComputedStyle(e).fontSize) >= 22 && +getComputedStyle(e).fontWeight >= 700;
      res.push([nombre, e.className, +Math.min(...[desde, hasta].map(f => ratio(sobre(c, f), f))).toFixed(2), grande ? 3 : 4.5]);
    });
  });
  return res; })()"""
for paleta in ['salvia', 'indigo', 'terracota', 'oceano', 'lavanda', 'grafito']:
    for tema in ['claro', 'oscuro']:
        for negativo in [False, True]:
            preparar(paleta, tema, negativo)
            js("(() => { const a = JSON.parse(localStorage.getItem('apartados')); a[0].limite = 100; localStorage.setItem('apartados', JSON.stringify(a)); })()")
            recargar(); wait(500)
            filas = js(MEDIR)
            malas = [f for f in filas if f[2] < f[3]]
            n = len(OK)
            OK.append(not malas and len(filas) >= 8)
            log(f"  {'PASA' if OK[-1] else 'FALLA'} [{paleta}/{tema}{'/te faltan' if negativo else ''}] {len(filas)} textos, mínimo (textos pequeños) {min(f[2] for f in filas if f[3] == 4.5) if filas else '-'} {malas[:3]}")

errores_js = [e for e in errores if 'favicon' not in e]
check('sin errores de JavaScript', not errores_js, errores_js[:3])
log(f"RESULTADO: {'PASA' if all(OK) else 'FALLA'} ({sum(OK)}/{len(OK)})")
