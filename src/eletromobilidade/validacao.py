"""Validação da base por modelo: contra o PBE do Inmetro e o grupo sem UF.

Produtos:

* ``validacao_pbe``: mês x classe, cobertura e divergências do PBE Veicular;
* ``modelo_sem_uf``: mês x classe, o grupo sem UF que o painel do Brasil inclui.
"""

from __future__ import annotations

import pandas as pd


def validar_pbe(classificados: pd.DataFrame) -> pd.DataFrame:
    """Cobertura e divergências do PBE Veicular por mês e classe."""
    qtd = classificados["qtd_veiculos"]
    casou = (classificados["pbe_classes"].fillna("") != "").astype("int64")
    sem_versao = (classificados["pbe_aviso"] == "sem_versao_no_pbe").fillna(False).astype("int64")
    so_eletrificado = (classificados["pbe_aviso"] == "pbe_so_eletrificado").fillna(False).astype("int64")
    c = classificados.assign(
        modelos=1, frota=qtd, frota_casada_pbe=qtd * casou,
        modelos_sem_versao_no_pbe=sem_versao, frota_sem_versao_no_pbe=qtd * sem_versao,
        modelos_pbe_so_eletrificado=so_eletrificado, frota_pbe_so_eletrificado=qtd * so_eletrificado)
    chave = ["ano", "mes", "data_referencia", "classe"]
    medidas = ["modelos", "frota", "frota_casada_pbe", "modelos_sem_versao_no_pbe", "frota_sem_versao_no_pbe",
               "modelos_pbe_so_eletrificado", "frota_pbe_so_eletrificado"]
    tabela = c.groupby(chave, observed=True)[medidas].sum().reset_index()
    tabela["cobertura_pbe"] = tabela["frota_casada_pbe"] / tabela["frota"].where(tabela["frota"] > 0)
    return tabela


def modelo_sem_uf(classificados: pd.DataFrame) -> pd.DataFrame:
    """O grupo sem UF por mês e classe, com a parte dele na frota do Brasil."""
    chave = ["ano", "mes", "data_referencia", "classe"]
    tabela = (classificados.groupby(chave, observed=True)[["qtd_sem_uf", "qtd_veiculos"]].sum().reset_index()
              .rename(columns={"qtd_sem_uf": "frota_sem_uf", "qtd_veiculos": "frota_brasil"}))
    tabela["parte_sem_uf"] = tabela["frota_sem_uf"] / tabela["frota_brasil"].where(tabela["frota_brasil"] > 0)
    return tabela


def validar(tabelas: dict[str, pd.DataFrame]) -> dict[str, pd.DataFrame]:
    """Todas as tabelas de validação que as entradas permitem."""
    if "modelos_classificados" not in tabelas:
        return {}
    resultado = {"validacao_pbe": validar_pbe(tabelas["modelos_classificados"])}
    if "qtd_sem_uf" in tabelas["modelos_classificados"]:
        resultado["modelo_sem_uf"] = modelo_sem_uf(tabelas["modelos_classificados"])
    return resultado
