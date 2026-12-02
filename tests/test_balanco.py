import pandas as pd
import pytest

from eletromobilidade.balanco import COLUNAS, achar_planilha, carregar_balanco, conferir, tabela_transportes


def _bloco(titulo, eletricidade, total):
    return [(titulo, None, None, "UNIDADE: mil tep"), ("FONTES", 2019, 2020, 2021),
            ("ELETRICIDADE", *eletricidade), ("TOTAL", *total), (None,) * 4]


def _planilha(ferroviario=(100, 90, 80)):
    percentual = [("SETOR DE TRANSPORTES", None, None, "UNIDADE: %"), ("FONTES", 2019, 2020, 2021), (None,) * 4]
    return (_bloco("SETOR DE TRANSPORTES", (100, 91, 84), (900, 1000, 1100)) + percentual
            + _bloco("SETOR DE TRANSPORTES - RODOVIÁRIO", (0, 1, 4), (800, 900, 1000))
            + _bloco("SETOR DE TRANSPORTES - FERROVIÁRIO", ferroviario, (90, 90, 90)))


def test_le_pelo_titulo_e_so_a_partir_de_2020():
    assert tabela_transportes(_planilha()).values.tolist() == [[2020, 1000, 900, 91, 1, 90],
                                                            [2021, 1100, 1000, 84, 4, 80]]


def test_falha_se_os_modos_nao_somam_o_setor_ou_se_falta_tabela():
    with pytest.raises(ValueError, match="soma"):
        tabela_transportes(_planilha(ferroviario=(100, 50, 80)))
    with pytest.raises(ValueError, match="RODOVIÁRIO"):
        tabela_transportes(_bloco("SETOR DE TRANSPORTES", (1, 1, 1), (9, 9, 9)))


def test_falha_com_ano_faltando():
    with pytest.raises(ValueError, match="Anos"):
        conferir(pd.DataFrame([[2020, 9, 8, 1, 0, 1], [2022, 9, 8, 1, 0, 1]], columns=COLUNAS))


def test_acha_o_link_do_capitulo_3():
    html = ('<a href="/x/Cap&#237;tulo 2 (a) - 1970 a 2025.xlsx">2</a>'
            '<a href="/x/Cap&#237;tulo 3 (Consumo de Energia por Setor) - 1970 a 2025.xlsx">3</a>')
    assert achar_planilha(html).startswith("https://www.epe.gov.br/x/Capítulo 3 ")
    with pytest.raises(ValueError, match="Capítulo 3"):
        achar_planilha("<a href='/x/outro.xlsx'>x</a>")


def test_instantaneo_bate_com_o_ben_2026():
    """Relatório Síntese do BEN 2026: 99,2 Mtep no setor e 745 GWh no rodoviário em 2025."""
    b = carregar_balanco().set_index("ano")
    assert b.index.min() == 2020
    assert round(b.loc[2025, "consumo_total"] / 1000, 1) == 99.2
    # a tabela 3.6.1.b do BEN publica 0,069% de eletricidade no rodoviário em 2025
    assert round(100 * b.loc[2025, "eletricidade_rodoviario"] / b.loc[2025, "consumo_rodoviario"], 3) == 0.069
    assert b.loc[2025, "eletricidade_rodoviario"] / 0.086 == pytest.approx(745, abs=1)
