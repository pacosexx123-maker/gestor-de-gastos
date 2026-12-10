#!/bin/sh
# Pruebas en los dos motores (obligatorias antes de cada commit, ver CLAUDE.md):
#   WebKit (motor de Safari): iPhone 14 (390x844), móvil pequeño (360x640) e iPad (820x1180).
#   Chromium (Chrome de Android): 390x844 y 360x640.
# En cada uno: esc_iphone.py (importe con el teclado del móvil, calendario, Guardar encima del teclado, teclado de
# la app, traspaso, Te deben, deslizar, restaurar copia, avisos de iPhone) y esc_recorrido.py (recorrido rápido y
# acumulados), esc_tarjetas.py (tarjetas de Gastos: menú, límite, tamaño y arrastrar), esc_patrimonio.py (patrimonio y
# cuentas visuales), esc_objetivos.py (objetivos dentro de una cuenta), esc_previstos.py (periodos futuros) y, con las
# pistas de la primera vez ACTIVADAS, esc_combinadas.py y esc_cuentas_independientes.py (máx. 2 min cada una), y
# esc_cuentas_inversion.py (cuenta de las inversiones y tarjeta de Gastos de las cuentas independientes) y
# esc_inversiones.py (pestaña Inversiones: bloques, toques, gráfica, ojo y contraste en las 6 paletas). Además
# el contraste de lo de iPhone, del patrimonio y de lo previsto en las 6 paletas (WebKit).
# Necesita Playwright con WebKit y el Chrome instalado. Uso: sh pruebas/moviles.sh
cd "$(dirname "$0")"
export PYTHONIOENCODING=utf-8
APP="$(cd .. && pwd)"
PUERTO=8769
python servidor.py "$APP" $PUERTO & SERVIDOR=$!
trap 'kill $SERVIDOR 2>/dev/null' EXIT
sleep 1
export APP_URL="http://127.0.0.1:$PUERTO"
SALIDA="$(mktemp -d)"
for perfil in "webkit 390 844" "webkit 360 640" "webkit 820 1180" "chromium 390 844" "chromium 360 640"; do
    set -- $perfil
    ( MOTOR=$1 python movil_pw.py $2 $3 esc_iphone.py > "$SALIDA/iphone_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_recorrido.py > "$SALIDA/recorrido_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_tarjetas.py > "$SALIDA/tarjetas_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_patrimonio.py > "$SALIDA/patrimonio_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_objetivos.py > "$SALIDA/objetivos_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_previstos.py > "$SALIDA/previstos_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_combinadas.py > "$SALIDA/combinadas_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_cuentas_independientes.py > "$SALIDA/independientes_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_cuentas_inversion.py > "$SALIDA/cuentas_inversion_$1_$2.txt" 2>&1
      MOTOR=$1 python movil_pw.py $2 $3 esc_inversiones.py > "$SALIDA/inversiones_$1_$2.txt" 2>&1 ) &
done
MOTOR=webkit python movil_pw.py 390 844 esc_contraste_iphone.py > "$SALIDA/contraste.txt" 2>&1 &
MOTOR=webkit python movil_pw.py 390 844 esc_contraste_patrimonio.py > "$SALIDA/contraste_patrimonio.txt" 2>&1 &
MOTOR=webkit python movil_pw.py 390 844 esc_contraste_previstos.py > "$SALIDA/contraste_previstos.txt" 2>&1 &
wait $(jobs -p | grep -v "^$SERVIDOR$") 2>/dev/null
grep -hE "FALLA|RESULTADO|EXCEPCIÓN|^  error:|FALLO DEL ESCENARIO" "$SALIDA"/*.txt
if grep -qE "FALLA|EXCEPCIÓN|^  error:|FALLO DEL ESCENARIO" "$SALIDA"/*.txt; then echo "MÓVILES: FALLA ($SALIDA)"; exit 1; fi
echo "MÓVILES: PASA"
