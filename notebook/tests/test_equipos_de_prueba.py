"""equipos_de_prueba.py contra una web falsa: entrar con el código, forjar y enviar el modelo."""

import json
import re
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

import coliseo_ayuda as ca
import equipos_de_prueba as ep
from datos_prueba import con_etiqueta, filas_limpias

CODIGOS = {"LOBO-1111": "Prueba 1", "OSO-2222": "Prueba 2"}


class WebFalsa(BaseHTTPRequestHandler):
    """Solo lo que usa el script: POST /api/sesion, PUT /api/equipo/forja y POST /api/v1/modelos."""

    forjas = {}
    modelos = {}
    fase_abierta = True

    def responder(self, estado, cuerpo, cabeceras=()):
        datos = json.dumps(cuerpo).encode("utf-8")
        self.send_response(estado)
        self.send_header("Content-Type", "application/json")
        for clave, valor in cabeceras:
            self.send_header(clave, valor)
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def cuerpo(self):
        return json.loads(self.rfile.read(int(self.headers["Content-Length"])))

    def equipo_de_la_cookie(self):
        galleta = re.search(r"coliseo_sesion=([A-Z]+-\d{4})", self.headers.get("Cookie", ""))
        return galleta and galleta.group(1)

    def do_POST(self):
        if self.path == "/api/sesion":
            codigo = self.cuerpo().get("codigo")
            if codigo not in CODIGOS:
                return self.responder(401, {"mensaje": "❌ Ese código de equipo no existe. Revísalo y vuelve a probar."})
            return self.responder(200, {"equipo": CODIGOS[codigo], "mensaje": f"✅ Hola, equipo {CODIGOS[codigo]}."},
                                  [("Set-Cookie", f"coliseo_sesion={codigo}; Path=/; HttpOnly")])
        if self.path == "/api/v1/modelos":
            codigo = self.headers.get("X-Codigo-Equipo")
            if codigo not in CODIGOS:
                return self.responder(401, {"mensaje": "❌ Ese código de equipo no existe."})
            if not WebFalsa.fase_abierta:
                return self.responder(403, {"mensaje": "⛔ El mercado está cerrado: ya no se pueden enviar modelos."})
            modelo = self.cuerpo()
            assert modelo["formato"] == "coliseo-modelo/1" and modelo["columnas"] == ca.COLUMNAS
            WebFalsa.modelos.setdefault(codigo, []).append(modelo)
            numero = len(WebFalsa.modelos[codigo])
            return self.responder(201, {"id": "x", "numero": numero, "nombre": modelo["nombre"],
                                        "mensaje": f"✅ Modelo #{numero} «{modelo['nombre']}» recibido."})
        self.responder(404, {"mensaje": "no existe"})

    def do_PUT(self):
        codigo = self.equipo_de_la_cookie()
        if self.path != "/api/equipo/forja" or codigo not in CODIGOS:
            return self.responder(401, {"mensaje": "🔒 Entra con el código de tu equipo."})
        if not WebFalsa.fase_abierta:
            return self.responder(403, {"mensaje": "⛔ Ya no se puede forjar."})
        forja = self.cuerpo()
        WebFalsa.forjas[codigo] = forja
        self.responder(200, {"forja": forja, "mensaje": f"✅ Forja guardada: «{forja['nombre']}» está listo para luchar."})

    def log_message(self, *args):
        pass


@pytest.fixture
def web():
    WebFalsa.forjas, WebFalsa.modelos, WebFalsa.fase_abierta = {}, {}, True
    servidor = HTTPServer(("127.0.0.1", 0), WebFalsa)
    hilo = threading.Thread(target=servidor.serve_forever, daemon=True)
    hilo.start()
    yield f"http://127.0.0.1:{servidor.server_port}"
    servidor.shutdown()


@pytest.fixture(scope="module")
def datos():
    return con_etiqueta(filas_limpias(400))


RECETAS_RAPIDAS = [
    ep.Receta("arbol", {"max_depth": 3}, "Crixo", "espada", "media", {"fuerza": 2, "velocidad": 2, "defensa": 1}),
    ep.Receta("bosque", {"max_depth": 3, "n_estimators": 3}, "Flamma", "lanza", "ligera",
              {"fuerza": 0, "velocidad": 5, "defensa": 0}),
]


