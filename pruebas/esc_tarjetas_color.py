# Gastos > Grupos: tarjetas de color (degradado e icono de fondo, iconos-grupo.js).
#  1. Contraste AA de los textos de las tarjetas en las 6 paletas, en claro y en oscuro, también con un grupo de color
#     muy claro (sobre lo más claro y lo más oscuro del degradado, sin el icono): 4,5:1 el nombre y los textos
#     pequeños, 3:1 el importe (texto grande). Degradado: el color un 5 % más claro (o tal cual) → oscurecido un 25 %.
#  2. El icono de fondo (75 % de la altura, de 72 a 130 px, abajo a la derecha) se ve al menos en un 75 % y no tapa el
#     importe, la barra ni el botón "⋯" (pequeñas, anchas, altas, con y sin límite, vacías).
#  3. Elegir un icono en Editar grupo (toques reales) y que se guarde; un grupo nuevo empieza con "otros".
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_tarjetas_color.py   (y MOTOR=chromium; también 360 640)
import json, datetime
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond))
    if not cond or os.environ.get('DETALLE'): log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")

hoy = datetime.date.today()
dia = lambda d: hoy.replace(day=min(d, hoy.day)).isoformat()

def preparar(paleta='salvia', tema='claro'):
    js(f"""(() => {{ localStorage.clear();
      Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', mostrarPistas: '0', seccionActiva: 'gastos', vistaGastos: 'grupos',
        avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString(), paleta: '{paleta}', tema: '{tema}' }}).forEach(([k, v]) => localStorage.setItem(k, v));
      localStorage.setItem('cuentas', JSON.stringify([
        {{ id: 'c1', nombre: 'Banco', saldoInicial: 2000, fechaSaldoInicial: '2026-01-01', saldo: 2000, fecha: '2026-01-01' }},
        {{ id: 'c3', nombre: 'Tarjeta restaurante', saldoInicial: 10, fechaSaldoInicial: '2026-01-01', saldo: 10, fecha: '2026-01-01', paraGastos: true, paraInversiones: false, uso: 'independiente' }}]));
      localStorage.setItem('gastos', JSON.stringify([
        {{ fecha: '{dia(1)}', tipo: 'ingreso', cantidad: 2000, categoria: 'Nómina', concepto: 'Nómina', cuentaId: 'c1' }},
        {{ fecha: '{dia(2)}', tipo: 'gasto', cantidad: 1234.56, categoria: 'Alquiler', concepto: 'Piso', cuentaId: 'c1' }},
        {{ fecha: '{dia(3)}', tipo: 'gasto', cantidad: 8880, categoria: 'Comida', concepto: 'Súper', cuentaId: 'c1' }},
        {{ fecha: '{dia(4)}', tipo: 'gasto', cantidad: 40, categoria: 'Ocio', concepto: 'Cine', cuentaId: 'c1' }},
        {{ fecha: '{dia(4)}', tipo: 'gasto', cantidad: 75, categoria: 'Mascotas', concepto: 'Pienso', cuentaId: 'c1' }},
        {{ fecha: '{dia(5)}', tipo: 'gasto', cantidad: 52, categoria: 'Comida', concepto: 'Menú', cuentaId: 'c3' }}]));
      localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Comida', 'Ocio', 'Alquiler', 'Mascotas', 'Otros'], ingreso: ['Nómina', 'Otros'] }})); }})()""")
    recargar(); wait(600)
    # Un grupo de color muy claro (de una copia), límites (uno pasado), una combinada pequeña y otra ancha, un grupo ancho
    js("""(() => { const g = JSON.parse(localStorage.getItem('grupos'));
      g.lista.push({ id: 'claro', nombre: 'Mascota y veterinario', color: '#f6eeb4', icono: 'mascota', limite: 50, limiteDesde: '', orden: g.lista.length });
      g.categorias['Mascotas'] = 'claro';
      g.lista.find(x => x.id === 'dia').limite = 200;
      g.lista.find(x => x.id === 'fijos').limite = 5000;
      const c = g.lista.find(x => x.cuenta); if (c) c.limite = 30;
      g.combinadas = [{ id: 'cb1', nombre: 'Gastos personales del mes', grupos: ['dia', 'caprichos'], limite: 300, limiteDesde: '' },
                      { id: 'cb2', nombre: 'Todo junto', grupos: ['claro', 'fijos'], limite: null, limiteDesde: '' }];
      g.anchas = ['cb2', 'fijos'];
      localStorage.setItem('grupos', JSON.stringify(g)); })()""")
    recargar(); wait(900)
    js("document.getElementById('aviso-instalar') && document.getElementById('aviso-instalar').remove()")

