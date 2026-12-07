# Reglas del proyecto
- Probar siempre en un móvil emulado (390×844 y 360×640) con toques reales en la pantalla, comprobando antes de cada toque qué elemento hay en ese punto. Nunca disparar el clic directamente sobre el botón.
- Revisar la consola en busca de errores de JavaScript en todas las pestañas.
- Antes de cada commit, recorrer: Resumen, Gastos (4 vistas), Nuevo movimiento, Inversiones, Ajustes y restaurar una copia de seguridad.
- Antes de cada commit, comprobar también con datos de varios meses que los acumulados e históricos (apartados acumulados como Hogar, saldos de las cuentas, lo ahorrado en objetivos, el dinero pendiente de asignar, lo invertido y el valor de las inversiones, y "Todo" en la evolución) salen igual en "Mes natural" y en "De nómina a nómina" y no cambian al moverse entre periodos con las flechas, y que los totales del periodo sí cambian.
- Contraste AA en las 6 paletas, en claro y en oscuro. Usar siempre las variables de la paleta.
- Cambios grandes, por partes y con un commit por parte.
- Ningún cambio puede modificar datos guardados sin que siga funcionando restaurar copias antiguas.
- Para diseño: tipografía Manrope, tarjetas con esquinas de 20–24px y botones de al menos 44px.

## Nivel de pruebas
- Cambio pequeño (un fallo o un ajuste en una pantalla): probar solo esa pantalla y lo que afecta, con scripts que informen en texto (pasa/falla), sin capturas. Mantener la regla de los toques reales y de comprobar qué elemento hay en cada punto.
- Cambio mediano (una función nueva en una zona): lo anterior + recorrido rápido por las pestañas a 390×844, con una sola paleta, sin capturas salvo que algo falle.
- Cambio grande (varias zonas, datos o copias de seguridad): recorrido completo, en los dos tamaños, contraste en las 6 paletas en claro y oscuro, y capturas solo de las pantallas nuevas.
- No repetir pruebas que ya pasaron si el cambio no toca esa zona.
- Resúmenes de pruebas cortos: solo lo que se probó y lo que falló.
