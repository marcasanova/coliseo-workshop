"""El notebook entero: que esté al día con construir.py y que la solución se ejecute de principio a fin."""

import json
import re
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import nbformat
import pytest
from nbclient import NotebookClient

import construir
import coliseo_ayuda as ca
import recorrer

CARPETA = Path(construir.__file__).parent
CSV = CARPETA.parent / "apps" / "web" / "public" / "datos" / "combates_coliseo.csv"
# Las gráficas como en Colab: dentro del notebook.
INLINE = "module://matplotlib_inline.backend_inline"


def ejecutar(nb, **opciones):
    NotebookClient(nb, timeout=300, kernel_name="python3", resources={"metadata": {"path": str(CARPETA)}},
                   **opciones).execute()
    return nb


def texto_de(salidas):
    """Todo lo que ha sacado una celda, como lo vería el alumno."""
    return "".join(salida["text"] if "text" in salida else json.dumps(salida.get("data", {}), ensure_ascii=False)
                   for salida in salidas)


def test_una_linea_partida_en_dos_salidas_se_lee_entera():
    """Jupyter a veces parte lo que se imprime en dos salidas seguidas: se tiene que leer igual."""
    partida = [nbformat.v4.new_output("stream", name="stdout", text="Filas antes:  "),
               nbformat.v4.new_output("stream", name="stdout", text=" 56304\n")]
    assert texto_de(partida) == "Filas antes:   56304\n"


def test_el_notebook_de_los_alumnos_esta_al_dia_con_construir():
    en_disco = json.loads((CARPETA / "Coliseo.ipynb").read_text(encoding="utf-8"))
    assert en_disco == construir.notebook(False), "Coliseo.ipynb está viejo: ejecuta «uv run python construir.py»"


def test_el_de_los_alumnos_tiene_huecos_y_la_solucion_no():
    def codigo(solucion):
        return [c["source"] for c in construir.notebook(solucion)["cells"] if c["cell_type"] == "code"]

    # Sin la primera celda, la del código de ayuda
    alumno = ["".join(fuente) for fuente in codigo(False)][1:]
    solucion = ["".join(fuente) for fuente in codigo(True)][1:]
    assert sum("___" in celda for celda in alumno) >= 7
    assert not any("___" in celda or "⟦" in celda for celda in solucion)
    assert not any("⟦" in celda for celda in alumno)


def test_los_huecos_van_entre_comillas_o_como_metodo():
    """En Colab, ___ suelto es una variable de IPython (la penúltima salida): no daría el aviso de hueco."""
    for celda in construir.CELDAS[3:]:
        if celda["tipo"] == "code":
            sueltos = re.findall(r'(?<![."_])___(?![_"])', construir.rellenar(celda["texto"], solucion=False))
            assert not sueltos, celda["texto"]


def test_la_primera_celda_de_codigo_es_el_codigo_de_ayuda_plegado():
    celda = next(c for c in construir.notebook(False)["cells"] if c["cell_type"] == "code")
    assert celda["source"][0].startswith("#@title")
    assert celda["metadata"] == {"cellView": "form"}
    assert "def comprobar(" in "".join(celda["source"])


# Emojis y símbolos de colores. Solo se permiten los que dicen algo: ✅ bien, ❌ mal, ⚠️ aviso y ⏳ espera.
EMOJI = re.compile("[\u2300-\u23ff\u2600-\u27bf\u2b00-\u2bff\U0001f000-\U0001faff]")
EMOJIS_QUE_DICEN_ALGO = {"✅", "❌", "⚠", "⏳"}


@pytest.mark.parametrize("solucion", [False, True])
def test_el_notebook_solo_lleva_los_emojis_que_dicen_algo(solucion):
    for celda in construir.notebook(solucion)["cells"]:
        texto = "".join(celda["source"])
        de_adorno = set(EMOJI.findall(texto)) - EMOJIS_QUE_DICEN_ALGO
        assert not de_adorno, f"Emojis de adorno {de_adorno} en la celda:\n{texto[:300]}"


def test_el_notebook_nunca_anuncia_la_trampa():
    texto = json.dumps(construir.notebook(False), ensure_ascii=False).lower()
    assert "trampa" not in texto


