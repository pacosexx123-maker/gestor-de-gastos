import http.server, functools, pathlib, sys

APP = pathlib.Path(sys.argv[1])
EXTRA = pathlib.Path(__file__).parent


class Manejador(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        nombre = path.split('?')[0].lstrip('/')
        if nombre.startswith('__'):
            return str(EXTRA / nombre[2:])
        return super().translate_path(path)

    def log_message(self, *a):
        pass


class Servidor(http.server.ThreadingHTTPServer):
    request_queue_size = 256  # varios navegadores a la vez (WebKit y Chromium) cargando todos los módulos
    daemon_threads = True


Servidor(('127.0.0.1', int(sys.argv[2])), functools.partial(Manejador, directory=str(APP))).serve_forever()
