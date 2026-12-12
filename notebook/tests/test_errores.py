"""Los errores típicos de quien no ha programado nunca dan un mensaje corto y útil, no el error de Python."""

import pytest

import coliseo_ayuda as ca


def mensaje(error):
    return ca.mensaje_para_error(error)


def test_hueco_sin_rellenar():
    assert "Falta rellenar el hueco" in mensaje(KeyError("___"))
    assert "Falta rellenar el hueco" in mensaje(AttributeError("'DataFrame' object has no attribute '___'"))


def test_una_variable_del_notebook_que_aun_no_existe():
    assert "Ejecuta antes las celdas de arriba" in mensaje(NameError("name 'modelo' is not defined", name="modelo"))


@pytest.mark.parametrize("palabra", ["LOBO", "hacha", "b", "bosque", "mi_fuerza"])
def test_una_palabra_sin_comillas(palabra):
    texto = mensaje(NameError(f"name '{palabra}' is not defined", name=palabra))
    assert "comillas" in texto and "celdas de arriba" not in texto


def test_una_columna_que_no_existe():
    assert "no tiene la columna «accion_ganadora»" in mensaje(KeyError("accion_ganadora"))


def test_un_metodo_mal_escrito():
    error = AttributeError("'DataFrame' object has no attribute 'drop_duplicate'", name="drop_duplicate", obj=None)
    assert "«drop_duplicate» no existe" in mensaje(error)


def test_parentesis_de_mas():
    assert "paréntesis" in mensaje(TypeError("'DataFrame' object is not callable"))


def test_comillas_o_parentesis_sin_cerrar():
    assert "comillas" in mensaje(SyntaxError("unterminated string literal"))


def test_vacios_al_separar_entrenamiento_y_test():
    assert "3.4" in mensaje(ValueError("Input y contains NaN."))


def test_un_error_de_coliseo_sale_tal_cual():
    assert mensaje(ca.ErrorColiseo("❌ Algo concreto.")) == "❌ Algo concreto."


@pytest.mark.parametrize("error", [ZeroDivisionError("x"), ValueError("otra cosa"), TypeError("otra cosa"),
                                   KeyError(3)])
def test_el_resto_de_errores_salen_como_siempre(error):
    assert mensaje(error) is None
