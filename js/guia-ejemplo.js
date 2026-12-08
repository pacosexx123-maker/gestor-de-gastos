// Capa temporal sobre localStorage para los tutoriales (guia.js). Se carga antes que nada (script normal en la
// cabecera de index.html), así que los módulos leen los datos de ejemplo como si fueran los suyos.
//
// Mientras un tutorial está en marcha, lo que la app escribe se queda en memoria y no llega a guardarse:
//  - Con datos de ejemplo (la app no tenía bastantes datos para enseñar algo), guia.js deja en sessionStorage
//    'guiaEjemplo' y recarga la app: aquí se ponen los datos de ejemplo en lugar de los guardados.
//    Al terminar se quita y se vuelve a recargar con los datos de verdad. Si se cierra la app a medias, la
//    capa se pierde con la pestaña: los datos de ejemplo nunca se escriben ni van en la copia.
//  - Con los datos de la persona, guia.js activa la capa sin recargar (window.capaGuia.activar()).
// Solo pasan a localStorage las claves de lo ya visto (tutoriales, pistas, bienvenida).
//
// 'guiaSinBloqueo': recarga pedida por un tutorial hace un momento con la app desbloqueada; no se vuelve a
// pedir el PIN (solo vale unos segundos y una vez).
(function () {
    var proto = Storage.prototype;
    var real = { get: proto.getItem, set: proto.setItem, quitar: proto.removeItem };
    var PASAN = { tutorialesVistos: 1, pistasVistas: 1, mostrarPistas: 1, bienvenidaVista: 1, configInicialVista: 1 };
    var capa = null; // { escritas: {clave: valor | null}, ejemplo: {clave: valor}, ocultas: {clave: 1} }

    function enCapa(almacen, clave) {
        return capa && almacen === window.localStorage && !PASAN[clave];
    }
    proto.getItem = function (clave) {
        clave = String(clave);
        if (enCapa(this, clave)) {
            if (Object.prototype.hasOwnProperty.call(capa.escritas, clave)) return capa.escritas[clave];
            if (Object.prototype.hasOwnProperty.call(capa.ejemplo, clave)) return capa.ejemplo[clave];
            if (capa.ocultas[clave]) return null;
        }
        return real.get.call(this, clave);
    };
    proto.setItem = function (clave, valor) {
        clave = String(clave);
        if (enCapa(this, clave)) { capa.escritas[clave] = String(valor); return; }
        return real.set.call(this, clave, valor);
    };
    proto.removeItem = function (clave) {
        clave = String(clave);
        if (enCapa(this, clave)) { capa.escritas[clave] = null; return; }
        return real.quitar.call(this, clave);
    };

    window.capaGuia = {
        activar: function (datos) {
            datos = datos || {};
            var ocultas = {};
            (datos.ocultas || []).forEach(function (c) { ocultas[c] = 1; });
            capa = { escritas: {}, ejemplo: datos.valores || {}, ocultas: ocultas };
        },
        // Devuelve las claves que la app ha intentado cambiar
        desactivar: function () {
            var escritas = capa ? Object.keys(capa.escritas) : [];
            capa = null;
            return escritas;
        },
        activa: function () { return !!capa; },
        conEjemplo: function () { return !!capa && Object.keys(capa.ejemplo).length > 0; },
        // Para leer lo guardado de verdad mientras la capa está puesta
        leerReal: function (clave) { return real.get.call(window.localStorage, clave); }
    };

    try {
        var datos = JSON.parse(sessionStorage.getItem('guiaEjemplo') || 'null');
        if (datos && datos.valores) window.capaGuia.activar(datos);
        var sinBloqueo = Number(sessionStorage.getItem('guiaSinBloqueo'));
        sessionStorage.removeItem('guiaSinBloqueo');
        if (sinBloqueo && Date.now() - sinBloqueo < 20000) document.documentElement.classList.add('guia-sin-bloqueo');
    } catch (e) { /* sin acceso */ }
})();