def test_las_dudas_se_preguntan_a_los_profes_y_no_a_gemini():
    texto = json.dumps(construir.notebook(False), ensure_ascii=False)
    assert "gemini" not in texto.lower()
    assert "preguntadnos a nosotros" in texto


def test_no_dice_que_algoritmo_acierta_mas_para_que_prueben_los_tres():
    texto = json.dumps(construir.notebook(False), ensure_ascii=False).lower()
    assert "el que más acierta" not in texto


class ApiFalsa(BaseHTTPRequestHandler):
    """La API del notebook (docs/contratos.md §4), solo con lo necesario para el test."""

    recibidos = []

    def responder(self, estado, cuerpo):
        datos = json.dumps(cuerpo).encode("utf-8")
        self.send_response(estado)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def do_GET(self):
        if self.headers.get("X-Codigo-Equipo") != "LOBO-7342":
            return self.responder(401, {"mensaje": "❌ Ese código de equipo no existe. Revísalo en la web."})
        self.responder(200, {"equipo": "Lobos", "mensaje": "✅ Hola, equipo Lobos. ¡A por ello!"})

    def do_POST(self):
        longitud = int(self.headers["Content-Length"])
        ApiFalsa.recibidos.append(json.loads(self.rfile.read(longitud)))
        self.responder(201, {"id": "x", "numero": 1, "nombre": "mi-modelo", "mensaje": "✅ Modelo #1 recibido."})

    def log_message(self, *args):
        pass


@pytest.fixture
def api_falsa():
    ApiFalsa.recibidos = []
    servidor = HTTPServer(("127.0.0.1", 0), ApiFalsa)  # solo en local, en un puerto libre
    hilo = threading.Thread(target=servidor.serve_forever, daemon=True)
    hilo.start()
    yield f"http://127.0.0.1:{servidor.server_port}"
    servidor.shutdown()


@pytest.mark.lento
def test_la_solucion_se_ejecuta_entera_y_envia_un_modelo_valido(monkeypatch, api_falsa):
    assert CSV.exists(), f"Falta el CSV público en {CSV}"
    monkeypatch.setenv("COLISEO_URL_WEB", api_falsa)
    monkeypatch.setenv("COLISEO_URL_DATOS", str(CSV))
    monkeypatch.setenv("COLISEO_CODIGO_EQUIPO", "LOBO-7342")
    monkeypatch.setenv("MPLBACKEND", INLINE)

    nb = nbformat.reads(json.dumps(construir.notebook(solucion=True)), as_version=4)
    # La celda de los duplicados se ejecuta dos veces, como hará más de uno.
    duplicados = next(i for i, c in enumerate(nb.cells) if c.source.startswith("df_antes = copia_para_comparar(df)"))
    nb.cells.insert(duplicados + 1, nbformat.v4.new_code_cell(nb.cells[duplicados].source))
    ejecutar(nb)

    salidas = {}
    for celda in nb.cells:
        if celda.cell_type != "code":
            continue
        for salida in celda.outputs:
            assert salida.output_type != "error", f"Error en la celda:\n{celda.source}\n{salida}"
            assert salida.get("name") != "stderr", f"Avisos en la celda:\n{celda.source}\n{salida.text}"
        salidas[celda.source] = salidas.get(celda.source, "") + texto_de(celda.outputs)

    def celdas_que_llaman(funcion):
        """Las celdas con una línea que empieza por la llamada (no la de preparación, que la define)."""
        return [fuente for fuente in salidas if any(linea.startswith(funcion + "(") for linea in fuente.splitlines())]

    comprobaciones = celdas_que_llaman("comprobar")
    assert len(comprobaciones) == 8
    for fuente in comprobaciones:
        assert "✅" in salidas[fuente] and "❌" not in salidas[fuente], f"{fuente}\n{salidas[fuente]}"
    (conectar,) = celdas_que_llaman("conectar")
    assert "✅ Hola, equipo Lobos" in salidas[conectar]
    (enviar,) = celdas_que_llaman("enviar_modelo")
    assert "✅ Modelo #1 recibido." in salidas[enviar]

    # Aunque se ejecutó dos veces, la copia conserva las filas repetidas para la pista.
    assert salidas[nb.cells[duplicados].source].count("Filas antes:   56304") == 2
    pista = next(f for f in salidas if "repetidas = df_antes[df_antes.duplicated()]" in f)
    assert '"text/plain": "mi_arma\\nhacha' in salidas[pista]

    # El modelo que llega a la web cumple el contrato y da probabilidades que suman 1
    (modelo,) = ApiFalsa.recibidos
    assert modelo["formato"] == "coliseo-modelo/1" and modelo["algoritmo"] == "bosque"
    assert modelo["columnas"] == ca.COLUMNAS and modelo["clases"] == ca.CLASES
    assert modelo["parametros"] == {"max_depth": 6, "n_estimators": 30}
    assert modelo["metricas"]["acierto_test"] > 0.6
    assert sum(recorrer.probabilidades(modelo, [0.0] * 46)) == pytest.approx(1)


