# Reglas del proyecto
- Todo cambio debe funcionar igual en iPhone (Safari/WebKit) y en Android (Chrome/Chromium), y probarse en los dos antes de cada commit (con el alcance que marca «Nivel de pruebas»). Nada de soluciones solo para uno de los dos, salvo que se pida explícitamente.
- Probar siempre en un móvil emulado (390×844 y 360×640) con toques reales en la pantalla, comprobando antes de cada toque qué elemento hay en ese punto. Nunca disparar el clic directamente sobre el botón.
- Las pruebas se hacen en Chromium Y en WebKit: `pruebas/movil_pw.py` (Playwright; `MOTOR=webkit` con perfil de iPhone 14 o de iPad 820×1180, `MOTOR=chromium` con perfil de Android) y `pruebas/movil.py` (Chrome por CDP). En cambios grandes y antes de una versión importante, `sh pruebas/moviles.sh` tiene que terminar en «MÓVILES: PASA» (WebKit 390×844, 360×640 e iPad; Chromium 390×844 y 360×640).
- En iPhone: un input (archivo, select, fecha) solo se abre si el toque cae directamente sobre él (nada de `input.click()`/`showPicker()` sobre inputs ocultos); las fechas se eligen con el calendario propio (calendario.js); el foco que debe abrir el teclado se da dentro del mismo toque; `navigator.vibrate` no existe (comprobarlo antes); alturas con `dvh` y zonas seguras con `env(safe-area-inset-*)`.
- Revisar la consola en busca de errores de JavaScript en las pestañas que se prueban.
- En cambios medianos y grandes, recorrer: Resumen, Gastos (4 vistas), Nuevo movimiento, Inversiones, Ajustes y restaurar una copia de seguridad (`pruebas/esc_recorrido.py`).
- Si el cambio toca cálculos, periodos, saldos, objetivos o inversiones, comprobar con datos de varios meses que los acumulados e históricos (apartados acumulados como Hogar, saldos de las cuentas, lo ahorrado en objetivos, el dinero pendiente de asignar, lo invertido y el valor de las inversiones, y "Todo" en la evolución) salen igual en "Mes natural" y en "De nómina a nómina" y no cambian al moverse entre periodos con las flechas, y que los totales del periodo sí cambian.
- Usar siempre las variables de la paleta. Contraste AA en las 6 paletas, en claro y en oscuro: se prueba solo si se cambian colores o estilos.
- Cambios grandes, por partes y con un commit por parte.
- Ningún cambio puede modificar datos guardados sin que siga funcionando restaurar copias antiguas.
- La copia de seguridad contiene TODO lo que la app guarda: restaurada en otro dispositivo, la app queda exactamente igual (datos, configuración y preferencias). Toda clave nueva de localStorage se añade a `CLAVES_APP` en js/datos.js ('dato', 'preferencia' o 'dispositivo'); solo quedan fuera las 'dispositivo' (PIN, contraseña recordada, registro de Archivos). `python pruebas/claves_copia.py` falla si alguna clave no está en la lista.
- Si se tocan datos, claves guardadas o la copia de seguridad, prueba de ida y vuelta: `sh pruebas/ida_y_vuelta.sh` (datos en todas las secciones y ajustes cambiados → exportar sin cifrar y cifrada → borrar → restaurar → cada clave idéntica y las pantallas iguales; lo mismo en un navegador con perfil nuevo; y restaurar copias antiguas; todo en Chromium y en WebKit). Tiene que terminar en «IDA Y VUELTA: PASA». Si se añade una sección o un ajuste, añadirlo también a pruebas/datos_completos.py.
- Para diseño: tipografía Manrope, tarjetas con esquinas de 20–24px y botones de al menos 44px.
- Toda función nueva tiene su tutorial en Ajustes > Cómo funciona la app: sus pasos se añaden a `TUTORIALES` en js/tutoriales.js (pantalla, elemento que se destaca y texto corto), con `necesita` si hacen falta datos para enseñarla (entonces se usan datos de ejemplo, que nunca se guardan). Si la función tiene algo que no se ve a simple vista, también una pista de la primera vez (`avisarPista` en utils.js y su texto en `PISTAS` de js/guia.js).

## Nivel de pruebas
- Tamaños: pequeño = texto, estilo o un solo elemento; mediano = una función o pantalla; grande = varias pantallas, datos guardados o cálculos. Si hay duda, se trata como el tamaño de arriba.
- Cambio pequeño (texto, estilo, un botón, un fallo en una pantalla): solo la prueba de lo que se ha tocado, con scripts que informen en texto (pasa/falla), sin capturas, en Chromium y en WebKit. Mantener la regla de los toques reales y de comprobar qué elemento hay en cada punto.
- Cambio mediano (una función nueva en una zona): lo anterior + recorrido rápido por las pestañas a 390×844 (`pruebas/esc_recorrido.py`), con una sola paleta, sin capturas salvo que algo falle.
- Cambio grande (varias zonas, datos o copias de seguridad) o antes de una versión importante: `sh pruebas/moviles.sh`, rendimiento (`pruebas/esc_rendimiento.py`), ida y vuelta si toca datos, contraste si toca estilos, y capturas solo de las pantallas nuevas.
- No repetir pruebas que ya pasaron si el cambio no toca esa zona.
- Resúmenes de pruebas cortos: solo lo que se probó y lo que falló.

## Forma de trabajar
- No releer archivos enteros si basta con buscar (grep) la parte que se va a cambiar y leer solo esas líneas.
- Respuestas breves.
