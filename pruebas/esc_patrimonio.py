# Resumen: Patrimonio y cuentas visuales (color, tipo, "Incluir en patrimonio", cartera en una cuenta de inversión).
# Total con y sin una cuenta excluida, desglose de la cuenta de inversión (cartera, activo suelto y efectivo), cambiar
# color y tipo, deslizar la fila de tarjetas, contraste del texto blanco en los 6 colores, detalle mes a mes,
# modo discreto, igual en todos los periodos y en los dos modos, y la cuenta de la cartera.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_patrimonio.py   (y MOTOR=chromium; también 360 640)
import json, datetime
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond)); log(f"  {'PASA' if cond else 'FALLA'} {nombre} {extra}")
txt = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; }})()")
visible = lambda sel: js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return !!(e && e.getClientRects().length && !e.closest('.oculto')); }})()")
cuentas_ls = lambda: js("JSON.parse(localStorage.getItem('cuentas'))")
total = lambda: js("Number(document.querySelector('#r-patrimonio .pat-total').getAttribute('data-valor'))")

def cerrar_ventanas():
    for _ in range(4):
        if not js("!!document.querySelector('.modal-overlay:not(.oculto) .btn-cerrar')"): return
        tap('.modal-overlay:not(.oculto) .btn-cerrar'); wait(450)

def a_resumen():
    cerrar_ventanas()
    tap('.nav-item[data-seccion="resumen"]'); wait(600)

hoy = datetime.date.today()
mes = lambda n: (hoy.replace(day=1) - datetime.timedelta(days=1)).replace(day=1) if n == 1 else None
def hace_meses(n, d=10):
    y, m = hoy.year, hoy.month - n
    while m <= 0: m += 12; y -= 1
    return datetime.date(y, m, d).isoformat()
dia = lambda d: hoy.replace(day=min(d, hoy.day)).isoformat()

log(f'== {MOTOR} {ANCHO}x{ALTO}')
ir(BASE + '/index.html')
js(f"""(() => {{ localStorage.clear();
  Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', seccionActiva: 'resumen', mostrarPistas: '0', avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString() }}).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.setItem('cuentas', JSON.stringify([
    {{ id: 'c1', nombre: 'Banco 1', saldoInicial: 3000, fechaSaldoInicial: '{hace_meses(7, 1)}', saldo: 3000, fecha: '{hace_meses(7, 1)}' }},
    {{ id: 'c2', nombre: 'Efectivo', saldoInicial: 200, fechaSaldoInicial: '{hace_meses(7, 1)}', saldo: 200, fecha: '{hace_meses(7, 1)}' }},
    {{ id: 'c4', nombre: 'MyInvestor', saldoInicial: 500, fechaSaldoInicial: '{hace_meses(7, 1)}', saldo: 500, fecha: '{hace_meses(7, 1)}', paraGastos: false, paraInversiones: true }},
    {{ id: 'c3', nombre: 'Tarjeta restaurante', saldoInicial: 100, fechaSaldoInicial: '{hace_meses(7, 1)}', saldo: 100, fecha: '{hace_meses(7, 1)}', paraGastos: true, paraInversiones: false, uso: 'independiente' }}]));
  const movs = [];
  for (let n = 6; n >= 1; n--) {{
    const f = d => {{ const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() - n); x.setDate(d); return x.toISOString().slice(0, 10); }};
    movs.push({{ fecha: f(1), tipo: 'ingreso', cantidad: 2000, categoria: 'Nómina', concepto: 'Nómina', cuentaId: 'c1' }});
    movs.push({{ fecha: f(5), tipo: 'gasto', cantidad: 1500, categoria: 'Comida', concepto: 'Gastos', cuentaId: 'c1' }});
  }}
  movs.push({{ fecha: '{dia(1)}', tipo: 'ingreso', cantidad: 2000, categoria: 'Nómina', concepto: 'Nómina', cuentaId: 'c1' }});
  movs.push({{ fecha: '{dia(2)}', tipo: 'gasto', cantidad: 300, categoria: 'Comida', concepto: 'Súper', cuentaId: 'c1' }});
  movs.push({{ fecha: '{dia(2)}', tipo: 'gasto', cantidad: 20, categoria: 'Comida', concepto: 'Menú', cuentaId: 'c3' }});
  localStorage.setItem('gastos', JSON.stringify(movs));
  localStorage.setItem('inversiones', JSON.stringify([
    {{ nombre: 'Fondo mundial', isin: 'IE00B03HCZ61', tipo: 'Fondo', cantidad: 10, precio: 100, fecha: '{hace_meses(3)}', comision: 0 }},
    {{ nombre: 'Fondo emergentes', isin: 'IE00B4L5YC18', tipo: 'Fondo', cantidad: 5, precio: 100, fecha: '{hace_meses(2)}', comision: 0 }},
    {{ nombre: 'Acción suelta', isin: 'US0378331005', tipo: 'Acción', cantidad: 2, precio: 150, fecha: '{hace_meses(1)}', comision: 0, cuentaId: 'c4' }}]));
  localStorage.setItem('carteras', JSON.stringify([{{ id: 'k1', nombre: 'Cartera indexada', activos: ['IE00B03HCZ61', 'IE00B4L5YC18'], cuentaId: 'c4' }}]));
  localStorage.setItem('valoraciones', JSON.stringify({{
    'cartera:k1': {{ tipo: 'valor', valor: 1650, fecha: '{dia(3)}' }},
    'US0378331005': {{ tipo: 'precio', valor: 180, fecha: '{dia(2)}' }} }}));
  localStorage.setItem('categorias', JSON.stringify({{ gasto: ['Comida', 'Otros'], ingreso: ['Nómina', 'Otros'] }})); }})()""")
