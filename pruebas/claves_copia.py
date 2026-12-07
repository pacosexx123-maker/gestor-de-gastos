# Prueba: toda clave de localStorage que use la app está en la lista central CLAVES_APP (js/datos.js),
# así la copia de seguridad la guarda (o queda decidido a propósito que es del dispositivo).
# FALLA (código de salida 1) si alguna clave del código no está en la lista.
# Uso: python pruebas/claves_copia.py
import pathlib, re, sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
datos = (RAIZ / 'js' / 'datos.js').read_text(encoding='utf-8')

bloque = re.search(r'export const CLAVES_APP = \{(.*?)\n\};', datos, re.S)
if not bloque:
    sys.exit('FALLA: no encuentro CLAVES_APP en js/datos.js')
lista = dict(re.findall(r"(\w+): '(dato|preferencia|dispositivo)'", bloque.group(1)))

# Claves que aparecen en el código: literales en las llamadas que leen o escriben localStorage,
# constantes CLAVE_* y los valores de CLAVES (nombre interno -> clave) de datos.js
LLAMADAS = r"(?:localStorage\.(?:getItem|setItem|removeItem)|guardarTexto|leer|escribir)\(\s*'([A-Za-z0-9_-]+)'"
encontradas = {}
for archivo in sorted((RAIZ / 'js').glob('*.js')):
    texto = archivo.read_text(encoding='utf-8')
    for clave in re.findall(LLAMADAS, texto) + re.findall(r"const CLAVE_[A-Z_]+ = '([A-Za-z0-9_-]+)'", texto):
        encontradas.setdefault(clave, set()).add(archivo.name)
claves_internas = re.search(r'const CLAVES = \{(.*?)\};', datos, re.S)
for clave in re.findall(r":\s*'([A-Za-z0-9_-]+)'", claves_internas.group(1)):
    encontradas.setdefault(clave, set()).add('datos.js (CLAVES)')

# 'leer'/'escribir' también se usan en algún sitio para otras cosas; se ignoran las que no son claves
IGNORAR = set()
faltan = {c: f for c, f in encontradas.items() if c not in lista and c not in IGNORAR}

print(f'{len(encontradas)} claves en el código · {len(lista)} en CLAVES_APP '
      f'({sum(v != "dispositivo" for v in lista.values())} viajan en la copia, '
      f'{sum(v == "dispositivo" for v in lista.values())} del dispositivo)')
if faltan:
    for clave, archivos in sorted(faltan.items()):
        print(f'FALLA: la clave "{clave}" ({", ".join(sorted(archivos))}) no está en CLAVES_APP de js/datos.js')
    sys.exit(1)
print('PASA: todas las claves están en la lista central y la copia las incluye')
