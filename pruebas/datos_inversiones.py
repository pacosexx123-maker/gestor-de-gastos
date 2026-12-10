# Datos de inversiones para las pruebas de la pestaña Inversiones (se carga con exec desde un escenario de movil_pw.py).
# poner_inversiones(n, nombre_largo=False, sin_cuenta=0, paleta='salvia', tema='claro'): n activos (1 a 7) con
# aportaciones mensuales desde hace 10 meses, valor actual de cada uno (unos suben y otros bajan), un punto del
# historial por mes (lo que valía) y dos cuentas. Los sin_cuenta primeros activos no tienen cuenta. aportes: lo que
# aporta cada mes cada activo, en vez del de ACTIVOS_PRUEBA.
import json, datetime

ACTIVOS_PRUEBA = [  # nombre, isin, aportación mensual, rentabilidad actual (%)
    ('Cartera Metal Indexada', 'ES0000000011', 400, 1.5),
    ('Cobas Large Cap', 'ES0000000012', 160, -2.3),
    ('Nextil', 'ES0000000013', 55, -3.0),
    ('Vanguard Global Stock', 'IE0000000014', 30, 8.4),
    ('Amundi Emergentes', 'LU0000000015', 18, 0.6),
    ('Oro físico', 'GB0000000016', 12, 4.1),
    ('Bitcoin ETP', 'DE0000000017', 8, -12.5),
]
NOMBRE_LARGO = 'Fondo de inversión internacional de pequeñas compañías tecnológicas europeas'

def poner_inversiones(n, nombre_largo=False, sin_cuenta=0, paleta='salvia', tema='claro', meses=10, aportes=None):
    if not js("!!document.getElementById('seccion-inversiones')"): ir(BASE + '/index.html')
    hoy = datetime.date.today()
    activos = [list(a) for a in ACTIVOS_PRUEBA[:n]]
    if nombre_largo: activos[0][0] = NOMBRE_LARGO
    if aportes:
        for a, x in zip(activos, aportes): a[2] = x
    inv, valoraciones, historico = [], {}, []
    def fecha_mes(k):  # hace k meses, día 5 (o hoy si aún no ha llegado)
        y, m = hoy.year, hoy.month - k
        while m <= 0: m += 12; y -= 1
        return datetime.date(y, m, 5 if k else min(5, hoy.day))
    for i, (nombre, isin, aporta, rent) in enumerate(activos):
        for k in range(meses, -1, -1):
            if k == 0 and hoy.day < 5: continue
            op = {'nombre': nombre, 'isin': isin, 'tipo': 'Fondo', 'cantidad': 0, 'precio': 0, 'comision': 0, 'importe': aporta, 'fecha': fecha_mes(k).isoformat()}
            if i >= sin_cuenta: op['cuentaId'] = 'cb' if i % 2 else 'cm'
            inv.append(op)
        valoraciones[isin] = {'tipo': 'rentabilidad', 'valor': rent, 'fecha': hoy.isoformat()}
    for k in range(meses, 0, -1):
        f = fecha_mes(k).replace(day=20)
        aportado = sum(a[2] for a in activos) * (meses - k + 1)
        historico.append({'fecha': f.isoformat(), 'invertido': aportado, 'valor': round(aportado * (1 + 0.012 * ((meses - k) % 4 - 1)), 2)})
    cuentas = [{'id': 'cm', 'nombre': 'MyInvestor', 'tipo': 'inversion', 'saldoInicial': 0, 'fechaSaldoInicial': '2025-01-01', 'saldo': 0, 'fecha': '2025-01-01'},
               {'id': 'cb', 'nombre': 'Banco', 'saldoInicial': 1000, 'fechaSaldoInicial': '2025-01-01', 'saldo': 1000, 'fecha': '2025-01-01'}]
    js(f"""(() => {{ localStorage.clear();
      Object.entries({{ bienvenidaVista: '1', configInicialVista: '1', mostrarPistas: '0', seccionActiva: 'inversiones',
        avisoInstalarVisto: '1', ultimaCopia: new Date().toISOString(), paleta: '{paleta}', tema: '{tema}' }}).forEach(([k, v]) => localStorage.setItem(k, v));
      localStorage.setItem('inversiones', {json.dumps(json.dumps(inv))});
      localStorage.setItem('valoraciones', {json.dumps(json.dumps(valoraciones))});
      localStorage.setItem('historicoValor', {json.dumps(json.dumps(historico))});
      localStorage.setItem('cuentas', {json.dumps(json.dumps(cuentas))}); }})()""")
    recargar(); wait(700)