recargar(); wait(1000)
cerrar_ventanas()
a_resumen()

# Banco 1: 3000 + 6·(2000−1500) + 2000 − 300 = 7700 · Efectivo 200 · MyInvestor: 500 + 1650 + 360 = 2510 · Tarjeta: 80 (fuera)
BANCO, EFECTIVO, MYINV = 7700, 200, 2510
log('== 1. Patrimonio: total y desglose')
check('la tarjeta de Patrimonio va encima de Cuentas', js("(() => { const p = document.getElementById('r-patrimonio'), c = document.getElementById('lista-cuentas'); return !!p && p.getBoundingClientRect().top < c.getBoundingClientRect().top; })()"))
check('total = cuentas incluidas (sin la independiente)', abs(total() - (BANCO + EFECTIVO + MYINV)) < 0.01, total())
check('total a 36px y 800', js("(() => { const s = getComputedStyle(document.querySelector('.pat-total')); return s.fontSize === '36px' && s.fontWeight === '800'; })()"))
check('barra con un tramo por cuenta incluida', js("document.querySelectorAll('#r-patrimonio .pat-barra span').length") == 3)
check('pie: "No incluye: Tarjeta restaurante"', 'No incluye: Tarjeta restaurante' in (txt('#r-patrimonio .pat-pie') or ''), txt('#r-patrimonio .pat-pie'))
check('pie: inversiones con el último precio (fecha)', 'Inversiones con el último precio (' in (txt('#r-patrimonio .pat-pie') or ''))
check('variación mensual', 'este mes' in (txt('#r-patrimonio .pat-variacion') or ''), txt('#r-patrimonio .pat-variacion'))
filas = js("[...document.querySelectorAll('#r-patrimonio .pat-fila')].map(f => f.textContent.replace(/\\s+/g, ' ').trim())")
log('  filas:', filas)
check('filas: punto, nombre, importe y %', len(filas) == 3 and all('%' in f for f in filas))
subs = js("(() => { const f = [...document.querySelectorAll('#r-patrimonio .pat-fila')].find(x => x.textContent.includes('MyInvestor')); const u = f && f.nextElementSibling; return u && u.classList.contains('pat-subs') ? [...u.querySelectorAll('.pat-sub')].map(s => s.textContent.replace(/\\s+/g, ' ').trim()) : []; })()")
log('  MyInvestor:', subs)
check('MyInvestor: cartera, activo suelto y efectivo', any('Cartera indexada' in s and '1.650' in s for s in subs) and any('Acción suelta' in s and '360' in s for s in subs) and any(s.startswith('Efectivo') and '500' in s for s in subs), subs)
check('sin cuentas repetidas', len(set(f.split(' ')[0] for f in filas)) == len(filas))