MEDIR = """(() => {
  const rgb = c => c.match(/[\\d.]+/g).map(Number);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lum = m => { const [r,g,b] = m.slice(0,3).map(v => { v/=255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }); return 0.2126*r+0.7152*g+0.0722*b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); };
  const mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sobre = (c, f) => c.length > 3 ? mezcla(f, c.slice(0, 3), c[3]) : c;
  const res = [];
  document.querySelectorAll('#g-vista-grupos .g-grupos .g-grupo').forEach(t => {
    const cs = getComputedStyle(t);
    const desde = hex(t.style.getPropertyValue('--g-desde').trim()), hasta = hex(t.style.getPropertyValue('--g-hasta').trim());
    res.push([t.dataset.tarjeta, 'degradado', cs.backgroundImage.includes('linear-gradient') ? 99 : 0, 1]);
    t.querySelectorAll('.g-grupo-nombre > span:last-child, .g-grupo-importe, .g-grupo-pie, .g-grupo-saldo, .g-comb-formula, .g-comb-desglose, .g-comb-estado').forEach(e => {
      if (!e.textContent.trim() || !e.getClientRects().length) return;
      const c = rgb(getComputedStyle(e).color);
      const peor = Math.min(...[desde, hasta].map(f => ratio(sobre(c, f), f)));
      const grande = parseFloat(getComputedStyle(e).fontSize) >= 22 && +getComputedStyle(e).fontWeight >= 700;
      res.push([t.dataset.tarjeta, e.className, +peor.toFixed(2), grande ? 3 : 4.5]);
    });
  });
  return res; })()"""

# Rectángulo del icono de fondo (lo que pinta: sus trazos, girados), recortado por la tarjeta, frente al importe (el
# texto), la barra y el botón "⋯"
TAPA = """(() => {
  const corta = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const res = [];
  document.querySelectorAll('#g-vista-grupos .g-grupos .g-grupo').forEach(t => {
    const tr = t.getBoundingClientRect();
    const p = t.querySelector('.g-icono-fondo path');
    if (!p) { res.push([t.dataset.tarjeta, 'sin icono', false]); return; }
    const r = p.getBoundingClientRect();
    const ic = { left: Math.max(r.left, tr.left), top: Math.max(r.top, tr.top), right: Math.min(r.right, tr.right), bottom: Math.min(r.bottom, tr.bottom) };
    const dentro = Math.max(0, ic.right - ic.left) * Math.max(0, ic.bottom - ic.top) / (r.width * r.height);
    const lado = t.querySelector('.g-icono-fondo').offsetWidth, alto = t.clientHeight;
    res.push([t.dataset.tarjeta, 'se ve el icono en un ' + Math.round(dentro * 100) + ' % (' + lado + ' px, tarjeta de ' + alto + ' px)', dentro >= 0.75]);
    res.push([t.dataset.tarjeta, 'tamaño ' + lado + ' <= 75 % de ' + alto + ' (máx. 130)', lado <= Math.min(130, Math.max(72, Math.round(alto * 0.75)))]);
    const ancho = t.querySelector('.g-icono-fondo').getBoundingClientRect();
    res.push([t.dataset.tarjeta, 'abajo a la derecha', Math.abs(getComputedStyle(t.querySelector('.g-icono-fondo')).right.replace('px','') - 6) < 0.5 && +getComputedStyle(t.querySelector('.g-icono-fondo')).bottom.replace('px','') <= 6.5]);
    const imp = t.querySelector('.g-grupo-importe'); const rango = document.createRange(); rango.selectNodeContents(imp);
    const piezas = [['importe', rango.getBoundingClientRect()], ['botón', t.querySelector('.g-tarjeta-mas').getBoundingClientRect()]];
    const barra = t.querySelector('.g-grupo-pista, .comb-pista'); if (barra) piezas.push(['barra', barra.getBoundingClientRect()]);
    piezas.forEach(([n, b]) => res.push([t.dataset.tarjeta, 'no tapa ' + n, !corta(ic, b)]));
    // detrás del texto: el icono no recibe toques y está por debajo
    res.push([t.dataset.tarjeta, 'detrás', getComputedStyle(t.querySelector('.g-icono-fondo')).zIndex === '-1' && getComputedStyle(t).isolation === 'isolate']);
  });
  return res; })()"""

log(f'== {MOTOR} {ANCHO}x{ALTO}')
ir(BASE + '/index.html')

