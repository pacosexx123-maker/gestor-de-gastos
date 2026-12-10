# Contraste AA de lo nuevo del Resumen (Patrimonio, tarjetas de las cuentas, Editar cuenta y el detalle mes a mes)
# en las 6 paletas, en claro y en oscuro. El texto blanco sobre los 6 colores de cuenta se mide en esc_patrimonio.py.
# Uso: MOTOR=webkit python movil_pw.py 390 844 esc_contraste_patrimonio.py   (y MOTOR=chromium)
import json
OK = []
def check(nombre, cond, extra=''):
    OK.append(bool(cond))
    if not cond: log(f"  FALLA {nombre} {extra}")
FN = open(os.path.join(S, 'esc_contraste_iphone.py'), encoding='utf-8').read().split('FN = """')[1].split('"""')[0].replace('\\\\', '\\')  # el mismo medidor
def medir(pares, donde):
    for s, r, minimo in js(f"({FN})({json.dumps(pares)})"):
        check(f'{donde} {s}', r is not None and r >= minimo, f'{r} (mín {minimo})')

PATRIMONIO = [['#r-patrimonio .r-titulo', 4.5], ['#r-patrimonio .pat-variacion', 4.5], ['#r-patrimonio .pat-total', 4.5],
              ['#r-patrimonio .pat-nombre', 4.5], ['#r-patrimonio .pat-importe', 4.5], ['#r-patrimonio .pat-pct', 4.5],
              ['#r-patrimonio .pat-sub span', 4.5], ['#r-patrimonio .pat-pie', 4.5], ['#btn-traspasar-cuentas', 4.5], ['#btn-nueva-cuenta b', 4.5]]
BAJA = [['#r-patrimonio .pat-variacion', 4.5]]
EDITAR = [['#cuenta-tipos .cuenta-tipo.activo', 4.5], ['#cuenta-tipos .cuenta-tipo:not(.activo)', 4.5], ['#etiqueta-cuenta-color', 4.5],
          ['#etiqueta-cuenta-patrimonio', 4.5]]
DETALLE = [['#pat-evo-mes', 4.5], ['#pat-evo-valor', 4.5], ['#pat-evo-cambio', 4.5], ['#patrimonio-detalle .pat-col small', 4.5]]

ir(BASE + '/index.html')
for paleta in ['salvia', 'indigo', 'terracota', 'oceano', 'lavanda', 'grafito']:
    for tema in ['claro', 'oscuro']:
        js(f"""(() => {{ localStorage.clear(); Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', mostrarPistas: '0', seccionActiva: 'resumen',
            avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString(), paleta: '{paleta}', tema: '{tema}' }}).forEach(([k, v]) => localStorage.setItem(k, v));
            localStorage.setItem('cuentas', JSON.stringify([{{ id: 'c1', nombre: 'Banco', saldoInicial: 1000, fechaSaldoInicial: '2026-01-01' }},
              {{ id: 'c4', nombre: 'Broker', saldoInicial: 100, fechaSaldoInicial: '2026-01-01', paraGastos: false, paraInversiones: true }},
              {{ id: 'c3', nombre: 'Tarjeta', saldoInicial: 50, fechaSaldoInicial: '2026-01-01', uso: 'independiente' }}]));
            localStorage.setItem('inversiones', JSON.stringify([{{ nombre: 'Fondo', isin: 'IE00B03HCZ61', tipo: 'Fondo', cantidad: 2, precio: 100, fecha: '2026-06-01' }}]));
            localStorage.setItem('valoraciones', JSON.stringify({{ IE00B03HCZ61: {{ tipo: 'precio', valor: 110, fecha: '2026-12-01' }} }})); }})()""")
        recargar(); wait(2500)
        donde = f'[{paleta}/{tema}]'
        n0 = len(OK)
        js("document.getElementById('r-patrimonio').scrollIntoView({ block: 'center' })"); wait(300)
        medir(PATRIMONIO, donde)
        js("document.querySelector('#r-patrimonio .pat-variacion').classList.add('baja')")
        medir(BAJA, donde + ' (baja)')
        js("document.querySelector('#lista-cuentas [data-cuenta=\"c1\"]').click()"); wait(600)
        medir(EDITAR, donde)
        js("document.querySelector('#modal-cuenta .btn-cerrar').click()"); wait(500)
        js("document.getElementById('r-patrimonio').click()"); wait(600)
        medir(DETALLE, donde)
        js("document.querySelector('#modal-patrimonio .btn-cerrar').click()"); wait(500)
        log(f"  {donde}: {sum(OK[n0:])}/{len(OK) - n0}")
check('sin errores de JavaScript', not any('EXCEPCIÓN' in e for e in errores) and not any(c.startswith('error') for c in consola), (errores + [c for c in consola if c.startswith('error')])[:3])
log(f"RESULTADO contraste patrimonio {MOTOR}: {sum(OK)}/{len(OK)} {'PASA' if all(OK) else 'FALLA'}")
