"""conectar() y enviar_modelo() contra una API falsa (docs/contratos.md §4)."""

import json

import pytest
import requests

import coliseo_ayuda as ca
from datos_prueba import con_etiqueta, filas_limpias


class Respuesta:
    def __init__(self, status_code, cuerpo):
        self.status_code = status_code
        self._cuerpo = cuerpo
        self.text = cuerpo if isinstance(cuerpo, str) else json.dumps(cuerpo)

    def json(self):
        if isinstance(self._cuerpo, str):
            raise ValueError("no es JSON")
        return self._cuerpo


@pytest.fixture(autouse=True)
def estado_limpio():
    ca.reiniciar_estado()


@pytest.fixture
def api(monkeypatch):
    """Guarda las peticiones y devuelve la respuesta que se le diga."""
    llamadas = []
    respuesta = {"get": Respuesta(200, {"equipo": "Lobos", "mensaje": "✅ Hola, equipo Lobos. ¡A por ello!"}),
                 "post": Respuesta(201, {"id": "x", "numero": 1, "nombre": "m", "mensaje": "✅ Modelo #1 recibido."})}

    def falso(metodo):
        def llamar(url, **kwargs):
            llamadas.append((metodo, url, kwargs))
            r = respuesta[metodo]
            if isinstance(r, Exception):
                raise r
            return r
        return llamar

    monkeypatch.setattr(requests, "get", falso("get"))
    monkeypatch.setattr(requests, "post", falso("post"))
    return llamadas, respuesta


@pytest.fixture(scope="module")
def modelo():
    df = con_etiqueta(filas_limpias(300))
    return ca.entrenar("arbol", ca.preparar_entradas(df), df["accion_ganadora"], max_depth=3)


def test_conectar_ok(capsys, api):
    llamadas, _ = api
    assert ca.conectar(" lobo-7342 ") is None
    assert ca._estado["codigo"] == "LOBO-7342" and ca._estado["equipo"] == "Lobos"
    metodo, url, kwargs = llamadas[0]
    assert metodo == "get" and url == ca.URL_WEB + "/api/v1/equipo"
    assert kwargs["headers"]["X-Codigo-Equipo"] == "LOBO-7342"
    assert "timeout" in kwargs
    assert "✅ Hola, equipo Lobos" in capsys.readouterr().out


@pytest.mark.parametrize("escrito", ["águila-1234", "AGUILA–1234", "AGUILA—1234", "AGUILA-1234\u200b", " Águila - 1234 "])
def test_conectar_arregla_acentos_guiones_y_espacios(capsys, api, escrito):
    llamadas, _ = api
    ca.conectar(escrito)
    assert llamadas[-1][2]["headers"]["X-Codigo-Equipo"] == "AGUILA-1234"


def test_conectar_con_caracteres_imposibles_no_lanza_errores(capsys, api):
    llamadas, _ = api
    ca.conectar("LOBO-7342 🐺")
    assert "❌" in capsys.readouterr().out or llamadas


def test_conectar_con_un_codigo_que_no_existe(capsys, api):
    _, respuesta = api
    respuesta["get"] = Respuesta(401, {"mensaje": "❌ Ese código de equipo no existe. Revísalo en la web."})
    ca.conectar("LOBO-0000")
    assert ca._estado["codigo"] is None
    assert "❌ Ese código de equipo no existe" in capsys.readouterr().out


def test_conectar_sin_rellenar_el_hueco(capsys, api):
    llamadas, _ = api
    ca.conectar("___")
    assert not llamadas
    assert "código" in capsys.readouterr().out


def test_conectar_sin_internet(capsys, api):
    _, respuesta = api
    respuesta["get"] = requests.ConnectionError("sin red")
    ca.conectar("LOBO-7342")
    assert ca._estado["codigo"] is None
    assert "❌" in capsys.readouterr().out


def test_enviar_sin_conectar_antes(capsys, api, modelo):
    llamadas, _ = api
    ca.enviar_modelo(modelo, "mi-arbol")
    assert not llamadas
    assert "conectar" in capsys.readouterr().out


def test_enviar_ok(capsys, api, modelo):
    llamadas, _ = api
    ca.conectar("LOBO-7342")
    capsys.readouterr()
    assert ca.enviar_modelo(modelo, "mi-arbol") is None

    metodo, url, kwargs = llamadas[-1]
    assert metodo == "post" and url == ca.URL_WEB + "/api/v1/modelos"
    assert kwargs["headers"]["X-Codigo-Equipo"] == "LOBO-7342"
    assert kwargs["headers"]["Content-Type"] == "application/json"
    enviado = json.loads(kwargs["data"])
    assert enviado == ca.exportar_modelo(modelo, "mi-arbol")
    assert "✅ Modelo #1 recibido." in capsys.readouterr().out


@pytest.mark.parametrize("codigo,mensaje", [
    (403, "⛔ El mercado está cerrado: ya no se pueden enviar modelos."),
    (413, "❌ El modelo es demasiado grande."),
    (422, "❌ Las columnas no coinciden con las de la arena. Usa preparar_entradas()."),
    (429, "⏳ Espera un poco antes de volver a enviar."),
])
def test_enviar_muestra_el_mensaje_de_la_api_tal_cual(capsys, api, modelo, codigo, mensaje):
    _, respuesta = api
    ca.conectar("LOBO-7342")
    capsys.readouterr()
    respuesta["post"] = Respuesta(codigo, {"mensaje": mensaje})
    ca.enviar_modelo(modelo)
    assert mensaje in capsys.readouterr().out


def test_enviar_un_modelo_que_el_servidor_rechaza_por_grande_aunque_no_responda_json(capsys, api, modelo):
    _, respuesta = api
    ca.conectar("LOBO-7342")
    capsys.readouterr()
    respuesta["post"] = Respuesta(413, "<html>413 Request Entity Too Large</html>")
    ca.enviar_modelo(modelo)
    assert "demasiado grande" in capsys.readouterr().out


@pytest.mark.parametrize("fallo", [
    requests.ConnectionError("sin red"), requests.Timeout("lento"), Respuesta(502, "<html>Bad gateway</html>"),
])
def test_enviar_con_la_web_caida_no_lanza_errores(capsys, api, modelo, fallo):
    _, respuesta = api
    ca.conectar("LOBO-7342")
    capsys.readouterr()
    respuesta["post"] = fallo
    ca.enviar_modelo(modelo)
    salida = capsys.readouterr().out
    assert "❌" in salida and "otra vez" in salida
