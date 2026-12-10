# Vigilante de las pistas de la primera vez (para las pruebas con las pistas ACTIVADAS): se carga con
#   exec(open(os.path.join(S, 'vigilar_pistas.py'), encoding='utf-8').read())
# instalar_vigilante() tras cada recarga. En cada fotograma mira si la pista aparece, se cierra o se recoge, y si en
# ese momento algo del contenido (los mismos elementos, en coordenadas de la página) se ha movido. También anota si
# la pista tapa algún botón y si hay un toque en curso cuando aparece.
VIGILANTE = r"""(() => {
  if (window.__vp) return;
  const vp = window.__vp = { apariciones: [], cierres: 0, movidos: [], tapa: [], conToque: 0 };
  let tocando = 0;
  document.addEventListener('pointerdown', () => tocando++, true);
  const soltar = () => { tocando = Math.max(0, tocando - 1); };
  document.addEventListener('pointerup', soltar, true);
  document.addEventListener('pointercancel', soltar, true);
  const enFijo = e => { for (let x = e; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return true; return false; };
  const SEL = '[data-tarjeta], #r-ahorro, #lista-cuentas, #lista-gastos .mov, .g-nueva-combinada, .r-titulo, #r-donde, .g-sobra, .g-apartado';
  const estado = () => { const p = document.getElementById('pista'); if (!p || p.classList.contains('oculto') || p.parentElement === document.body) return 'no';
    return p.classList.contains('pista-cerrada') ? 'cerrada' : 'visible'; };
  const posiciones = () => { const m = new Map(); document.querySelectorAll(SEL).forEach(e => { if (e.closest('#pista') || !e.offsetParent) return;
    const r = e.getBoundingClientRect(); if (r.height) m.set(e, r.top + scrollY); }); return m; };
  let antes = estado(), pos = posiciones();
  const mirar = () => {
    const ahora = estado(), nuevas = posiciones();
    if (ahora !== antes) {
      if (ahora === 'visible') { vp.apariciones.push(document.getElementById('pista-texto').textContent); if (tocando) vp.conToque++;
        const p = document.getElementById('pista'); const r = p.getBoundingClientRect();
        if (getComputedStyle(p).position === 'fixed') vp.tapa.push('la pista es fija');
        document.querySelectorAll('button, a, input, [role=button]').forEach(b => { if (p.contains(b) || !b.offsetParent) return; const q = b.getBoundingClientRect();
          if (q.width && q.height && q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1 && !enFijo(b))
            vp.tapa.push(b.id || b.className || b.tagName); }); }
      if (ahora === 'cerrada') vp.cierres++;
      nuevas.forEach((y, e) => { if (pos.has(e) && Math.abs(pos.get(e) - y) > 1) vp.movidos.push(`${antes}→${ahora}: ${e.id || e.getAttribute('data-tarjeta') || e.className} ${Math.round(pos.get(e))}→${Math.round(y)}`); });
      antes = ahora;
    }
    pos = nuevas;
    requestAnimationFrame(mirar);
  };
  requestAnimationFrame(mirar);
})()"""

def instalar_vigilante():
    js(VIGILANTE)

def vigilante():
    return js("window.__vp ? { apariciones: window.__vp.apariciones, cierres: window.__vp.cierres, movidos: window.__vp.movidos, tapa: window.__vp.tapa, conToque: window.__vp.conToque } : null")

def pista_visible():
    return js("(() => { const p = document.getElementById('pista'); return !!(p && !p.classList.contains('oculto') && !p.classList.contains('pista-cerrada') && p.parentElement !== document.body && p.getClientRects().length); })()")

def esperar_pista(ms=5000):
    for _ in range(ms // 200):
        if pista_visible(): return True
        wait(200)
    return False

def comprobar_vigilante(check, donde):
    v = vigilante() or {}
    check(f'{donde}: la pista nunca mueve el contenido (al salir ni al cerrarse)', not v.get('movidos'), str(v.get('movidos', [])[:4]))
    check(f'{donde}: la pista no tapa ningún botón', not v.get('tapa'), str(v.get('tapa', [])[:4]))
    check(f'{donde}: no sale con un toque en curso', not v.get('conToque'), str(v.get('conToque')))
    return v
