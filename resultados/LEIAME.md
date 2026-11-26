# Resultados

Gerado por `eletromobilidade publicar` a partir de `data/processed` em 2026-11-26 20:33 UTC (código no commit `e107cff`). Não edite à mão: rode `processar` e `publicar` de novo.

## Cobertura

- **Base por combustível:** jun/2020 a set/2026, 75 meses; faltam dez/2021.
- **Base por modelo:** jun/2020 a set/2026, 76 meses.
- **Conciliação:** jun/2020 a set/2026, 75 meses; faltam dez/2021.
- **Municípios:** 5.571 com código IBGE, 7 deles publicados pela SENATRAN com mais de uma grafia na série; sem código: NAO IDENTIFICADO, NAO SE APLICA, SEM INFORMACAO.
- **População:** estimativas do IBGE de 2020, 2021, 2024, 2025 e 2026; 2022 e 2023, sem estimativa, usam a de 2024.
- **Tipo de veículo, dez/2020:** leve 90,8%, moto 8,8%, onibus 0,2%, caminhao 0,2% da frota eletrificada da base por modelo; sem tipo: 0,00%.
- **Tipo de veículo, dez/2021:** leve 91,3%, moto 7,9%, caminhao 0,6%, onibus 0,1% da frota eletrificada da base por modelo; sem tipo: 0,00%.
- **Tipo de veículo, dez/2022:** leve 84,4%, moto 14,8%, caminhao 0,8%, onibus 0,1% da frota eletrificada da base por modelo; sem tipo: 0,00%.
- **Tipo de veículo, dez/2023:** leve 85,2%, moto 14,1%, caminhao 0,6%, onibus 0,1% da frota eletrificada da base por modelo; sem tipo: 0,00%.
- **Tipo de veículo, dez/2024:** leve 88,1%, moto 11,4%, caminhao 0,5%, onibus 0,1% da frota eletrificada da base por modelo; sem tipo: 0,00%.
- **Tipo de veículo, dez/2025:** leve 90,4%, moto 9,2%, caminhao 0,3%, onibus 0,1%, outros 0,0% da frota eletrificada da base por modelo; sem tipo: 0,00%.
- **Tipo de veículo, set/2026:** leve 92,9%, moto 6,8%, caminhao 0,2%, onibus 0,1%, outros 0,0% da frota eletrificada da base por modelo; sem tipo: 0,00%.
- Ajuste em d_frota_por_uf_municipio_combustivel_novembro_2021.xlsx (nov/2021): contagens divididas por 10 (todas eram múltiplas de 10 no arquivo publicado).
- Ajuste em d_frota_por_uf_municipio_combustivel_dezembro_2021.xlsx (dez/2021): idêntico a 2022-01; excluído da série.
- Ajuste em d_frota_por_uf_municipio_combustivel_abril_2022.xlsx (abr/2022): frota_hibrido_plug_in: classe sem registro até 2022-04; antes disso os veículos dela estão em outra classe.
- Ajuste em d_frota_por_uf_municipio_combustivel_novembro_2022.xlsx (nov/2022): frota_celula_combustivel: classe sem registro até 2022-11; antes disso os veículos dela estão em outra classe.

## Qual base usar

- **Totais, série mensal, UF e município:** `combustivel_*`, contagem do campo combustível do RENAVAM.
- **Plug-in x híbrido convencional, marca, modelo, ano de fabricação e tipo de veículo:** `modelo_*`, tecnologia inferida do nome do modelo e validada abaixo. O rótulo HIBRIDO PLUG-IN do campo combustível registra só uma parte dos plug-ins; o resto está como híbrido.
- **Comparar com vendas:** só UFs válidas. O grupo sem UF (`modelo_sem_uf`) entra no Brasil e, nos eletrificados, é estoque ainda não emplacado.

Contra o PBE Veicular do Inmetro (set/2026): 78,9% da frota eletrificada casa com o PBE; 18 modelos e 6.867 veículos com classe que o PBE não registra (ver `validacao_pbe`).

## Arquivos

| Arquivo | Linhas | Conteúdo |
|---|---:|---|
| `combustivel_brasil.csv` | 75 | Base por combustível: frota por classe, total, eletrificada e participação, Brasil, por mês. |
| `combustivel_uf.csv` | 2.025 | Idem, por UF. |
| `combustivel_municipio.parquet` | 417.997 | Idem, por município. |
| `combustivel_eletrificados.parquet` | 725.874 | Base por combustível: rótulos eletrificados por município e mês. |
| `combustiveis_classificados.csv` | 30 | Auditoria: rótulos de combustível, classe atribuída e total de veículos. |
| `modelo_brasil.csv` | 76 | Base por modelo: frota por classe (inclui plug-in x convencional e híbrido leve), Brasil, por mês. |
| `modelo_uf.csv` | 2.052 | Idem, por UF. |
| `modelo_municipio.parquet` | 423.570 | Idem, por município. |
| `modelo_eletrificados.parquet` | 4.984.585 | Base por modelo: eletrificados e híbridos leves por município, modelo e ano de fabricação. |
| `modelo_tipo_brasil.csv` | 399 | Base por modelo: eletrificados e híbridos leves por tipo de veículo (leve, moto, ônibus, caminhão, outros), Brasil, por mês. Use participacao_tipo; a contagem absoluta herda a diferença para a base por combustível. |
| `modelo_tipo_uf.csv` | 5.982 | Idem, por UF. |
| `modelo_tipo_classe_ufs_validas.csv` | 1.995 | Base por modelo: frota por mês, tipo de veículo e classe, Brasil só com as UFs válidas (sem o grupo 'Sem Informação', que nos eletrificados é estoque ainda não emplacado). Uma linha por classe; participacao_classe dá a composição por tecnologia de cada tipo. |
| `modelos_classificados.parquet` | 2.646.634 | Auditoria: cada modelo, classe, regra aplicada, total, marca, marcação 'revisar' e confronto com a tabela PBE Veicular do Inmetro. |
| `modelos_dimensao.parquet` | 1.236 | Dimensão de marca e modelo: grafia do RENAVAM, marca canônica e origem, por modelo distinto. |
| `municipios_dimensao.parquet` | 5.574 | Dimensão de município: código IBGE, nome oficial, UF e as grafias com que a SENATRAN publicou o município na série. |
| `conciliacao_brasil.csv` | 75 | Comparação combustível x modelo, Brasil, nos meses presentes nas duas bases. |
| `conciliacao_uf.csv` | 2.025 | Idem, por UF. |
| `conciliacao_municipio.parquet` | 417.997 | Idem, por município. |
| `modelo_sem_uf.csv` | 584 | Base por modelo: o grupo sem UF ('Sem Informação') por mês e classe, que o painel do Brasil inclui e o de UF não. Nos eletrificados, tem perfil de estoque ainda não emplacado. |
| `validacao_pbe.csv` | 584 | Validação contra o PBE Veicular do Inmetro, por mês e classe: modelos e frota que casam com o PBE e as duas divergências. |
| `qualidade_combustivel.csv` | 76 | Arquivos mensais da base por combustível: linhas, total, ajustes e inclusão na série. |
| `qualidade_modelo.csv` | 76 | Idem para a base por modelo. |

CSV: separador `;`, decimal `,`, UTF-8 com BOM (abre direto no Excel pt-BR). Parquet: ler com `pandas.read_parquet` ou no Power BI/R/DuckDB.
Colunas, tipos, fontes e classes: [DICIONARIO.md](DICIONARIO.md). Limitações: README do repositório. Método de conciliação: [src/eletromobilidade/README.md](../src/eletromobilidade/README.md#conciliação).
