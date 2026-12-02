"""Energia nos transportes, do Balanço Energético Nacional (BEN, EPE).

Fonte: planilha "Capítulo 3 (Consumo de Energia por Setor)" das séries históricas
completas do BEN. O consumo do setor sai da tabela 3.6.a e o dos modos, da 3.6.1.a
(rodoviário) e da 3.6.2.a (ferroviário), em mil tep. Fica num instantâneo
versionado em ``dados/ben_transportes.csv`` (comando ``balanco``).

O nome do arquivo muda a cada edição ("1970 a 2025"), então o link é procurado na
página. As tabelas são achadas pelo título, não pela linha, e a leitura falha se a
eletricidade do setor não for a soma dos dois modos que a consomem.

A série começa em 2020, como a da base e como o consumo de eletricidade no
rodoviário, que o BEN passou a apresentar a partir desse ano.
"""

from __future__ import annotations

import io
from pathlib import Path
from urllib.parse import unquote, urljoin

import openpyxl
import pandas as pd
from bs4 import BeautifulSoup

URL_PAGINA = "https://www.epe.gov.br/pt/publicacoes-dados-abertos/publicacoes/BEN-Series-Historicas-Completas"
BALANCO_PADRAO = Path(__file__).parent / "dados" / "ben_transportes.csv"
PRIMEIRO_ANO = 2020
COLUNAS = ["ano", "consumo_total", "consumo_rodoviario", "eletricidade", "eletricidade_rodoviario",
           "eletricidade_ferroviario"]
TITULOS = {"setor": "SETOR DE TRANSPORTES", "rodoviario": "SETOR DE TRANSPORTES - RODOVIÁRIO",
           "ferroviario": "SETOR DE TRANSPORTES - FERROVIÁRIO"}
TOLERANCIA = 0.01  # mil tep


def _textos(linha) -> list[str]:
    return [str(c).strip() for c in linha if isinstance(c, str) and c.strip()]


def _tabela(linhas: list[tuple], titulo: str) -> dict[str, dict[int, float]]:
    """Linhas da tabela em mil tep com o título dado: {fonte: {ano: valor}}."""
    inicios = [i for i, linha in enumerate(linhas)
               if _textos(linha)[:1] == [titulo] and any("mil tep" in t for t in _textos(linha))]
    if len(inicios) != 1:
        raise ValueError(f"Esperava uma tabela '{titulo}' em mil tep na planilha do BEN; achei {len(inicios)}.")
    anos = {j: int(c) for j, c in enumerate(linhas[inicios[0] + 1]) if isinstance(c, (int, float))}
    saida: dict[str, dict[int, float]] = {}
    for linha in linhas[inicios[0] + 2:]:
        nome = _textos(linha)[:1]
        if not nome:
            break
        saida[nome[0].upper()] = {a: float(linha[j]) for j, a in anos.items()
                                  if j < len(linha) and isinstance(linha[j], (int, float))}
        if nome[0].upper() == "TOTAL":
            break
    for fonte in ("ELETRICIDADE", "TOTAL"):
        if fonte not in saida:
            raise ValueError(f"A tabela '{titulo}' do BEN está sem a linha {fonte}.")
    return saida


def tabela_transportes(linhas: list[tuple], desde: int = PRIMEIRO_ANO) -> pd.DataFrame:
    """Converte as linhas da planilha na tabela anual, a partir de ``desde``, em mil tep."""
    t = {chave: _tabela(linhas, titulo) for chave, titulo in TITULOS.items()}
    anos = sorted(a for a in t["setor"]["TOTAL"] if a >= desde)
    return conferir(pd.DataFrame(
        [(a, t["setor"]["TOTAL"][a], t["rodoviario"]["TOTAL"].get(a), t["setor"]["ELETRICIDADE"].get(a),
          t["rodoviario"]["ELETRICIDADE"].get(a), t["ferroviario"]["ELETRICIDADE"].get(a)) for a in anos],
        columns=COLUNAS))


def conferir(tabela: pd.DataFrame) -> pd.DataFrame:
    anos = tabela["ano"].tolist()
    if not anos or anos != list(range(anos[0], anos[0] + len(anos))):
        raise ValueError(f"Anos faltando ou repetidos na série do BEN: {anos}")
    if tabela.isna().any().any() or (tabela[COLUNAS[1:]] < 0).any().any():
        raise ValueError("Valor vazio ou negativo na série do BEN.")
    folga = (tabela["eletricidade"] - tabela["eletricidade_rodoviario"] - tabela["eletricidade_ferroviario"]).abs()
    if ((tabela["consumo_rodoviario"] > tabela["consumo_total"])
            | (tabela["eletricidade_rodoviario"] > tabela["consumo_rodoviario"])).any():
        raise ValueError("O consumo rodoviário do BEN não cabe no total do setor.")
    if (folga > TOLERANCIA).any() or (tabela["eletricidade"] > tabela["consumo_total"]).any():
        raise ValueError("A eletricidade dos transportes não é a soma do rodoviário e do ferroviário no BEN.")
    return tabela


def achar_planilha(html: str) -> str:
    """Link da planilha do Capítulo 3 na página de séries históricas."""
    links = {urljoin(URL_PAGINA, a["href"]) for a in BeautifulSoup(html, "html.parser").find_all("a", href=True)}
    achados = [link for link in links if link.lower().endswith(".xlsx") and "capítulo 3 " in unquote(link).lower()]
    if len(achados) != 1:
        raise ValueError(f"Esperava um link do Capítulo 3 do BEN em {URL_PAGINA}; achei {len(achados)}.")
    return achados[0]


def baixar_balanco(sessao=None) -> pd.DataFrame:
    """Baixa a planilha da edição publicada e devolve a tabela conferida."""
    from .coleta import criar_sessao

    sessao = sessao or criar_sessao()
    pagina = sessao.get(URL_PAGINA, timeout=60)
    pagina.raise_for_status()
    resposta = sessao.get(achar_planilha(pagina.text), timeout=300)
    resposta.raise_for_status()
    if not resposta.content.startswith(b"PK"):
        raise ValueError("O arquivo do BEN não é uma planilha .xlsx.")
    livro = openpyxl.load_workbook(io.BytesIO(resposta.content), data_only=True, read_only=True)
    return tabela_transportes([linha for aba in livro.worksheets for linha in aba.iter_rows(values_only=True)])


def gravar_balanco(tabela: pd.DataFrame, caminho: str | Path | None = None) -> Path:
    caminho = Path(caminho) if caminho is not None else BALANCO_PADRAO
    tabela.round(3).to_csv(caminho, sep=";", index=False, encoding="utf-8")
    return caminho


def carregar_balanco(caminho: str | Path | None = None) -> pd.DataFrame:
    return conferir(pd.read_csv(caminho or BALANCO_PADRAO, sep=";", encoding="utf-8"))