@pytest.mark.lento
def test_el_de_los_alumnos_sin_rellenar_no_da_errores_en_rojo_por_los_huecos(monkeypatch, api_falsa):
    """Si ejecutan una celda sin rellenar el hueco, ven un mensaje corto, no el error de Python.
    Y las celdas de después, que fallan porque falta algo de antes, tampoco dan errores en rojo."""
    monkeypatch.setenv("COLISEO_URL_WEB", api_falsa)
    monkeypatch.setenv("COLISEO_URL_DATOS", str(CSV))
    monkeypatch.setenv("MPLBACKEND", INLINE)

    nb = ejecutar(nbformat.reads(json.dumps(construir.notebook(solucion=False)), as_version=4), allow_errors=True)

    for celda in nb.cells:
        if celda.cell_type != "code":
            continue
        texto = "".join(salida.get("text", "") for salida in celda.outputs)
        for salida in celda.outputs:
            assert salida.output_type != "error", f"Error en rojo en la celda:\n{celda.source}\n{salida}"
        if "___" in celda.source and '"___"' not in celda.source:
            assert "Falta rellenar el hueco ___" in texto, celda.source
    assert not ApiFalsa.recibidos  # sin código de equipo no se envía nada


@pytest.mark.lento
@pytest.mark.parametrize("codigo,esperado", [
    ('CODIGO_EQUIPO = "LOBO-7342', "comillas y los paréntesis"),
    ("ARMA_ELEGIDA = hacha", "¿Faltan las comillas?"),
    ("import pandas as pd\ndf = pd.DataFrame({'a': [1, 1]})\ndf.drop_duplicate()", "«drop_duplicate» no existe"),
    ("import pandas as pd\ndf = pd.DataFrame({'a': [1, 1]})\ndf = df.drop_duplicates()()", "Sobran unos paréntesis"),
    ("modelo", "«modelo» todavía no existe"),
])
def test_los_errores_tipicos_dan_un_mensaje_corto_en_el_kernel(codigo, esperado):
    """Lo mismo que test_errores.py, pero de verdad: en un kernel de IPython, con la celda de preparación."""
    preparacion = construir.notebook(solucion=False)["cells"][2]
    nb = nbformat.v4.new_notebook(cells=[nbformat.v4.new_code_cell("".join(preparacion["source"])),
                                         nbformat.v4.new_code_cell(codigo)])
    ejecutar(nb, allow_errors=True)
    salidas = nb.cells[1].outputs
    assert not [s for s in salidas if s.output_type == "error"], salidas
    assert esperado in "".join(s.get("text", "") for s in salidas)


@pytest.mark.lento
def test_un_error_de_verdad_sigue_saliendo_entero_y_se_puede_ver_con_tb():
    preparacion = construir.notebook(solucion=False)["cells"][2]
    nb = nbformat.v4.new_notebook(cells=[nbformat.v4.new_code_cell("".join(preparacion["source"])),
                                         nbformat.v4.new_code_cell("1 / 0"),
                                         nbformat.v4.new_code_cell("modelo"),
                                         nbformat.v4.new_code_cell("%tb")])
    ejecutar(nb, allow_errors=True)
    assert nb.cells[1].outputs[0].ename == "ZeroDivisionError"
    assert "NameError" in json.dumps(nb.cells[3].outputs)
