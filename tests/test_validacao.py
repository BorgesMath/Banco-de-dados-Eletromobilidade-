import pandas as pd

from eletromobilidade.validacao import modelo_sem_uf, validar, validar_pbe


def _mes(ano, mes):
    return dict(ano=ano, mes=mes, data_referencia=pd.Timestamp(ano, mes, 1))


def _tabelas():
    """Frota em dez/2021, dez/2022 e mar/2023: um BEV, com parte sem UF, e um plug-in que a regra perde."""
    classificados = []
    frota = {  # (ano, mes): (dolphin SP, dolphin sem UF, outlander SP)
        (2021, 12): (10, 0, 5),
        (2022, 12): (40, 7, 20),
        (2023, 3): (60, 9, 30),
    }
    for (ano, mes), (sp, sem_uf, outlander) in frota.items():
        classificados += [
            {**_mes(ano, mes), "marca_modelo_norm": "I/BYD DOLPHIN", "marca": "BYD", "classe": "eletrico",
             "tipo": "leve", "pbe_classes": "eletrico", "pbe_aviso": None,
             "qtd_veiculos": sp + sem_uf, "qtd_sem_uf": sem_uf},
            {**_mes(ano, mes), "marca_modelo_norm": "I/MMC OUTLANDER X E", "marca": "MITSUBISHI",
             "classe": "combustao", "tipo": None, "pbe_classes": "hibrido_plug_in",
             "pbe_aviso": "pbe_so_eletrificado", "qtd_veiculos": outlander, "qtd_sem_uf": 0},
        ]
    return {"modelos_classificados": pd.DataFrame(classificados)}


def test_validar_da_o_pbe_e_o_grupo_sem_uf():
    resultado = validar(_tabelas())
    assert set(resultado) == {"validacao_pbe", "modelo_sem_uf"}
    sem_uf = modelo_sem_uf(_tabelas()["modelos_classificados"]).query("ano == 2022 and classe == 'eletrico'")
    assert sem_uf.iloc[0]["frota_sem_uf"] == 7 and sem_uf.iloc[0]["frota_brasil"] == 47
    pbe = validar_pbe(_tabelas()["modelos_classificados"]).query("ano == 2023 and classe == 'combustao'").iloc[0]
    assert pbe["frota_pbe_so_eletrificado"] == 30 and pbe["cobertura_pbe"] == 1


def test_validar_sem_base_por_modelo():
    assert validar({}) == {}