log('== 1. Contraste AA en las 6 paletas, claro y oscuro (con un grupo muy claro)')
paletas = ['salvia', 'indigo', 'terracota', 'oceano', 'lavanda', 'grafito'] if os.environ.get('CONTRASTE', '1') == '1' else ['salvia']
for paleta in paletas:
    for tema in ['claro', 'oscuro']:
        preparar(paleta, tema)
        n0 = len(OK); minimo = 99
        filas = js(MEDIR)
        for tarjeta, que, r, umbral in filas:
            check(f'[{paleta}/{tema}] {tarjeta} {que}', r >= umbral, f'{r} (mín. {umbral})')
            if umbral == 4.5: minimo = min(minimo, r)
        check(f'[{paleta}/{tema}] hay tarjetas medidas', len(filas) > 20, len(filas))
        log(f"  {'PASA' if all(OK[n0:]) else 'FALLA'} [{paleta}/{tema}] {len(filas)} textos, contraste mínimo de los textos pequeños {minimo}")
        if tema == 'oscuro':
            fondo = js("getComputedStyle(document.body).backgroundColor")
            log(f'    fondo de la página en oscuro: {fondo}')

log('== 2. El icono de fondo no tapa el importe, la barra ni el botón')
preparar()
n0 = len(OK)
for tarjeta, que, bien in js(TAPA):
    check(f'{tarjeta}: {que}', bien)
check('el grupo muy claro lleva su icono (mascota)', js("document.querySelector('[data-tarjeta=\"claro\"] .g-icono-fondo path').getAttribute('d').startsWith('M12 13c')"))
check('Fijos: casa por defecto', js("document.querySelector('[data-tarjeta=\"fijos\"] .g-icono-fondo path').getAttribute('d')") == 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6')
tam = js("[...document.querySelectorAll('#g-vista-grupos .g-grupo')].map(t => [t.dataset.tarjeta, t.clientHeight, t.querySelector('.g-icono-fondo').offsetWidth])")
log('  tamaños (tarjeta, alto, icono):', tam)
check('los iconos que no chocan con nada tienen el 75 % de la altura (72-130 px)', any(l == min(130, max(72, round(h * 0.75))) for _, h, l in tam), tam)
log(f"  {'PASA' if all(OK[n0:]) else 'FALLA'} icono sin tapar nada ({len(OK) - n0} comprobaciones)")

log('== 3. Elegir icono en Editar grupo y que se guarde')
n0 = len(OK)
tap('[data-tarjeta="caprichos"] .g-tarjeta-mas'); wait(500)
tap('#btn-accion-editar'); wait(700)
check('Editar grupo abierto con la fila Icono', js("!document.getElementById('modal-grupo').classList.contains('oculto') && document.querySelectorAll('#grupo-iconos [data-icono]').length") >= 16)
check('marcado el de Caprichos (bolsa)', js("document.querySelector('#grupo-iconos .activo').getAttribute('data-icono')") == 'bolsa')
check('botones de icono de 44 px', js("Math.min(...[...document.querySelectorAll('#grupo-iconos button')].map(b => Math.min(b.offsetWidth, b.offsetHeight)))") >= 44)
tap('#grupo-iconos [data-icono="avion"]'); wait(300)
check('avión marcado', js("document.querySelector('#grupo-iconos [data-icono=\"avion\"]').getAttribute('aria-checked')") == 'true')
tap('#btn-guardar-grupo'); wait(700)
check('guardado en el grupo', js("JSON.parse(localStorage.getItem('grupos')).lista.find(g => g.id === 'caprichos').icono") == 'avion')
d_avion = js("document.querySelector('#grupo-iconos [data-icono=\"avion\"] path').getAttribute('d')")
check('la tarjeta lo muestra', js("document.querySelector('[data-tarjeta=\"caprichos\"] .g-icono-fondo path').getAttribute('d')") == d_avion)
recargar(); wait(500)
check('sigue tras recargar', js("document.querySelector('[data-tarjeta=\"caprichos\"] .g-icono-fondo path').getAttribute('d')") == d_avion)
js("document.querySelector('.nav-item[data-seccion=\"ajustes\"]') && 0")
js("document.getElementById('btn-nuevo-grupo').click()"); wait(600)  # (solo para mirar el valor inicial)
check('un grupo nuevo empieza con "otros"', js("document.querySelector('#grupo-iconos .activo').getAttribute('data-icono')") == 'otros')
log(f"  {'PASA' if all(OK[n0:]) else 'FALLA'} elegir icono ({len(OK) - n0} comprobaciones)")

errores_js = [e for e in errores if 'favicon' not in e]
check('sin errores de JavaScript', not errores_js, errores_js[:3])
log(f"RESULTADO: {'PASA' if all(OK) else 'FALLA'} ({sum(OK)}/{len(OK)})")