log('== 2. Tarjetas de las cuentas')
n_tarjetas = js("document.querySelectorAll('#lista-cuentas .cta[data-cuenta]').length")
check('una tarjeta por cuenta y "+ Añadir cuenta" al final', n_tarjetas == 4 and js("document.querySelector('#lista-cuentas .cta:last-child').id") == 'btn-nueva-cuenta')
medidas = js("(() => { const r = document.querySelector('#lista-cuentas .cta').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), getComputedStyle(document.querySelector('#lista-cuentas .cta')).borderTopLeftRadius]; })()")
check('tamaño ~250×150 y esquinas de 22px', abs(medidas[0] - 250) <= 2 and medidas[1] >= 145 and medidas[2] == '22px', medidas)
check('icono, nombre, tipo, mini gráfico, saldo y "este mes"', js("(() => { const t = document.querySelector('#lista-cuentas [data-cuenta=\"c1\"]'); return !!(t.querySelector('.cta-icono svg') && t.querySelector('.cta-tipo') && t.querySelector('.cta-grafico polyline') && t.querySelector('.cta-saldo')) && t.textContent.includes('este mes'); })()"))
check('inversión: total e "Invertido · Efectivo"', 'Invertido 2.010 € · Efectivo 500 €' in (txt('#lista-cuentas [data-cuenta="c4"]') or '') and '2.510' in txt('#lista-cuentas [data-cuenta="c4"] .cta-saldo'), txt('#lista-cuentas [data-cuenta="c4"]'))
check('independiente: "No cuenta en el patrimonio"', 'No cuenta en el patrimonio' in (txt('#lista-cuentas [data-cuenta="c3"]') or ''), txt('#lista-cuentas [data-cuenta="c3"]'))
check('tipos por defecto: Corriente, Efectivo, Inversión, Independiente', js("[...document.querySelectorAll('#lista-cuentas .cta-tipo')].map(t => t.textContent)") == ['Corriente', 'Efectivo', 'Inversión', 'Independiente'], js("[...document.querySelectorAll('#lista-cuentas .cta-tipo')].map(t => t.textContent)"))

log('== 3. Deslizar la fila de tarjetas')
fila = js("(() => { const r = document.getElementById('lista-cuentas'); r.scrollIntoView({ block: 'center' }); r.scrollLeft = 0; const b = r.getBoundingClientRect(); return [b.left, b.top + b.height / 2, b.width]; })()")
wait(300)
log('  en el punto:', que_hay(fila[0] + fila[2] * 0.7, fila[1]))
swipe_xy(fila[0] + fila[2] * 0.7, fila[1], -180, 0, 10); wait(700)
desplazado = js("document.getElementById('lista-cuentas').scrollLeft")
seccion = js("localStorage.getItem('seccionActiva')")
if MOTOR == 'chromium':
    check('la fila se desliza (y se queda en una tarjeta)', desplazado > 100, desplazado)
check('deslizar la fila no cambia de pestaña', seccion == 'resumen' and visible('#seccion-resumen'), seccion)
check('la fila tiene imán (scroll-snap)', js("getComputedStyle(document.getElementById('lista-cuentas')).scrollSnapType").startswith('x'))

log('== 4. Contraste del texto blanco en los 6 colores')
contraste = js("""(() => { const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  return [...document.querySelectorAll('#cuenta-colores [data-color]')].map(b => { const h = b.getAttribute('data-color'); return [h, Math.round(1.05 / (lum(h) + 0.05) * 100) / 100]; }); })()""")
log('  ', contraste)
check('6 colores, todos con contraste AA (≥ 4,5) con blanco', len(contraste) == 6 and all(c >= 4.5 for _, c in contraste), contraste)
check('el texto de las tarjetas es blanco y opaco', js("[...document.querySelectorAll('#lista-cuentas .cta[data-cuenta] .cta-linea, #lista-cuentas .cta[data-cuenta] .cta-saldo, #lista-cuentas .cta[data-cuenta] .cta-nombre b, #lista-cuentas .cta[data-cuenta] .cta-tipo')].every(e => getComputedStyle(e).color === 'rgb(255, 255, 255)' && getComputedStyle(e).opacity === '1')"))
# El tipo va sobre un fondo negro al 20 %: se mide con el color mezclado
mezcla = js("""(() => { const lum = c => { const v = c.map(x => x / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  return [...document.querySelectorAll('#cuenta-colores [data-color]')].map(b => { const h = b.getAttribute('data-color'); const c = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)).map(x => x * 0.8); return Math.round(1.05 / (lum(c) + 0.05) * 100) / 100; }); })()""")
check('etiqueta del tipo (fondo negro al 20 %): AA', all(c >= 4.5 for c in mezcla), mezcla)