def test_cada_equipo_entra_con_su_codigo_forja_y_envia_un_modelo(web, datos, capsys):
    resultados = ep.preparar(["LOBO-1111", "OSO-2222"], web, datos, RECETAS_RAPIDAS)

    assert [r.ok for r in resultados] == [True, True]
    assert WebFalsa.forjas["LOBO-1111"]["nombre"] == "Crixo"
    assert WebFalsa.forjas["LOBO-1111"]["arma"] == "espada"
    assert WebFalsa.forjas["OSO-2222"]["nombre"] == "Flamma"
    assert WebFalsa.forjas["OSO-2222"]["puntos"] == {"fuerza": 0, "velocidad": 5, "defensa": 0}
    assert [m["algoritmo"] for m in WebFalsa.modelos["LOBO-1111"]] == ["arbol"]
    assert [m["algoritmo"] for m in WebFalsa.modelos["OSO-2222"]] == ["bosque"]
    # Con su acierto en el test, como los que envía el notebook.
    assert 0 < WebFalsa.modelos["LOBO-1111"][0]["metricas"]["acierto_test"] < 1
    salida = capsys.readouterr().out
    assert "✅ Hola, equipo Prueba 1." in salida
    assert "✅ Modelo #1 «prueba-bosque-3x3» recibido." in salida


def test_un_codigo_mal_copiado_se_dice_y_los_demas_siguen(web, datos, capsys):
    resultados = ep.preparar(["LOBO-0000", "OSO-2222"], web, datos, RECETAS_RAPIDAS)

    assert [(r.codigo, r.ok) for r in resultados] == [("LOBO-0000", False), ("OSO-2222", True)]
    assert "LOBO-0000" not in WebFalsa.forjas and "LOBO-0000" not in WebFalsa.modelos
    # El que queda se lleva la primera receta: no se salta ninguna.
    assert WebFalsa.forjas["OSO-2222"]["nombre"] == "Crixo"
    assert "❌ Ese código de equipo no existe" in capsys.readouterr().out


def test_fuera_del_entrenamiento_lo_dice_y_no_sale_bien(web, datos, capsys):
    WebFalsa.fase_abierta = False
    resultados = ep.preparar(["LOBO-1111"], web, datos, RECETAS_RAPIDAS)

    assert [r.ok for r in resultados] == [False]
    assert "⛔ Ya no se puede forjar." in capsys.readouterr().out


def test_con_mas_equipos_que_recetas_vuelve_a_empezar_por_la_primera(web, datos):
    CODIGOS["GALLO-3333"] = "Prueba 3"
    try:
        ep.preparar(["LOBO-1111", "OSO-2222", "GALLO-3333"], web, datos, RECETAS_RAPIDAS)
    finally:
        del CODIGOS["GALLO-3333"]
    assert WebFalsa.forjas["GALLO-3333"]["nombre"] == "Crixo"


def test_lee_los_codigos_de_un_archivo_sin_lineas_vacias_ni_comentarios(tmp_path):
    archivo = tmp_path / "codigos.txt"
    archivo.write_text("# los de prueba\n lobo-1111 \n\nOSO-2222\n", encoding="utf-8")
    assert ep.leer_codigos(archivo) == ["LOBO-1111", "OSO-2222"]


def test_las_recetas_son_ocho_y_distintas_con_los_tres_algoritmos():
    recetas = ep.RECETAS
    assert len(recetas) == 8
    assert {r.algoritmo for r in recetas} == {"arbol", "bosque", "boosting"}
    assert len({(r.algoritmo, tuple(sorted(r.parametros.items()))) for r in recetas}) == 8
    assert len({(r.arma, r.armadura) for r in recetas}) >= 6
    assert len({r.nombre for r in recetas}) == 8


@pytest.mark.parametrize("receta", ep.RECETAS, ids=lambda r: r.nombre)
def test_cada_receta_es_una_forja_y_un_modelo_que_acepta_la_web(receta):
    assert receta.arma in {"espada", "lanza", "hacha", "tridente"}
    assert receta.armadura in {"ligera", "media", "pesada"}
    assert sum(receta.puntos.values()) == 5 and min(receta.puntos.values()) >= 0
    assert set(receta.puntos) == {"fuerza", "velocidad", "defensa"}
    assert 1 <= len(receta.nombre) <= 30
    assert re.fullmatch(r"#[0-9a-f]{6}", receta.color1) and re.fullmatch(r"#[0-9a-f]{6}", receta.color2)
    for clave, valor in receta.parametros.items():
        assert valor <= ca.LIMITES[receta.algoritmo][clave]
