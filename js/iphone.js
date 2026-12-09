// Datos en iPhone/iPad. En iOS, los datos de la web en Safari y los de la app añadida a la pantalla de inicio son
// DISTINTOS, y Safari puede borrar los datos de las webs que no se usan en un tiempo. Por eso:
//  - Se pide almacenamiento persistente al abrir la app (en cualquier navegador que lo tenga).
//  - En Ajustes > Copia de seguridad, solo en iPhone/iPad, un aviso para instalarla y hacer copias a menudo.
//  - En Safari sin instalar, un aviso discreto una sola vez con los pasos (Compartir → Añadir a pantalla de inicio).

const CLAVE_VISTO = 'avisoInstalarVisto';

// iPadOS se presenta como un Mac: se distingue por la pantalla táctil
export const esIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const estaInstalada = () => navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

export async function pedirAlmacenamientoPersistente() {
    try {
        if (!navigator.storage || typeof navigator.storage.persist !== 'function') return false;
        if (typeof navigator.storage.persisted === 'function' && await navigator.storage.persisted()) return true;
        return await navigator.storage.persist();
    } catch (error) {
        return false; // navegador sin esta opción
    }
}

const ICONO_COMPARTIR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>';

// No se enseña encima de la bienvenida, del PIN, de un tutorial ni de una ventana abierta
function sePuedeAvisar() {
    const raiz = document.documentElement;
    if (raiz.classList.contains('bloqueada') || raiz.classList.contains('con-guia') || raiz.classList.contains('primera-vez')) return false;
    return !document.querySelector('.modal-overlay:not(.oculto)');
}

function mostrarAvisoInstalar() {
    const aviso = document.createElement('div');
    aviso.id = 'aviso-instalar';
    aviso.className = 'aviso-instalar';
    aviso.setAttribute('role', 'status');
    aviso.innerHTML = `<p class="aviso-instalar-texto"><b>Añade la app a la pantalla de inicio</b>
        <span>Toca <span class="aviso-instalar-icono">${ICONO_COMPARTIR}</span> Compartir y luego «Añadir a pantalla de inicio». Así Safari no borrará tus datos. Haz también copias a menudo.</span></p>
        <button type="button" id="aviso-instalar-cerrar" class="aviso-instalar-boton">Entendido</button>`;
    document.body.appendChild(aviso);
    try { localStorage.setItem(CLAVE_VISTO, '1'); } catch (error) { /* sin espacio */ }
    document.getElementById('aviso-instalar-cerrar').addEventListener('click', () => aviso.remove());
}

function avisarSiHaceFalta(intentos = 0) {
    let visto = null;
    try { visto = localStorage.getItem(CLAVE_VISTO); } catch (error) { return; }
    if (visto || !esIOS() || estaInstalada()) return;
    if (!sePuedeAvisar()) {
        if (intentos < 12) setTimeout(() => avisarSiHaceFalta(intentos + 1), 5000);
        return;
    }
    mostrarAvisoInstalar();
}

export function iniciarIphone() {
    pedirAlmacenamientoPersistente();
    const avisoCopias = document.getElementById('aviso-iphone-copias');
    if (avisoCopias) avisoCopias.classList.toggle('oculto', !esIOS());
    setTimeout(() => avisarSiHaceFalta(), 2500);
}