log('== 5. Quitar una cuenta del patrimonio')
tap('#lista-cuentas [data-cuenta="c2"]'); wait(600)
check('tocar la tarjeta abre Editar cuenta', visible('#modal-cuenta') and txt('#titulo-modal-cuenta') == 'Editar cuenta')
check('Editar cuenta: vista previa, 6 colores, tipos y el interruptor', visible('#cuenta-previa') and js("document.querySelectorAll('#cuenta-colores [data-color]').length") == 6 and js("document.querySelectorAll('#cuenta-tipos [data-tipo]').length") == 5 and visible('#cuenta-en-patrimonio + span'))
check('la vista previa lleva su nombre y total', 'Efectivo' in txt('#cuenta-previa') and '200' in txt('#cuenta-previa-total'), txt('#cuenta-previa'))
check('el interruptor sale encendido', js("document.getElementById('cuenta-en-patrimonio').checked"))
tap('#cuenta-en-patrimonio + span'); wait(250)
check('la vista previa avisa', 'No cuenta en el patrimonio' in txt('#cuenta-previa'))
tap('#formulario-cuenta .btn-guardar'); wait(800)
check('se guarda: enPatrimonio false', next(c for c in cuentas_ls() if c['id'] == 'c2').get('enPatrimonio') is False)
check('total sin Efectivo', abs(total() - (BANCO + MYINV)) < 0.01, total())
check('pie: "No incluye" con las dos', 'Efectivo' in (txt('#r-patrimonio .pat-pie') or '') and 'Tarjeta restaurante' in (txt('#r-patrimonio .pat-pie') or ''), txt('#r-patrimonio .pat-pie'))
check('su tarjeta dice "No cuenta en el patrimonio"', 'No cuenta en el patrimonio' in (txt('#lista-cuentas [data-cuenta="c2"]') or ''))
# Y volver a incluirla
tap('#lista-cuentas [data-cuenta="c2"]'); wait(600)
tap('#cuenta-en-patrimonio + span'); wait(250)
tap('#formulario-cuenta .btn-guardar'); wait(800)
check('al volver a incluirla, vuelve al total', abs(total() - (BANCO + EFECTIVO + MYINV)) < 0.01, total())

log('== 6. Cambiar color y tipo')
tap('#lista-cuentas [data-cuenta="c1"]'); wait(600)
tap('#cuenta-colores [data-color="#b6522d"]'); wait(200)
check('la vista previa toma el color', js("document.getElementById('cuenta-previa').style.getPropertyValue('--cta-color')") == '#b6522d')
tap('#cuenta-tipos [data-tipo="ahorro"]'); wait(200)
check('la vista previa toma el tipo', txt('#cuenta-previa-tipo') == 'Ahorro')
tap('#formulario-cuenta .btn-guardar'); wait(800)
c1 = next(c for c in cuentas_ls() if c['id'] == 'c1')
check('se guarda color y tipo', c1.get('color') == '#b6522d' and c1.get('tipo') == 'ahorro', {k: c1.get(k) for k in ('color', 'tipo', 'enPatrimonio')})
check('la tarjeta cambia de color y de etiqueta', js("getComputedStyle(document.querySelector('#lista-cuentas [data-cuenta=\"c1\"]')).backgroundColor") == 'rgb(182, 82, 45)' and txt('#lista-cuentas [data-cuenta="c1"] .cta-tipo') == 'Ahorro')
check('el punto del patrimonio también', js("(() => { const f = [...document.querySelectorAll('.pat-fila')].find(x => x.textContent.includes('Banco 1')); return f && getComputedStyle(f.querySelector('.pat-punto')).backgroundColor; })()") == 'rgb(182, 82, 45)')
# Independiente con "Saldo independiente": el tipo y el uso van a la par
tap('#lista-cuentas [data-cuenta="c3"]'); wait(600)
check('la independiente sale con tipo Independiente y sin patrimonio', js("document.querySelector('#cuenta-tipos [data-tipo=\"independiente\"]').classList.contains('activo')") and not js("document.getElementById('cuenta-en-patrimonio').checked"))
cerrar_ventanas()

