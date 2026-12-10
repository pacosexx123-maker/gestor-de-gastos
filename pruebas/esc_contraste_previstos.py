# Contraste AA de lo previsto (periodos futuros: etiqueta "Previsto", previsión, filas previstas y la rejilla de
# periodos) en las 6 paletas, en claro y en oscuro. Uso: MOTOR=webkit python movil_pw.py 390 844 esc_contraste_previstos.py
import json, datetime
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond))
    if not cond: log(f"  FALLA {nombre} {extra}")
FN = open(os.path.join(S, 'esc_contraste_iphone.py'), encoding='utf-8').read().split('FN = """')[1].split('"""')[0].replace('\\\\', '\\')  # el mismo medidor
def medir(pares, donde):
    for s, r, minimo in js(f"({FN})({json.dumps(pares)})"):
        check(f'{donde} {s}', r is not None and r >= minimo, f'{r} (mín {minimo})')

hoy = datetime.date.today()
sig = datetime.date(hoy.year + (hoy.month == 12), hoy.month % 12 + 1, 5).isoformat()
RESUMEN = [['#r-periodo-texto .etiqueta-previsto', 4.5], ['#r-ahorro-etiqueta', 4.5], ['#r-ahorro-cifra', 4.5], ['#r-ahorro-linea', 4.5], ['#r-ahorro-pildora', 4.5]]
REJILLA = [['#r-rejilla-meses button.previsto:not(.activo):not(:disabled)', 4.5]]
GRUPOS = [['#titulo-mes-actual .etiqueta-previsto', 4.5], ['#g-vista-grupos .g-sobra-de', 4.5], ['#g-vista-grupos .g-sobra-linea span', 4.5], ['#g-vista-grupos .g-sobra-cifra', 4.5]]
LISTA = [['#lista-gastos .g-prevista .g-mov-texto b', 4.5], ['#lista-gastos .g-prevista .g-mov-importe', 4.5], ['#lista-gastos .g-prevista .pildora-previsto', 4.5],
         ['#lista-gastos .mov-previsto .g-mov-texto b', 4.5], ['#lista-gastos .mov-previsto .g-mov-importe', 4.5]]

ir(BASE + '/index.html')
for paleta in ['salvia', 'indigo', 'terracota', 'oceano', 'lavanda', 'grafito']:
    for tema in ['claro', 'oscuro']:
        js(f"""(() => {{ localStorage.clear(); Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', mostrarPistas: '0', seccionActiva: 'resumen',
            avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString(), paleta: '{paleta}', tema: '{tema}' }}).forEach(([k, v]) => localStorage.setItem(k, v));
            localStorage.setItem('gastos', JSON.stringify([{{ fecha: '{sig}', tipo: 'gasto', cantidad: 80, categoria: 'Otros', concepto: 'Seguro' }}]));
            localStorage.setItem('recurrentes', JSON.stringify([{{ id: 'r1', ambito: 'gasto', dia: 1, ultimoMes: '{hoy.isoformat()[:7]}', activo: true,
              datos: {{ tipo: 'gasto', cantidad: 600, categoria: 'Alquiler', concepto: 'Alquiler' }} }}])); }})()""")
        recargar(); wait(2200)
        donde = f'[{paleta}/{tema}]'
        n0 = len(OK)
        js("document.getElementById('r-mes-siguiente').click()"); wait(500)
        medir(RESUMEN, donde)
        js("document.getElementById('r-periodo-boton').click()"); wait(400)
        medir(REJILLA, donde)
        js("document.getElementById('r-periodo-boton').click()"); wait(300)
        js("document.querySelector('.nav-item[data-seccion=\"gastos\"]').click()"); wait(600)
        js("document.querySelector('#selector-vista-gastos [data-vista=\"grupos\"]').click()"); wait(400)
        js("document.getElementById('g-mes-siguiente').click()"); wait(400)
        medir(GRUPOS, donde)
        js("document.querySelector('#selector-vista-gastos [data-vista=\"lista\"]').click()"); wait(400)
        medir(LISTA, donde)
        js("document.querySelector('.nav-item[data-seccion=\"resumen\"]').click()"); wait(400)
        log(f"  {donde}: {sum(OK[n0:])}/{len(OK) - n0}")
check('sin errores de JavaScript', not any('EXCEPCIÓN' in e for e in errores) and not any(c.startswith('error') for c in consola), (errores + [c for c in consola if c.startswith('error')])[:3])
log(f"RESULTADO contraste previstos {MOTOR}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
