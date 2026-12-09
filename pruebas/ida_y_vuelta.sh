#!/bin/sh
# Prueba de ida y vuelta de la copia de seguridad (obligatoria antes de cada commit, ver CLAUDE.md).
#   1. Toda clave que la app guarda está en CLAVES_APP (js/datos.js).
#   2. Origen: datos en todas las secciones y ajustes cambiados → exportar (sin cifrar y cifrada) → borrar todo
#      → restaurar → cada clave idéntica y las pantallas iguales.
#   3. Destino: navegador con perfil nuevo (otro dispositivo) → restaurar las dos copias → igual que el origen.
#   4. Antiguas: copias de versiones anteriores se restauran sin errores.
#   Todo en Chromium (Chrome, como Android) y en WebKit (motor de Safari, como iPhone).
# Necesita Chrome, python con websocket-client y Playwright con WebKit. Uso: sh pruebas/ida_y_vuelta.sh
cd "$(dirname "$0")"
export PYTHONIOENCODING=utf-8
APP="$(cd .. && pwd)"
if ! python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8766/index.html', timeout=2)" 2>/dev/null; then
    python servidor.py "$APP" 8766 & SERVIDOR=$!
    trap 'kill $SERVIDOR 2>/dev/null' EXIT
    sleep 1
fi
salida=$( {
    python claves_copia.py
    python movil.py 390 844 esc_idavuelta.py origen
    MOVIL_ID=9 python movil.py 390 844 esc_idavuelta.py destino
    MOVIL_ID=7 python movil.py 390 844 esc_idavuelta.py antigua
    echo "== WebKit (iPhone)"
    MOTOR=webkit python movil_pw.py 390 844 esc_idavuelta.py origen
    MOTOR=webkit python movil_pw.py 390 844 esc_idavuelta.py destino
    MOTOR=webkit python movil_pw.py 390 844 esc_idavuelta.py antigua
} 2>&1 )
echo "$salida" | grep -E "PASA|FALLA|RESULTADO|EXCEPCIÓN|LOG error|== WebKit" | grep -v "✓ toque"
if echo "$salida" | grep -qE "FALLA|EXCEPCIÓN|Traceback"; then echo "IDA Y VUELTA: FALLA"; exit 1; fi
echo "IDA Y VUELTA: PASA"