log('== 7. Cartera en una cuenta de inversión')
# Una segunda cuenta de inversión: la cartera sigue en la primera hasta que se elija otra
tap('#btn-nueva-cuenta'); wait(600)
tap('#cuenta-nombre'); escribir('#cuenta-nombre', 'Broker 2')
tap('#cuenta-tipos [data-tipo="inversion"]'); wait(200)
check('cuenta nueva de inversión: aparece en Inversiones', js("document.getElementById('cuenta-para-inversiones').checked && !document.getElementById('cuenta-para-gastos').checked"))
tap('#cuenta-saldo'); escribir('#cuenta-saldo', '0')
tap('#formulario-cuenta .btn-guardar'); wait(800)
nueva = next((c for c in cuentas_ls() if c['nombre'] == 'Broker 2'), None)
check('se crea con tipo Inversión', nueva and nueva.get('tipo') == 'inversion', nueva)
tap('.nav-item[data-seccion="inversiones"]'); wait(700)
tap('#btn-gestionar-carteras'); wait(600)
tap('.btn-editar-cartera'); wait(500)
check('la cartera tiene selector de cuenta de inversión', js("[...document.querySelectorAll('#cartera-cuenta [data-cuenta-cartera]')].map(b => b.textContent)") == ['MyInvestor', 'Broker 2'])
check('por defecto, la primera (MyInvestor)', js("document.querySelector('#cartera-cuenta .activo').textContent") == 'MyInvestor')
tap(f'#cartera-cuenta [data-cuenta-cartera="{nueva["id"]}"]'); wait(200)
tap('#btn-guardar-cartera'); wait(500)
check('se guarda en la cartera', js("JSON.parse(localStorage.getItem('carteras'))[0].cuentaId") == nueva['id'])
cerrar_ventanas()
a_resumen()
check('Broker 2 vale la cartera; MyInvestor, el resto', '1.650' in (txt('#lista-cuentas [data-cuenta="' + nueva['id'] + '"] .cta-saldo') or '') and '860' in (txt('#lista-cuentas [data-cuenta="c4"] .cta-saldo') or ''), [txt('#lista-cuentas [data-cuenta="' + nueva['id'] + '"] .cta-saldo'), txt('#lista-cuentas [data-cuenta="c4"] .cta-saldo')])
check('el total no cambia', abs(total() - (BANCO + EFECTIVO + MYINV)) < 0.01, total())

log('== 8. Detalle mes a mes')
tap('#r-patrimonio .pat-total'); wait(700)
check('tocar el patrimonio abre el detalle', visible('#modal-patrimonio'))
barras = js("document.querySelectorAll('#patrimonio-detalle .pat-col').length")
check('una barra por mes desde el primer dato (8: siete pasados y el actual)', barras == 8, barras)
check('la última es la de ahora', abs(float(js("document.getElementById('pat-evo-valor').textContent").replace('.', '').replace(',', '.').replace('€', '').strip()) - (BANCO + EFECTIVO + MYINV)) < 1)
tap('#patrimonio-detalle .pat-col:nth-child(5)'); wait(300)
check('tocar una barra muestra su mes', 'Final de' in txt('#pat-evo-mes'), txt('#pat-evo-mes') + ' ' + txt('#pat-evo-valor'))
fotos = js("JSON.parse(localStorage.getItem('patrimonioMensual') || '{}')")
check('se guarda la foto del mes', fotos.get(hoy.isoformat()[:7]) == BANCO + EFECTIVO + MYINV, fotos)
cerrar_ventanas()

log('== 9. Independiente del periodo y del modo')
base = total()
tap('#r-mes-anterior'); wait(500)
t1 = total()
tap('#r-mes-anterior'); wait(500)
t2 = total()
check('igual al moverse entre periodos', t1 == base and t2 == base, [base, t1, t2])
js("localStorage.setItem('cicloCuentas', 'nomina'); localStorage.setItem('diaCobro', '25')"); recargar(); wait(1000); cerrar_ventanas(); a_resumen()
check('igual en "De nómina a nómina"', total() == base, total())
js("localStorage.removeItem('cicloCuentas'); localStorage.removeItem('diaCobro')")

log('== 10. Modo discreto')
js("localStorage.setItem('modoDiscreto', '1')"); recargar(); wait(1000); cerrar_ventanas(); a_resumen()
check('el total y las cuentas se ocultan', '••••' in txt('#r-patrimonio .pat-total') and all('••••' in (t or '') for t in js("[...document.querySelectorAll('#lista-cuentas .cta-saldo')].map(e => e.textContent)")), txt('#r-patrimonio .pat-total'))
check('y el desglose también', '1.650' not in (txt('#r-patrimonio') or '') and '7.700' not in (txt('#r-patrimonio') or ''))
js("localStorage.removeItem('modoDiscreto')")

log('== 11. Sin errores')
check('sin errores de JavaScript', not any('EXCEPCIÓN' in e for e in errores) and not any(c.startswith('error') for c in consola), (errores + [c for c in consola if c.startswith('error')])[:3])
log(f"RESULTADO patrimonio {MOTOR} {ANCHO}x{ALTO}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
