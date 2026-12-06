// Filas que se deslizan hacia la izquierda para mostrar "Eliminar" (o Duplicar, Editar y Eliminar) (historial de gastos,
// desglose y operaciones de inversión). Estructura de cada fila:
//
//   <div class="mov" data-indice="3">
//       <div class="mov-acciones"> <button class="mov-accion" data-accion="eliminar" data-indice="3"> … </div>
//       <button class="mov-fila"> … </button>
//   </div>
//
// Al deslizar, la fila se mueve y el botón de debajo aparece poco a poco. Tocar la fila
// (sin deslizar) llama a alTocar; si estaba abierta, se cierra.

// Ancho de los botones de debajo: 76 (solo "Eliminar") o el que diga la fila en data-ancho-acciones
const anchoAcciones = mov => Number(mov.getAttribute('data-ancho-acciones')) || 76;

function moverFila(mov, desplazamiento, conTransicion) {
    const fila = mov.querySelector('.mov-fila');
    fila.style.transition = conTransicion ? '' : 'none';
    fila.style.transform = desplazamiento ? `translateX(${desplazamiento}px)` : '';
    // El botón aparece poco a poco según se desliza (0 = oculto, 1 = del todo)
    mov.style.setProperty('--progreso', Math.min(1, -desplazamiento / anchoAcciones(mov)).toFixed(3));
}

function abrirFila(mov) {
    mov.classList.add('abierto');
    mov.querySelectorAll('.mov-accion').forEach(b => b.removeAttribute('tabindex'));
    moverFila(mov, -anchoAcciones(mov), true);
}

function cerrarFila(mov) {
    mov.classList.remove('abierto');
    mov.querySelectorAll('.mov-accion').forEach(b => b.setAttribute('tabindex', '-1'));
    moverFila(mov, 0, true);
}

export function cerrarFilasAbiertas(excepto) {
    document.querySelectorAll('.mov.abierto').forEach(mov => { if (mov !== excepto) cerrarFila(mov); });
}

function conectarFila(mov, alTocar) {
    const fila = mov.querySelector('.mov-fila');
    let gesto = null; // { x, y, inicio, desplazamiento, horizontal, id }
    let ignorarClic = false;

    fila.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        gesto = { x: e.clientX, y: e.clientY, inicio: mov.classList.contains('abierto') ? -anchoAcciones(mov) : 0, desplazamiento: 0, horizontal: null, id: e.pointerId };
    });
    fila.addEventListener('pointermove', e => {
        if (!gesto || e.pointerId !== gesto.id) return;
        const dx = e.clientX - gesto.x;
        const dy = e.clientY - gesto.y;
        if (gesto.horizontal === null) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            gesto.horizontal = Math.abs(dx) > Math.abs(dy);
            if (!gesto.horizontal) { gesto = null; return; } // es un scroll vertical
            cerrarFilasAbiertas(mov);
            try { fila.setPointerCapture(e.pointerId); } catch (error) { /* sin captura */ }
        }
        // Hacia la izquierda hasta el ancho del botón (y un poco más, frenando); hacia la derecha, nada
        const ancho = anchoAcciones(mov);
        let x = gesto.inicio + dx;
        if (x < -ancho) x = -ancho + (x + ancho) * 0.3;
        gesto.desplazamiento = Math.min(0, x);
        moverFila(mov, gesto.desplazamiento, false);
    });
    const terminar = () => {
        if (!gesto) return;
        if (gesto.horizontal) {
            ignorarClic = true; // el navegador manda un clic al soltar: no debe contar como toque
            setTimeout(() => { ignorarClic = false; }, 50);
            if (gesto.desplazamiento < -anchoAcciones(mov) / 2.5) abrirFila(mov); else cerrarFila(mov);
        }
        gesto = null;
    };
    fila.addEventListener('pointerup', terminar);
    fila.addEventListener('pointercancel', terminar);

    fila.addEventListener('click', () => {
        if (ignorarClic) return;
        if (mov.classList.contains('abierto')) { cerrarFila(mov); return; }
        cerrarFilasAbiertas();
        alTocar(Number(mov.getAttribute('data-indice')));
    });
}

// alTocar(indice): tocar la fila · alAccion(accion, indice): pulsar su botón
export function conectarFilasDeslizables(contenedor, { alTocar, alAccion }) {
    contenedor.querySelectorAll('.mov').forEach(mov => conectarFila(mov, alTocar));
    contenedor.querySelectorAll('.mov-accion[data-accion]').forEach(boton => boton.addEventListener('click', () => {
        alAccion(boton.getAttribute('data-accion'), Number(boton.getAttribute('data-indice')));
    }));
}

// Tocar fuera de una fila abierta la cierra
document.addEventListener('pointerdown', e => { if (!e.target.closest('.mov.abierto')) cerrarFilasAbiertas(); });
