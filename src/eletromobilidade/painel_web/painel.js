/* Painel da base de eletromobilidade. Lê window.DEMOB (gerado por eletromobilidade/painel.py). */
(() => {
  "use strict";
  const D = window.DEMOB;

  // ---------- formatos ----------
  const L = d3.formatLocale({ decimal: ",", thousands: ".", grouping: [3], currency: ["R$ ", ""] });
  const fInt = L.format(",.0f");
  const f1 = L.format(",.1f");
  const f2 = L.format(",.2f");
  const fPct = (x) => (x == null || !isFinite(x) ? "—" : L.format(".1%")(x));
  const fVar = (x) => (x == null || !isFinite(x) ? "—" : (x > 0 ? "+" : "") + L.format(".1%")(x));
  const fCurto = (x) => (x >= 1e6 ? f1(x / 1e6) + " mi" : x >= 1e4 ? f1(x / 1e3) + " mil" : fInt(x));
  const fEixo = (x) => (x >= 1e6 ? L.format(",~r")(+(x / 1e6).toPrecision(3)) + " mi" : x >= 1e3 ? L.format(",~r")(+(x / 1e3).toPrecision(3)) + " mil" : fInt(x));
  const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const rotMes = (s) => { const [a, m] = s.split("-"); return `${NOMES_MES[+m - 1]}/${a}`; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- domínios ----------
  const MESES = D.meta.meses, N = MESES.length, ULTIMO = N - 1;
  const UFS = D.meta.ufs, SU = UFS.length - 1;            // [sigla, nome, região]; o último é o grupo sem UF
  const CL = D.meta.classes, TP = D.meta.tipos;
  const IDX_CL = Object.fromEntries(CL.map((c, i) => [c, i]));
  const ORDEM_CL = ["eletrico", "hibrido_plug_in", "hibrido", "celula_combustivel", "hibrido_leve"].map((c) => IDX_CL[c]);
  const ELETRIFICADAS = ["eletrico", "hibrido_plug_in", "hibrido", "celula_combustivel"].map((c) => IDX_CL[c]);
  const NOME_CL = { eletrico: "Elétrico (BEV)", hibrido_plug_in: "Híbrido plug-in (PHEV)", hibrido: "Híbrido (HEV)",
    celula_combustivel: "Célula de combustível", hibrido_leve: "Híbrido leve (MHEV)", eletrificada: "Eletrificada" };
  const CURTO_CL = { eletrico: "BEV", hibrido_plug_in: "PHEV", hibrido: "HEV", celula_combustivel: "Célula comb.",
    hibrido_leve: "MHEV", eletrificada: "Eletrificada" };
  const NOME_TP = { leve: "Leves", moto: "Motos", onibus: "Ônibus", caminhao: "Caminhões", outros: "Outros", sem_tipo: "Sem tipo" };
  const REGIOES = ["Norte", "Nordeste", "Sudeste", "Sul", "Centro-Oeste"];
  const cor = (c) => `var(--s-${CL[c]})`;
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  // frota total e população por mês e UF
  const TOTAL = Array.from({ length: N }, () => new Float64Array(UFS.length));
  const POP = Array.from({ length: N }, () => new Array(UFS.length).fill(null));
  D.uf_mes.m.forEach((m, i) => { TOTAL[m][D.uf_mes.u[i]] = D.uf_mes.total[i]; POP[m][D.uf_mes.u[i]] = D.uf_mes.pop[i]; });

  // ---------- estado ----------
  const PADRAO = () => ({ de: 0, ate: ULTIMO, ufs: new Set(), tipos: new Set(TP.map((_, i) => i)),
    classes: new Set(ELETRIFICADAS), semUF: false });
  const S = Object.assign(PADRAO(), { aba: "inicio", modoEvo: "pct", modoEnergia: "abs", metricaUF: "abs", metricaMun: "hab", limiteMun: 50, limiteMod: 50,
    buscaMun: "", buscaMod: "", ordMun: ["v", -1], ordMod: ["v", -1], tabelaEvo: false });
  const ABAS = ["inicio", "evolucao", "estados", "municipios", "modelos", "validacao", "dados", "faq"];
  // a aba Validação só existe no painel interno, que traz as tabelas da ABVE
  if (!D.abve || !D.abve.tecnologia) {
    ABAS.splice(ABAS.indexOf("validacao"), 1);
    document.querySelector('.abas [data-aba="validacao"]')?.remove();
    document.getElementById("aba-validacao")?.remove();
  }
  const FILTROS = { inicio: [], evolucao: ["periodo", "uf", "tipo", "classe", "semuf"], estados: ["mes", "tipo", "classe", "semuf-nota"],
    municipios: ["uf", "tipo", "classe"], modelos: ["uf", "tipo", "classe", "semuf"], validacao: [], dados: [], faq: [] };

  // o grupo sem UF não pertence a UF nem a região: só entra com o Brasil inteiro
  const ufAtiva = (u) => (u === SU ? S.semUF && S.ufs.size === 0 : S.ufs.size === 0 || S.ufs.has(u));
  const todosTipos = () => S.tipos.size === TP.length;
  const classesOrdenadas = () => ORDEM_CL.filter((c) => S.classes.has(c));

  // ---------- agregações ----------
  function seriePorClasse(filtroUf = ufAtiva) {
    const out = CL.map(() => new Float64Array(N));
    const s = D.serie;
    for (let i = 0; i < s.v.length; i++) {
      if (filtroUf(s.u[i]) && S.tipos.has(s.t[i]) && S.classes.has(s.c[i])) out[s.c[i]][s.m[i]] += s.v[i];
    }
    return out;
  }
  function porUf(mes) {
    const out = UFS.map(() => new Float64Array(CL.length));
    const s = D.serie;
    for (let i = 0; i < s.v.length; i++) {
      if (s.m[i] === mes && S.tipos.has(s.t[i]) && S.classes.has(s.c[i])) out[s.u[i]][s.c[i]] += s.v[i];
    }
    return out;
  }
  function frotaEPop(mes, filtroUf = ufAtiva) {
    let total = 0, pop = 0, semPop = false;
    UFS.forEach((_, u) => {
      if (!filtroUf(u)) return;
      total += TOTAL[mes][u];
      if (u !== SU) { if (POP[mes][u] == null) semPop = true; else pop += POP[mes][u]; }
    });
    return { total, pop: semPop ? null : pop };
  }
  const soma = (arr) => arr.reduce((a, b) => a + b, 0);

  // ---------- tooltip ----------
  const dica = document.getElementById("tooltip");
  function mostrarDica(ev, html) {
    dica.innerHTML = html; dica.hidden = false;
    const r = dica.getBoundingClientRect(), pad = 14;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - pad;
    if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - pad;
    dica.style.left = Math.max(8, x) + "px"; dica.style.top = Math.max(8, y) + "px";
  }
  const esconderDica = () => { dica.hidden = true; };
  function linhasDica(partes, fmt = fInt, total = true) {
    const vivas = partes.filter((p) => p.v > 0 || partes.length <= 3);
    let html = vivas.map((p) => `<div class="l"><span class="amostra" style="background:${cor(p.c)}"></span><span>${CURTO_CL[CL[p.c]]}</span><span class="v">${fmt(p.v)}</span></div>`).join("");
    if (total && partes.length > 1) html += `<div class="tot"><span>Total</span><span>${fmt(soma(partes.map((p) => p.v)))}</span></div>`;
    return html;
  }

  // ---------- componentes ----------
  function cartoes(el, itens) {
    el.innerHTML = itens.map((c) => `<div class="cartao"><div class="rotulo">${c.rotulo}</div><div class="valor">${c.valor}</div>${c.det ? `<div class="det">${c.det}</div>` : ""}</div>`).join("");
  }
  function legenda(el, classes) {
    el.innerHTML = classes.map((c) => `<span><i class="amostra" style="background:${cor(c)}"></i>${NOME_CL[CL[c]]}</span>`).join("");
  }
  function segmentado(id, chave, aoMudar) {
    const el = document.getElementById(id);
    el.addEventListener("click", (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      S[chave] = b.dataset.v;
      el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      aoMudar();
    });
  }

  function areaEmpilhada(el, ms, porClasse, chaves, pct) {
    el.innerHTML = "";
    const linhas = ms.map((i) => { const o = { i, tot: 0 }; chaves.forEach((c) => { o[c] = porClasse[c][i]; o.tot += o[c]; }); return o; });
    if (!chaves.length || !d3.max(linhas, (d) => d.tot)) { el.innerHTML = '<div class="vazio">Nada na seleção.</div>'; return; }
    const w = el.clientWidth, h = el.clientHeight, m = { t: 10, r: 14, b: 26, l: pct ? 44 : 62 };
    const pilha = d3.stack().keys(chaves).offset(pct ? d3.stackOffsetExpand : d3.stackOffsetNone)(linhas);
    const x = d3.scaleLinear().domain([ms[0], ms[ms.length - 1]]).range([m.l, w - m.r]);
    const y = d3.scaleLinear().domain([0, pct ? 1 : d3.max(linhas, (d) => d.tot)]).nice().range([h - m.b, m.t]);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img")
      .attr("aria-label", "Gráfico de área empilhada da frota por tecnologia");
    svg.append("g").attr("class", "eixo").attr("transform", `translate(${m.l},0)`)
      .call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(pct ? L.format(".0%") : fEixo))
      .call((g) => g.select(".domain").remove());
    const span = ms.length;
    const marcas = ms.filter((i) => (span > 30 ? MESES[i].endsWith("-01") : span > 12 ? /-(01|07)$/.test(MESES[i]) : true))
      .filter((_, k, arr) => span > 12 || k % Math.ceil(arr.length / 8) === 0);
    svg.append("g").attr("class", "eixo").attr("transform", `translate(0,${h - m.b})`)
      .call(d3.axisBottom(x).tickValues(marcas).tickSize(4).tickFormat((i) => (span > 30 ? MESES[i].slice(0, 4) : rotMes(MESES[i]))));
    const area = d3.area().x((d) => x(d.data.i)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX);
    svg.append("g").selectAll("path").data(pilha).join("path").attr("d", area)
      .style("fill", (s) => cor(s.key)).style("stroke", "var(--superficie)").style("stroke-width", 1.5);
    const guia = svg.append("line").attr("y1", m.t).attr("y2", h - m.b).style("stroke", "var(--tinta-2)").style("stroke-width", 1).style("opacity", 0);
    svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b)
      .style("fill", "transparent")
      .on("pointermove", (ev) => {
        const [px] = d3.pointer(ev);
        const i = Math.round(x.invert(px)), d = linhas[Math.max(0, Math.min(linhas.length - 1, i - ms[0]))];
        guia.attr("x1", x(d.i)).attr("x2", x(d.i)).style("opacity", 1);
        const partes = chaves.slice().reverse().map((c) => ({ c, v: d[c] }));
        mostrarDica(ev, `<b>${rotMes(MESES[d.i])}</b>` + (pct
          ? linhasDica(partes.map((p) => ({ c: p.c, v: d.tot ? p.v / d.tot : 0 })), fPct, false)
          : linhasDica(partes)));
      })
      .on("pointerleave", () => { guia.style("opacity", 0); esconderDica(); });
  }

  function barras(el, linhas, classes, fmt, opcoes = {}) {
    // linhas: [{nome, partes: Float64Array por classe, sel?, alvo?}]
    const max = d3.max(linhas, (l) => soma(classes.map((c) => l.partes[c]))) || 1;
    el.innerHTML = `<div class="barras">${linhas.map((l, k) => {
      const tot = soma(classes.map((c) => l.partes[c]));
      const segs = classes.filter((c) => l.partes[c] > 0).map((c) => `<i style="width:calc(${(l.partes[c] / max) * 100}% - 2px);background:${cor(c)}"></i>`).join("");
      return `<div class="barra-linha${l.sel ? " sel" : ""}" data-k="${k}"><span class="nome" title="${esc(l.nome)}">${esc(l.nome)}</span><span class="trilho">${segs}</span><span class="num">${fmt(tot)}</span></div>`;
    }).join("")}</div>`;
    el.querySelectorAll(".barra-linha").forEach((row) => {
      const l = linhas[+row.dataset.k];
      row.addEventListener("pointermove", (ev) => mostrarDica(ev, `<b>${esc(l.titulo || l.nome)}</b>` + linhasDica(classes.slice().map((c) => ({ c, v: l.partes[c] })), fmt)));
      row.addEventListener("pointerleave", esconderDica);
      if (opcoes.clique) { row.style.cursor = "pointer"; row.addEventListener("click", () => opcoes.clique(l)); }
    });
  }

  function tabela(el, colunas, linhas, opcoes = {}) {
    const [chave, sentido] = opcoes.ordem || [null, 1];
    if (chave) {
      const col = colunas.find((c) => c.k === chave);
      linhas = linhas.slice().sort((a, b) => {
        const va = a[chave], vb = b[chave];
        if (va == null) return 1; if (vb == null) return -1;
        return (col && col.n ? va - vb : String(va).localeCompare(String(vb), "pt-BR")) * sentido;
      });
    }
    const visiveis = opcoes.limite ? linhas.slice(0, opcoes.limite) : linhas;
    const cab = colunas.map((c) => `<th class="${c.n ? "n " : ""}${c.ord !== false && opcoes.aoOrdenar ? "ord" : ""}" data-k="${c.k}"${c.k === chave ? ` aria-sort="${sentido > 0 ? "ascending" : "descending"}"` : ""}>${c.rot}</th>`).join("");
    const corpo = visiveis.map((l, i) => `<tr>${colunas.map((c) => `<td class="${c.n ? "n" : ""}">${c.html ? c.html(l, i) : c.fmt ? c.fmt(l[c.k]) : esc(l[c.k] ?? "")}</td>`).join("")}</tr>`).join("");
    el.innerHTML = `<table><thead><tr>${cab}</tr></thead><tbody>${corpo || `<tr><td colspan="${colunas.length}" class="vazio">Nada na seleção.</td></tr>`}</tbody></table>`;
    if (opcoes.aoOrdenar) el.querySelectorAll("th.ord").forEach((th) => th.addEventListener("click", () => {
      const k = th.dataset.k, col = colunas.find((c) => c.k === k);
      opcoes.aoOrdenar([k, k === chave ? -sentido : col.n ? -1 : 1]);
    }));
    return linhas.length;
  }
  const miniBarra = (partes, classes) => {
    const tot = soma(classes.map((c) => partes[c])) || 1;
    return `<span class="mini">${classes.filter((c) => partes[c] > 0).map((c) => `<i style="width:${(partes[c] / tot) * 100}%;background:${cor(c)}"></i>`).join("")}</span>`;
  };

  function baixarCSV(nome, cabecalho, linhas) {
    const celula = (v) => (typeof v === "number" ? String(v).replace(".", ",") : `"${String(v ?? "").replace(/"/g, '""')}"`);
    const texto = "﻿" + [cabecalho.join(";"), ...linhas.map((l) => l.map(celula).join(";"))].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
    a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- filtros ----------
  const barraFiltros = document.getElementById("filtros");
  function montarFiltros() {
    const opcoesMes = MESES.map((m, i) => `<option value="${i}">${rotMes(m)}</option>`).join("");
    const grupos = REGIOES.map((r) => `<div><h3><button data-regiao="${r}">${r}</button></h3>${UFS.slice(0, SU).map((u, i) => (u[2] === r ? `<label><input type="checkbox" value="${i}"> ${u[1]}</label>` : "")).join("")}</div>`).join("");
    barraFiltros.innerHTML = `
      <div class="campo" data-f="periodo"><span>Período</span><div class="periodo">
        <select id="f-de" aria-label="Mês inicial">${opcoesMes}</select><span>a</span><select id="f-ate" aria-label="Mês final">${opcoesMes}</select></div></div>
      <div class="campo" data-f="mes"><span>Mês</span><select id="f-mes" aria-label="Mês">${opcoesMes}</select></div>
      <div class="campo menu" data-f="uf"><span>UF</span><button class="menu-bt" id="f-uf-bt" aria-expanded="false" aria-haspopup="true"></button>
        <div class="menu-painel" id="f-uf-painel" hidden><div class="regioes">${grupos}</div>
        <div class="menu-rodape"><button class="limpar" id="f-uf-todas">Todas as UFs</button><button class="limpar" id="f-uf-fechar">Fechar</button></div></div></div>
      <div class="campo" data-f="tipo"><span>Tipo de veículo</span><div class="chips" id="f-tipo">${TP.map((t, i) => `<button class="chip" data-i="${i}">${NOME_TP[t]}</button>`).join("")}</div></div>
      <div class="campo" data-f="classe"><span>Tecnologia</span><div class="chips" id="f-classe">${ORDEM_CL.map((c) => `<button class="chip" data-i="${c}"><i class="amostra" style="background:${cor(c)}"></i>${CURTO_CL[CL[c]]}</button>`).join("")}</div></div>
      <div class="campo" data-f="semuf"><span>&nbsp;</span><label class="alternar" title="Só com todas as UFs: o grupo sem UF não pertence a nenhuma"><input type="checkbox" id="f-semuf"> Incluir frota sem UF</label></div>
      <div class="campo" data-f="semuf-nota"><span>&nbsp;</span><label class="alternar"><input type="checkbox" id="f-semuf2"> Mostrar grupo sem UF</label></div>
      <div class="campo" data-f="limpar"><span>&nbsp;</span><button class="limpar" id="f-limpar">Limpar filtros</button></div>`;

    const de = document.getElementById("f-de"), ate = document.getElementById("f-ate"), mes = document.getElementById("f-mes");
    de.addEventListener("change", () => { S.de = Math.min(+de.value, S.ate); atualizar(); });
    ate.addEventListener("change", () => { S.ate = Math.max(+ate.value, S.de); atualizar(); });
    mes.addEventListener("change", () => { S.ate = +mes.value; S.de = Math.min(S.de, S.ate); atualizar(); });
    const chips = (id, conjunto) => document.getElementById(id).addEventListener("click", (ev) => {
      const b = ev.target.closest(".chip"); if (!b) return;
      const i = +b.dataset.i, set = S[conjunto];
      if (ev.altKey || ev.ctrlKey || ev.metaKey) { set.clear(); set.add(i); }      // só este
      else if (set.has(i)) { if (set.size > 1) set.delete(i); } else set.add(i);
      atualizar();
    });
    chips("f-tipo", "tipos"); chips("f-classe", "classes");
    const semuf = (ev) => { S.semUF = ev.target.checked; atualizar(); };
    document.getElementById("f-semuf").addEventListener("change", semuf);
    document.getElementById("f-semuf2").addEventListener("change", semuf);
    document.getElementById("f-limpar").addEventListener("click", () => { Object.assign(S, PADRAO()); atualizar(); });

    const bt = document.getElementById("f-uf-bt"), painel = document.getElementById("f-uf-painel");
    const abrir = (sim) => { painel.hidden = !sim; bt.setAttribute("aria-expanded", String(sim)); };
    bt.addEventListener("click", () => abrir(painel.hidden));
    document.getElementById("f-uf-fechar").addEventListener("click", () => abrir(false));
    document.addEventListener("click", (ev) => { if (!painel.hidden && !ev.target.closest('[data-f="uf"]')) abrir(false); });
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") abrir(false); });
    painel.addEventListener("change", (ev) => {
      const u = +ev.target.value; ev.target.checked ? S.ufs.add(u) : S.ufs.delete(u); atualizar();
    });
    painel.addEventListener("click", (ev) => {
      const r = ev.target.closest("[data-regiao]"); if (!r) return;
      const daRegiao = UFS.slice(0, SU).map((u, i) => (u[2] === r.dataset.regiao ? i : -1)).filter((i) => i >= 0);
      const todas = daRegiao.every((i) => S.ufs.has(i));
      daRegiao.forEach((i) => (todas ? S.ufs.delete(i) : S.ufs.add(i))); atualizar();
    });
    document.getElementById("f-uf-todas").addEventListener("click", () => { S.ufs.clear(); atualizar(); });
  }
  function sincronizarFiltros() {
    const visiveis = new Set([...FILTROS[S.aba], ...(FILTROS[S.aba].length ? ["limpar"] : [])]);
    barraFiltros.hidden = !FILTROS[S.aba].length;
    barraFiltros.querySelectorAll("[data-f]").forEach((el) => { el.hidden = !visiveis.has(el.dataset.f); el.style.display = el.hidden ? "none" : ""; });
    document.getElementById("f-de").value = S.de; document.getElementById("f-ate").value = S.ate; document.getElementById("f-mes").value = S.ate;
    document.querySelectorAll("#f-tipo .chip").forEach((b) => b.setAttribute("aria-pressed", String(S.tipos.has(+b.dataset.i))));
    document.querySelectorAll("#f-classe .chip").forEach((b) => b.setAttribute("aria-pressed", String(S.classes.has(+b.dataset.i))));
    document.getElementById("f-semuf").checked = S.semUF; document.getElementById("f-semuf2").checked = S.semUF;
    document.querySelectorAll("#f-uf-painel input").forEach((c) => { c.checked = S.ufs.has(+c.value); });
    document.getElementById("f-uf-bt").textContent = rotuloUfs();
  }
  function rotuloUfs() {
    if (!S.ufs.size) return "Todas as UFs";
    if (S.ufs.size === 1) return UFS[[...S.ufs][0]][1];
    const regiao = REGIOES.find((r) => { const lista = UFS.slice(0, SU).map((u, i) => (u[2] === r ? i : -1)).filter((i) => i >= 0); return lista.length === S.ufs.size && lista.every((i) => S.ufs.has(i)); });
    return regiao ? `Região ${regiao}` : `${S.ufs.size} UFs`;
  }
  function descricao({ uf = true, semUf = true } = {}) {
    const partes = [];
    if (uf) partes.push(rotuloUfs() + (semUf && S.semUF && !S.ufs.size ? " + sem UF" : ""));
    partes.push(todosTipos() ? "todos os tipos" : [...S.tipos].sort().map((i) => NOME_TP[TP[i]].toLowerCase()).join(", "));
    const cls = classesOrdenadas();
    const eletr = ELETRIFICADAS.every((c) => S.classes.has(c));
    partes.push(eletr && cls.length === ELETRIFICADAS.length ? "eletrificada (BEV + PHEV + HEV + célula)" : cls.map((c) => CURTO_CL[CL[c]]).join(" + "));
    return partes.join(" · ");
  }

  // ---------- abas ----------
  function irPara(aba) {
    if (!ABAS.includes(aba)) aba = "inicio";
    S.aba = aba;
    document.querySelectorAll(".abas button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.aba === aba)));
    ABAS.forEach((a) => { document.getElementById("aba-" + a).hidden = a !== aba; });
    // num quadro isolado (prévia do OneDrive, e-mail) o endereço não pode mudar; a aba funciona igual
    try { if (location.hash.slice(1) !== aba) history.replaceState(null, "", "#" + aba); } catch (_) { /* sem endereço */ }
    atualizar();
  }
  const DESENHOS = {
    inicio: desenharInicio, evolucao: desenharEvolucao, estados: desenharEstados, municipios: desenharMunicipios,
    modelos: desenharModelos, validacao: desenharValidacao, dados: desenharDados, faq: () => {},
  };
  function atualizar() { esconderDica(); sincronizarFiltros(); DESENHOS[S.aba](); }

  // ---------- Início ----------
  function desenharInicio() {
    const salvo = { ufs: S.ufs, tipos: S.tipos, classes: S.classes, semUF: S.semUF };
    Object.assign(S, { ufs: new Set(), tipos: new Set(TP.map((_, i) => i)), classes: new Set([...ELETRIFICADAS, IDX_CL.hibrido_leve]), semUF: true });
    // o início mostra a frota inteira, com o grupo sem UF; só a taxa por habitante fica nas UFs
    const serie = seriePorClasse();
    const serieUf = seriePorClasse((u) => u !== SU);
    const tipoXclasse = TP.map(() => new Float64Array(CL.length));
    const s = D.serie;
    for (let i = 0; i < s.v.length; i++) if (s.m[i] === ULTIMO) tipoXclasse[s.t[i]][s.c[i]] += s.v[i];
    const { total, pop } = frotaEPop(ULTIMO);
    Object.assign(S, salvo);

    const eletr = (m) => soma(ELETRIFICADAS.map((c) => serie[c][m]));
    const agora = eletr(ULTIMO), ha12 = ULTIMO >= 12 ? eletr(ULTIMO - 12) : null;
    const mesAnt = ULTIMO >= 1 ? eletr(ULTIMO - 1) : null;
    const fDelta = (x) => (x > 0 ? "+" : "") + fInt(x);
    const agoraUf = soma(ELETRIFICADAS.map((c) => serieUf[c][ULTIMO]));
    const E = D.energia, uE = E.ano.length - 1;
    cartoes(document.getElementById("inicio-cartoes"), [
      { rotulo: `Frota eletrificada, ${rotMes(MESES[ULTIMO])}`, valor: fInt(agora), det: ha12 ? `<span class="sobe">${fVar(agora / ha12 - 1)}</span> em 12 meses` : "" },
      { rotulo: "Participação na frota total", valor: fPct(agora / total), det: `de ${fCurto(total)} veículos registrados` },
      { rotulo: "Crescimento em 12 meses", valor: ha12 != null ? fDelta(agora - ha12) : "—",
        det: mesAnt != null ? `${fDelta(agora - mesAnt)} no último mês` : "veículos eletrificados" },
      { rotulo: "Por mil habitantes", valor: pop ? f2((agoraUf / pop) * 1000) : "—", det: "veículos eletrificados" },
      { rotulo: `Eletricidade, todos os modos, ${E.ano[uE]}`, valor: f1(E.eletricidade[uE]),
        det: `mil tep nos transportes, ${fVar(E.eletricidade[uE] / E.eletricidade[uE - 1] - 1)} em relação a ${E.ano[uE - 1]}` },
    ]);
    desenharEnergia();
    document.getElementById("inicio-comp-sub").textContent = `Por tipo de veículo, ${rotMes(MESES[ULTIMO])}`;
    const linhas = TP.map((t, i) => ({ nome: NOME_TP[t], partes: tipoXclasse[i] }))
      .filter((l) => soma(ORDEM_CL.map((c) => l.partes[c])) > 0)
      .sort((a, b) => soma(ORDEM_CL.map((c) => b.partes[c])) - soma(ORDEM_CL.map((c) => a.partes[c])));
    const el = document.getElementById("inicio-composicao");
    el.innerHTML = '<div class="legenda" id="inicio-leg"></div><div id="inicio-barras"></div>';
    legenda(document.getElementById("inicio-leg"), ORDEM_CL);
    barras(document.getElementById("inicio-barras"), linhas, ORDEM_CL, fCurto);
  }

  // ---------- Início: energia nos transportes (BEN) ----------
  // duas linhas com marcadores, cada uma no seu eixo a partir de zero: [esquerda, direita]; rótulo só nos três
  // últimos anos, porque os primeiros ficam colados no zero (a dica e a tabela trazem todos);
  // série: { nome, eixo, v, cor, fmt, fmtRotulo, fmtEixo, folga: espaço acima do máximo, quadrado }
  function linhasDoisEixos(el, anos, series, rotulo, dicaExtra) {
    el.innerHTML = "";
    const w = el.clientWidth, h = el.clientHeight, m = { t: 40, r: 58, b: 28, l: 58 };
    const x = d3.scalePoint().domain(anos).range([m.l, w - m.r]).padding(0.35);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img").attr("aria-label", rotulo);
    svg.append("g").attr("class", "eixo").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x).tickSize(0).tickPadding(8));
    const guia = svg.append("line").attr("y1", m.t).attr("y2", h - m.b).style("stroke", "var(--tinta-2)").style("opacity", 0);
    const desenhadas = series.map((s, k) => {
      const y = d3.scaleLinear().domain([0, d3.max(s.v) * s.folga]).range([h - m.b, m.t]);
      const eixo = (k ? d3.axisRight(y) : d3.axisLeft(y).tickSize(-(w - m.l - m.r))).ticks(5).tickFormat(s.fmtEixo);
      svg.append("g").attr("class", "eixo").attr("transform", `translate(${k ? w - m.r : m.l},0)`).call(k ? eixo.tickSize(0).tickPadding(6) : eixo)
        .call((g) => g.select(".domain").remove());
      svg.append("text").attr("x", k ? w - 4 : 4).attr("y", 14).attr("text-anchor", k ? "end" : "start")
        .style("fill", "var(--tinta-2)").style("font-size", "11px").text(s.eixo);
      return { ...s, pontos: anos.map((a, i) => (s.v[i] == null ? null : [x(a), y(s.v[i])])) };
    });
    desenhadas.forEach((s) => {
      svg.append("path").attr("d", d3.line().defined(Boolean)(s.pontos)).style("fill", "none").style("stroke", s.cor).style("stroke-width", 2);
    });
    desenhadas.forEach((s) => {
      const vivos = s.pontos.map((p, i) => ({ p, i })).filter((d) => d.p);
      svg.append("g").selectAll("path").data(vivos).join("path").attr("transform", (d) => `translate(${d.p})`)
        .attr("d", d3.symbol(s.quadrado ? d3.symbolSquare : d3.symbolCircle, 80)).style("fill", s.cor).style("stroke", "var(--superficie)").style("stroke-width", 2);
      svg.append("g").attr("class", "rotulos").selectAll("text").data(vivos.slice(-3)).join("text").attr("x", (d) => d.p[0] - (s.quadrado ? 0 : 8)).attr("y", (d) => d.p[1] + (s.quadrado ? 22 : -8))
        .attr("text-anchor", s.quadrado ? "middle" : "end").style("fill", "var(--tinta)").style("font-size", "12px").style("font-weight", 600)
        .style("paint-order", "stroke").style("stroke", "var(--superficie)").style("stroke-width", 4).style("stroke-linejoin", "round").text((d) => (s.fmtRotulo || s.fmt)(s.v[d.i]));
    });
    svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", w - m.l - m.r).attr("height", h - m.t - m.b).style("fill", "transparent")
      .on("pointermove", (ev) => {
        const i = d3.minIndex(anos, (a) => Math.abs(x(a) - d3.pointer(ev)[0]));
        guia.attr("x1", x(anos[i])).attr("x2", x(anos[i])).style("opacity", 1);
        mostrarDica(ev, `<b>${anos[i]}</b>` + desenhadas.map((s) => `<div class="l"><span class="amostra" style="background:${s.cor}"></span><span>${s.nome}</span><span class="v">${s.v[i] == null ? "—" : s.fmt(s.v[i])}</span></div>`).join("")
          + dicaExtra(i).map(([nome, v]) => `<div class="l"><span>${nome}</span><span class="v">${v}</span></div>`).join(""));
      })
      .on("pointerleave", () => { guia.style("opacity", 0); esconderDica(); });
  }
  // carros que se abastecem na rede: leves BEV e PHEV em dezembro do ano, sem o grupo sem UF
  function carrosPlugin(anos) {
    const t = TP.indexOf("leve"), cls = [IDX_CL.eletrico, IDX_CL.hibrido_plug_in];
    const porMes = new Map(anos.map((a) => [MESES.indexOf(`${a}-12`), 0]));
    const s = D.serie;
    for (let i = 0; i < s.v.length; i++) {
      if (s.t[i] === t && s.u[i] !== SU && cls.includes(s.c[i]) && porMes.has(s.m[i])) porMes.set(s.m[i], porMes.get(s.m[i]) + s.v[i]);
    }
    return anos.map((a) => { const m = MESES.indexOf(`${a}-12`); return m < 0 ? null : porMes.get(m); });
  }
  function desenharEnergia() {
    const E = D.energia, anos = E.ano, p2 = L.format(".2%");
    const pct = S.modoEnergia === "pct", grafico = document.getElementById("energia-grafico"), p3 = L.format(".3%");
    const carros = carrosPlugin(anos);
    // frota registrada de todos os tipos, nas mesmas UFs e no mesmo mês dos carros
    const pctCarros = anos.map((a, i) => (carros[i] == null ? null : carros[i] / frotaEPop(MESES.indexOf(`${a}-12`), (x) => x !== SU).total));
    const pctRod = anos.map((_, i) => E.eletricidade_rodoviario[i] / E.consumo_rodoviario[i]);
    const titulo = document.getElementById("energia-titulo").textContent;
    document.getElementById("energia-sub").textContent = pct
      ? "Brasil, % da energia do modo rodoviário e % da frota total registrada" : "Brasil, mil tep por ano e veículos em dezembro";
    const series = [
      { nome: pct ? "Eletricidade rodoviária (% da energia rodoviária)" : "Eletricidade rodoviária (mil tep)", eixo: pct ? "Eletricidade (%)" : "Eletricidade (mil tep)",
        v: pct ? pctRod : E.eletricidade_rodoviario, cor: "var(--e-eletricidade)", fmt: pct ? p3 : f1, fmtEixo: pct ? p2 : fInt, folga: 1.12 },
      { nome: pct ? "Carros elétricos e plug-in (% da frota total)" : "Carros elétricos e plug-in", eixo: pct ? "Carros (% da frota)" : "Carros (mil)",
        v: pct ? pctCarros : carros, cor: "var(--e-carros)", fmt: pct ? p3 : (v) => f1(v / 1000) + " mil", fmtRotulo: pct ? p3 : (v) => f1(v / 1000),
        fmtEixo: pct ? p2 : (v) => fInt(v / 1000), folga: 1.6, quadrado: true },
    ];
    document.getElementById("energia-legenda").innerHTML = series.map((x, k) => `<span><i class="amostra" style="background:${x.cor}"></i>${x.nome}, eixo ${k ? "direito" : "esquerdo"}</span>`).join("");
    linhasDoisEixos(grafico, anos, series, `${titulo}, por ano`, (i) => (pct
      ? [["Energia rodoviária (mil tep)", fInt(E.consumo_rodoviario[i])]] : []));
    document.getElementById("energia-fonte").href = E.fonte;
  }

  // ---------- Evolução ----------
  function desenharEvolucao() {
    const serie = seriePorClasse();
    const classes = classesOrdenadas();
    const ms = d3.range(S.de, S.ate + 1);
    const tot = (m) => soma(classes.map((c) => serie[c][m]));
    const agora = tot(S.ate), base12 = S.ate >= 12 ? tot(S.ate - 12) : null, inicio = tot(S.de);
    const { total } = frotaEPop(S.ate);
    // por habitante só com as UFs informadas: o grupo sem UF não tem população
    const naUf = (u) => u !== SU && ufAtiva(u);
    const popValida = frotaEPop(S.ate, naUf).pop;
    const serieUf = S.semUF ? seriePorClasse(naUf) : serie;
    const agoraUf = soma(classes.map((c) => serieUf[c][S.ate]));
    cartoes(document.getElementById("evo-cartoes"), [
      { rotulo: `Frota em ${rotMes(MESES[S.ate])}`, valor: fInt(agora), det: classes.map((c) => CURTO_CL[CL[c]]).join(" + ") },
      { rotulo: "Variação em 12 meses", valor: base12 ? fVar(agora / base12 - 1) : "—", det: base12 ? `${fInt(agora - base12)} veículos a mais` : "série curta" },
      { rotulo: `Variação desde ${rotMes(MESES[S.de])}`, valor: inicio ? fVar(agora / inicio - 1) : "—", det: `${fInt(agora - inicio)} veículos a mais` },
      todosTipos()
        ? { rotulo: "Participação na frota total", valor: fPct(agora / total), det: `de ${fCurto(total)} veículos registrados` }
        : { rotulo: "Participação na frota total", valor: "—", det: "só com todos os tipos de veículo" },
      { rotulo: "Por mil habitantes", valor: popValida ? f2((agoraUf / popValida) * 1000) : "—", det: "UFs informadas" },
    ]);
    document.getElementById("evo-sub").textContent = descricao();
    document.getElementById("evo-titulo").textContent = S.modoEvo === "pct" ? "Composição por tecnologia" : "Frota por tecnologia";
    legenda(document.getElementById("evo-legenda"), classes);
    areaEmpilhada(document.getElementById("evo-grafico"), ms, serie, classes, S.modoEvo === "pct");

    const linhas = ms.slice().reverse().map((m) => ({ mes: rotMes(MESES[m]), ...Object.fromEntries(classes.map((c) => [CL[c], serie[c][m]])), total: tot(m) }));
    const tab = document.getElementById("evo-tabela");
    tab.hidden = !S.tabelaEvo;
    document.getElementById("evo-tabela-bt").textContent = S.tabelaEvo ? "Esconder tabela" : "Ver tabela";
    if (S.tabelaEvo) tabela(tab, [{ k: "mes", rot: "Mês" }, ...classes.map((c) => ({ k: CL[c], rot: CURTO_CL[CL[c]], n: true, fmt: fInt })), { k: "total", rot: "Total", n: true, fmt: fInt }], linhas);
    document.getElementById("evo-csv").onclick = () => baixarCSV("frota_eletrificada_selecao.csv",
      ["mes", "selecao", ...classes.map((c) => CL[c]), "total"],
      ms.map((m) => [MESES[m], descricao(), ...classes.map((c) => serie[c][m]), tot(m)]));
  }

  // ---------- geografia: malha municipal do IBGE; os estados são a união dos municípios ----------
  const GEO = (() => {
    const malha = window.DEMOB_MALHA;
    if (!malha || !window.topojson) return null;
    const obj = malha.objects[Object.keys(malha.objects)[0]];
    const ufPorCod = Object.fromEntries(UFS.slice(0, SU).map((u, i) => [String(u[3]), i]));
    const ufDe = (g) => ufPorCod[String(g.properties.codarea).slice(0, 2)];
    const idxMun = new Map(D.municipios.cod.map((c, i) => [c, i]));
    const municipios = topojson.feature(malha, obj).features;
    municipios.forEach((f) => { f.cod = +f.properties.codarea; f.u = ufDe(f); f.i = idxMun.get(f.cod); });
    const estados = UFS.slice(0, SU).map((_, u) => ({ type: "Feature", u,
      geometry: topojson.merge(malha, obj.geometries.filter((g) => ufDe(g) === u)) }));
    return { municipios, estados };
  })();

  function corEscura(cor) { const c = d3.lab(cor); return c && c.l < 58; }
  function rampa(n) { return d3.quantize(d3.interpolateLab(css("--seq-0"), css("--seq-1")), n); }
  // faixas por quantis dos valores positivos, com cortes de dois algarismos significativos
  function faixas(valores, n = 6) {
    const positivos = valores.filter((v) => v > 0).sort(d3.ascending);
    if (!positivos.length) return null;
    const cortes = [...new Set(d3.range(1, n).map((k) => +d3.quantileSorted(positivos, k / n).toPrecision(2)))]
      .filter((c) => c > 0);
    return d3.scaleThreshold().domain(cortes).range(rampa(cortes.length + 1));
  }
  function legendaFaixas(el, escala, fmt, semDado) {
    if (!escala) { el.innerHTML = '<div class="vazio">Nada na seleção.</div>'; return; }
    const d = escala.domain(), cores = escala.range();
    const linhas = ['<div><i style="background:var(--zero)"></i>Nenhum veículo</div>'];
    cores.forEach((c, k) => {
      const txt = k === 0 ? `até ${fmt(d[0])}` : k === cores.length - 1 ? `${fmt(d[k - 1])} ou mais` : `${fmt(d[k - 1])} a ${fmt(d[k])}`;
      linhas.push(`<div><i style="background:${c}"></i>${txt}</div>`);
    });
    if (semDado) linhas.push(`<div><i style="background:var(--grade)"></i>${semDado}</div>`);
    el.innerHTML = linhas.join("");
  }
  // zoom com arraste, Ctrl + roda e botões; o estado do zoom sobrevive à troca de cores.
  // translateExtent prende o arraste ao quadro: o mapa não sai pelas bordas.
  function comZoom(el, svg, g, w, h) {
    const zoom = d3.zoom().scaleExtent([1, 16]).extent([[0, 0], [w, h]]).translateExtent([[0, 0], [w, h]])
      .filter((ev) => (ev.type === "wheel" ? ev.ctrlKey : !ev.button))
      .on("zoom", (ev) => g.attr("transform", ev.transform));
    svg.call(zoom).on("dblclick.zoom", null);
    const bts = document.createElement("div");
    bts.className = "zoom-bts";
    bts.innerHTML = '<button aria-label="Aproximar">+</button><button aria-label="Afastar">\u2212</button><button aria-label="Enquadrar" title="Enquadrar">\u27f2</button>';
    const [mais, menos, zero] = bts.querySelectorAll("button");
    mais.onclick = () => svg.transition().call(zoom.scaleBy, 1.6);
    menos.onclick = () => svg.transition().call(zoom.scaleBy, 1 / 1.6);
    zero.onclick = () => svg.transition().call(zoom.transform, d3.zoomIdentity);
    el.appendChild(bts);
  }
  function semMalha(el) { el.innerHTML = '<div class="vazio">Malha do IBGE não embutida na página.</div>'; }

  // ---------- Estados ----------
  function metricaUf(partesUf, u, classes) {
    const v = soma(classes.map((c) => partesUf[u][c]));
    if (S.metricaUF === "abs") return v;
    if (S.metricaUF === "hab") { const p = POP[S.ate][u]; return p ? (v / p) * 1000 : null; }
    return todosTipos() && TOTAL[S.ate][u] ? v / TOTAL[S.ate][u] : null;
  }
  function mapaEstados(el, valores, escala, aoPassar, aoClicar) {
    if (!GEO) return semMalha(el);
    const w = el.clientWidth, h = el.clientHeight;
    if (el._chave !== `${w}x${h}`) {
      el._chave = `${w}x${h}`; el.innerHTML = "";
      const proj = d3.geoMercator().fitExtent([[6, 6], [w - 40, h - 6]], { type: "FeatureCollection", features: GEO.estados });
      const caminho = d3.geoPath(proj);
      const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img").attr("aria-label", "Mapa das UFs");
      const g = svg.append("g");
      g.selectAll("path").data(GEO.estados).join("path").attr("class", "uf").attr("d", caminho);
      g.selectAll("text").data(GEO.estados.filter((f) => UFS[f.u][0] !== "DF")).join("text").attr("class", "rotulo-uf")
        .attr("transform", (f) => `translate(${caminho.centroid(f)})`).attr("dy", "0.35em").text((f) => UFS[f.u][0]);
      comZoom(el, svg, g, w, h);
    }
    const svg = d3.select(el).select("svg");
    svg.selectAll("path.uf").classed("sel", (f) => S.ufs.has(f.u))
      .style("fill", (f) => (valores[f.u] == null ? "var(--grade)" : valores[f.u] > 0 ? escala(valores[f.u]) : "var(--zero)"))
      .on("pointermove", (ev, f) => aoPassar(ev, f.u)).on("pointerleave", esconderDica).on("click", (_, f) => aoClicar(f.u));
    svg.selectAll("text.rotulo-uf").each(function (f) {
      const escura = valores[f.u] > 0 && corEscura(escala(valores[f.u]));
      d3.select(this).style("fill", escura ? "#fff" : "var(--tinta)").style("stroke", escura ? "rgba(0,0,0,.25)" : "var(--superficie)");
    });
  }
  function desenharEstados() {
    const classes = classesOrdenadas();
    const partes = porUf(S.ate);
    const fmt = S.metricaUF === "abs" ? fInt : S.metricaUF === "hab" ? f2 : fPct;
    const nomeMetrica = { abs: "veículos", hab: "veículos por mil habitantes", frota: "% da frota total da UF" }[S.metricaUF];
    const sub = `${rotMes(MESES[S.ate])} · ${descricao({ uf: false })} · ${nomeMetrica}`;
    document.getElementById("uf-sub").textContent = sub;
    document.getElementById("uf-rank-sub").textContent = S.metricaUF === "frota" && !todosTipos() ? "% da frota só com todos os tipos de veículo" : sub;
    legenda(document.getElementById("uf-legenda"), classes);

    const valores = UFS.slice(0, SU).map((_, u) => metricaUf(partes, u, classes));
    const escala = faixas(valores.filter((v) => v != null), 5) || d3.scaleThreshold().domain([1]).range(rampa(2));
    const fmtCorte = S.metricaUF === "abs" ? fInt : S.metricaUF === "hab" ? (x) => L.format(",~r")(x) : (x) => L.format(".2~%")(x);
    const alternar = (u) => { S.ufs.has(u) ? S.ufs.delete(u) : S.ufs.add(u); atualizar(); };
    mapaEstados(document.getElementById("uf-mapa"), valores, escala,
      (ev, u) => mostrarDica(ev, `<b>${UFS[u][1]}</b>${linhasDica(classes.map((c) => ({ c, v: partes[u][c] })))}<div class="tot"><span>${nomeMetrica}</span><span>${valores[u] == null ? "—" : fmt(valores[u])}</span></div>`),
      alternar);
    legendaFaixas(document.getElementById("uf-escala"), escala, fmtCorte, valores.some((v) => v == null) ? "Sem dado" : null);

    const linhas = valores.map((v, u) => ({ v, u })).filter((d) => d.v != null).sort((a, b) => b.v - a.v).map(({ u }) => {
      const p = new Float64Array(CL.length);
      classes.forEach((c) => {
        const x = partes[u][c];
        p[c] = S.metricaUF === "abs" ? x : S.metricaUF === "hab" ? (x / POP[S.ate][u]) * 1000 : x / TOTAL[S.ate][u];
      });
      return { nome: UFS[u][1], titulo: `${UFS[u][1]} (${nomeMetrica})`, partes: p, sel: S.ufs.has(u), u };
    });
    if (S.semUF && S.metricaUF === "abs") {
      linhas.push({ nome: "Sem UF informada", titulo: "Sem UF informada (estoque ainda não emplacado)", partes: partes[SU] });
    }
    barras(document.getElementById("uf-ranking"), linhas, classes, fmt, { clique: (l) => { if (l.u != null) alternar(l.u); } });
  }

  // ---------- mapa por município ----------
  function mapaMunicipios(el, valores, escala, aoPassar, aoClicar) {
    if (!GEO) return semMalha(el);
    const w = el.clientWidth, h = el.clientHeight, chave = `${w}x${h}|${[...S.ufs].sort().join(",")}`;
    if (el._chave !== chave) {
      el._chave = chave; el.innerHTML = "";
      const mun = S.ufs.size ? GEO.municipios.filter((f) => S.ufs.has(f.u)) : GEO.municipios;
      const est = S.ufs.size ? GEO.estados.filter((f) => S.ufs.has(f.u)) : GEO.estados;
      const proj = d3.geoMercator().fitExtent([[6, 6], [w - 40, h - 6]], { type: "FeatureCollection", features: est });
      const caminho = d3.geoPath(proj);
      const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img").attr("aria-label", "Mapa dos municípios");
      const g = svg.append("g");
      g.append("g").selectAll("path").data(mun).join("path").attr("class", "mun").attr("d", caminho);
      g.append("g").selectAll("path").data(est).join("path").attr("class", "fronteira").attr("d", caminho);
      comZoom(el, svg, g, w, h);
    }
    d3.select(el).selectAll("path.mun")
      .style("fill", (f) => { const v = f.i == null ? 0 : valores[f.i]; return v == null ? "var(--grade)" : v > 0 ? escala(v) : "var(--zero)"; })
      .on("pointermove", (ev, f) => aoPassar(ev, f)).on("pointerleave", esconderDica).on("click", (_, f) => aoClicar(f));
  }

  // ---------- Municípios ----------
  function desenharMunicipios() {
    const classes = classesOrdenadas();
    const M = D.municipios, partes = M.cod.map(() => new Float64Array(CL.length));
    for (let k = 0; k < M.v.length; k++) {
      const i = M.i[k];
      if (ufAtiva(M.u[i]) && S.tipos.has(M.t[k]) && S.classes.has(M.c[k])) partes[i][M.c[k]] += M.v[k];
    }
    const busca = S.buscaMun.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "");
    let linhas = M.cod.map((cod, i) => {
      const v = soma(classes.map((c) => partes[i][c]));
      return { cod, nome: M.nome[i], uf: UFS[M.u[i]][0], u: M.u[i], v, partes: partes[i],
        hab: M.pop[i] ? (v / M.pop[i]) * 1000 : null, frota: todosTipos() && M.total[i] ? v / M.total[i] : null };
    }).filter((l) => l.v > 0 && ufAtiva(l.u));
    desenharMapaMunicipios(linhas, partes, classes);
    const comFrota = linhas.length, totalSel = soma(linhas.map((l) => l.v));
    const topo = linhas.slice().sort((a, b) => b.v - a.v);
    const top10 = soma(topo.slice(0, 10).map((l) => l.v));
    cartoes(document.getElementById("mun-cartoes"), [
      { rotulo: "Municípios com ao menos um veículo", valor: fInt(comFrota), det: `de ${fInt(M.u.filter(ufAtiva).length)} municípios na seleção` },
      { rotulo: "Frota na seleção", valor: fInt(totalSel), det: rotMes(MESES[ULTIMO]) },
      { rotulo: "Os 10 maiores municípios", valor: fPct(totalSel ? top10 / totalSel : null), det: "da frota da seleção" },
      { rotulo: "Maior frota", valor: topo[0] ? esc(topo[0].nome) : "—", det: topo[0] ? `${topo[0].uf} · ${fInt(topo[0].v)} veículos` : "" },
    ]);
    if (busca) linhas = linhas.filter((l) => l.nome.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "").includes(busca));
    document.getElementById("mun-sub").textContent = `${rotMes(MESES[ULTIMO])} · ${descricao({ semUf: false })}`;
    const total = tabela(document.getElementById("mun-tabela"), [
      { k: "pos", rot: "#", n: true, ord: false, html: (_, i) => `<span class="etiqueta">${i + 1}</span>` },
      { k: "nome", rot: "Município" }, { k: "uf", rot: "UF" },
      { k: "v", rot: "Veículos", n: true, fmt: fInt },
      { k: "hab", rot: "Por mil hab.", n: true, fmt: (x) => (x == null ? "—" : f2(x)) },
      { k: "frota", rot: "% da frota", n: true, fmt: (x) => (x == null ? "—" : L.format(".2%")(x)) },
      { k: "comp", rot: "Composição", ord: false, html: (l) => miniBarra(l.partes, classes) },
    ], linhas, { ordem: S.ordMun, limite: S.limiteMun, aoOrdenar: (o) => { S.ordMun = o; desenharMunicipios(); } });
    const mais = document.getElementById("mun-mais");
    mais.hidden = total <= S.limiteMun;
    mais.onclick = () => { S.limiteMun += 100; desenharMunicipios(); };
    document.getElementById("mun-csv").onclick = () => baixarCSV("municipios_selecao.csv",
      ["cod_municipio_ibge", "municipio", "uf", ...classes.map((c) => CL[c]), "total", "por_mil_habitantes", "participacao_frota"],
      linhas.sort((a, b) => b.v - a.v).map((l) => [l.cod, l.nome, l.uf, ...classes.map((c) => l.partes[c]), l.v, l.hab ?? "", l.frota ?? ""]));
  }

  function desenharMapaMunicipios(linhas, partes, classes) {
    const M = D.municipios, metrica = S.metricaMun;
    const fmt = metrica === "abs" ? fInt : metrica === "hab" ? f2 : (x) => L.format(".2%")(x);
    const fmtCorte = metrica === "abs" ? fInt : metrica === "hab" ? (x) => L.format(",~r")(x) : (x) => L.format(".2~%")(x);
    const nomeMetrica = { abs: "veículos", hab: "veículos por mil habitantes", frota: "% da frota total do município" }[metrica];
    const semFrota = metrica === "frota" && !todosTipos();
    const valor = (i) => {
      const v = soma(classes.map((c) => partes[i][c]));
      if (metrica === "abs") return v;
      if (metrica === "hab") return M.pop[i] ? (v / M.pop[i]) * 1000 : null;
      return semFrota ? null : M.total[i] ? v / M.total[i] : null;
    };
    const valores = M.cod.map((_, i) => (ufAtiva(M.u[i]) ? valor(i) : 0));
    const escala = faixas(valores.filter((v, i) => v != null && ufAtiva(M.u[i])));
    const onde = S.ufs.size ? rotuloUfs() : "Brasil";
    document.getElementById("mun-mapa-titulo").textContent = S.ufs.size === 1 ? `Municípios de ${onde}` : "Mapa por município";
    document.getElementById("mun-mapa-sub").textContent = `${rotMes(MESES[ULTIMO])} · ${descricao({ uf: false })} · ${nomeMetrica}`;
    document.getElementById("mun-escala-sub").textContent = semFrota ? "% da frota só com todos os tipos de veículo" : `${nomeMetrica}, em seis faixas com o mesmo número de municípios`;
    legendaFaixas(document.getElementById("mun-escala"), escala, fmtCorte,
      valores.some((v, i) => v == null && ufAtiva(M.u[i])) ? (semFrota ? "Sem dado" : "Sem população ou frota") : null);
    document.getElementById("mun-mapa-dica").textContent = S.ufs.size
      ? "Clique num município para buscá-lo na tabela. Arraste para mover; Ctrl + roda ou os botões para o zoom."
      : "Clique num município para abrir o mapa do estado dele. Arraste para mover; Ctrl + roda ou os botões para o zoom.";
    document.getElementById("mun-voltar").hidden = !S.ufs.size;
    if (escala) mapaMunicipios(document.getElementById("mun-mapa"), valores, escala, (ev, f) => {
      const i = f.i, nome = i == null ? `Município ${f.cod}` : M.nome[i];
      const corpo = i == null ? "<div>Nenhum veículo na seleção</div>"
        : linhasDica(classes.map((c) => ({ c, v: partes[i][c] }))) + `<div class="tot"><span>${nomeMetrica}</span><span>${valores[i] == null ? "—" : fmt(valores[i])}</span></div>`;
      mostrarDica(ev, `<b>${esc(nome)} (${UFS[f.u][0]})</b>${corpo}`);
    }, (f) => {
      if (!S.ufs.size) { S.ufs = new Set([f.u]); atualizar(); return; }
      if (f.i == null) return;
      S.buscaMun = M.nome[f.i]; document.getElementById("mun-busca").value = S.buscaMun; desenharMunicipios();
      document.getElementById("mun-tabela").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    else { document.getElementById("mun-mapa").innerHTML = '<div class="vazio">Nada na seleção.</div>'; document.getElementById("mun-mapa")._chave = null; }

    // destaques: por habitante e % da frota, só municípios com 20 mil habitantes ou mais (senão vence o minúsculo)
    const minimo = metrica === "abs" ? 0 : 20000;
    const idx = new Map(M.cod.map((c, i) => [c, i]));
    const top = linhas.map((l) => ({ l, i: idx.get(l.cod) }))
      .filter(({ i }) => valores[i] != null && (M.pop[i] || 0) >= minimo)
      .sort((a, b) => valores[b.i] - valores[a.i]).slice(0, 10);
    document.getElementById("mun-top-sub").textContent = minimo ? `${nomeMetrica}; municípios com 20 mil habitantes ou mais` : nomeMetrica;
    legenda(document.getElementById("mun-legenda"), classes);
    barras(document.getElementById("mun-top"), top.map(({ l, i }) => {
      const p = new Float64Array(CL.length);
      classes.forEach((c) => { p[c] = metrica === "abs" ? partes[i][c] : metrica === "hab" ? (partes[i][c] / M.pop[i]) * 1000 : partes[i][c] / M.total[i]; });
      return { nome: `${l.nome} (${l.uf})`, partes: p };
    }), classes, fmt);
  }

  // ---------- Marcas e modelos ----------
  function desenharModelos() {
    const classes = classesOrdenadas();
    const Mo = D.modelos, partes = Mo.nome.map(() => new Float64Array(CL.length)), tipos = Mo.nome.map(() => new Float64Array(TP.length));
    for (let k = 0; k < Mo.v.length; k++) {
      if (ufAtiva(Mo.u[k]) && S.tipos.has(Mo.t[k]) && S.classes.has(Mo.c[k])) { partes[Mo.i[k]][Mo.c[k]] += Mo.v[k]; tipos[Mo.i[k]][Mo.t[k]] += Mo.v[k]; }
    }
    const porMarca = new Map();
    Mo.nome.forEach((_, i) => {
      const m = Mo.marca[i];
      if (!porMarca.has(m)) porMarca.set(m, new Float64Array(CL.length));
      const p = porMarca.get(m); classes.forEach((c) => { p[c] += partes[i][c]; });
    });
    const marcas = [...porMarca].map(([nome, p]) => ({ nome, partes: p, v: soma(classes.map((c) => p[c])) })).filter((m) => m.v > 0).sort((a, b) => b.v - a.v);
    const topo = marcas.slice(0, 15);
    if (marcas.length > 15) {
      const resto = new Float64Array(CL.length);
      marcas.slice(15).forEach((m) => classes.forEach((c) => { resto[c] += m.partes[c]; }));
      topo.push({ nome: `Demais ${marcas.length - 15} marcas`, partes: resto });
    }
    document.getElementById("marca-sub").textContent = `${rotMes(MESES[ULTIMO])} · ${descricao()}`;
    legenda(document.getElementById("marca-legenda"), classes);
    barras(document.getElementById("marca-grafico"), topo, classes, fInt, {
      clique: (l) => { if (l.nome.startsWith("Demais")) return; S.buscaMod = l.nome; document.getElementById("modelo-busca").value = l.nome; desenharModelos(); } });

    const busca = S.buscaMod.trim().toLocaleUpperCase("pt-BR");
    let linhas = Mo.nome.map((nome, i) => {
      const v = soma(classes.map((c) => partes[i][c]));
      const dom = classes.reduce((a, c) => (partes[i][c] > partes[i][a] ? c : a), classes[0]);
      const tipo = d3.maxIndex(tipos[i]);
      return { nome, marca: Mo.marca[i], v, tecnologia: CURTO_CL[CL[dom]], tipo: NOME_TP[TP[tipo]], partes: partes[i] };
    }).filter((l) => l.v > 0);
    if (busca) linhas = linhas.filter((l) => l.nome.includes(busca) || l.marca.includes(busca));
    document.getElementById("modelo-sub").textContent = `Texto de marca/modelo do RENAVAM, ${rotMes(MESES[ULTIMO])}`;
    const total = tabela(document.getElementById("modelo-tabela"), [
      { k: "nome", rot: "Modelo" }, { k: "marca", rot: "Marca" },
      { k: "tecnologia", rot: "Tecnologia", html: (l) => `${miniBarra(l.partes, classes).replace('class="mini"', 'class="mini" style="display:inline-flex;min-width:0;width:10px;vertical-align:middle;margin-right:6px"')}${l.tecnologia}` },
      { k: "tipo", rot: "Tipo" }, { k: "v", rot: "Veículos", n: true, fmt: fInt },
    ], linhas, { ordem: S.ordMod, limite: S.limiteMod, aoOrdenar: (o) => { S.ordMod = o; desenharModelos(); } });
    const mais = document.getElementById("modelo-mais");
    mais.hidden = total <= S.limiteMod;
    mais.onclick = () => { S.limiteMod += 100; desenharModelos(); };
    document.getElementById("modelo-csv").onclick = () => baixarCSV("modelos_selecao.csv",
      ["marca_modelo", "marca", ...classes.map((c) => CL[c]), "total"],
      linhas.sort((a, b) => b.v - a.v).map((l) => [l.nome, l.marca, ...classes.map((c) => l.partes[c]), l.v]));
  }

  // ---------- Validação ----------
  function desenharValidacao() {
    const A = D.abve;
    if (!A || !A.tecnologia) { document.getElementById("val-tabela").innerHTML = '<div class="vazio">Sem dados da ABVE.</div>'; return; }
    const desvio = (cresc, vendas) => {
      if (!vendas) return "—";
      const d = cresc / vendas - 1;
      return `<span class="desvio${Math.abs(d) > 0.05 ? " alto" : ""}">${fVar(d)}</span>`;
    };
    const ordemCl = ["eletrificada", "eletrico", "hibrido_plug_in", "hibrido", "hibrido_leve"];
    const acum = A.tecnologia.filter((r) => r[1] === "acumulado");
    const eletr = acum.find((r) => r[2] === "eletrificada");
    if (eletr) cartoes(document.getElementById("val-cartoes"), [
      { rotulo: `Vendas da ABVE, ${A.periodo}`, valor: fInt(eletr[3]), det: "eletrificados leves (BEV + PHEV + HEV)" },
      { rotulo: "Crescimento da frota na base", valor: fInt(eletr[4]), det: "mesmo período, UFs informadas" },
      { rotulo: "Diferença", valor: fVar(eletr[4] / eletr[3] - 1), det: "contra a ABVE publicada" },
      { rotulo: "Diferença no rótulo atual", valor: fVar(eletr[4] / eletr[5] - 1), det: "ABVE com o histórico reclassificado" },
    ]);
    const linhas = A.tecnologia.filter((r) => ordemCl.includes(r[2]))
      .sort((a, b) => (b[1] === "acumulado") - (a[1] === "acumulado") || a[0].localeCompare(b[0])
        || ordemCl.indexOf(a[2]) - ordemCl.indexOf(b[2]))
      .map((r) => ({ periodo: r[1] === "acumulado" ? `${r[0]} (acumulado)` : r[0], classe: NOME_CL[r[2]], vendas: r[3], cresc: r[4], rot: r[5],
        forte: r[2] === "eletrificada" }));
    tabela(document.getElementById("val-tabela"), [
      { k: "periodo", rot: "Período", html: (l) => (l.forte ? `<b>${esc(l.periodo)}</b>` : `<span class="etiqueta">${esc(l.periodo)}</span>`) },
      { k: "classe", rot: "Tecnologia", html: (l) => (l.forte ? `<b>${l.classe}</b>` : l.classe) },
      { k: "vendas", rot: "Vendas ABVE", n: true, fmt: fInt }, { k: "cresc", rot: "Crescimento da frota", n: true, fmt: fInt },
      { k: "d", rot: "Diferença", n: true, html: (l) => desvio(l.cresc, l.vendas) },
      { k: "d2", rot: "No rótulo atual", n: true, html: (l) => desvio(l.cresc, l.rot) },
    ], linhas);
    document.getElementById("val-uf-sub").textContent = `Eletrificados leves, ${A.uf_periodo} (acumulado)`;
    const ufs = A.uf.filter((r) => r[1] === "eletrificada").map((r) => ({ uf: r[0], vendas: r[2], cresc: r[3], rot: r[4], d: r[2] ? r[3] / r[2] - 1 : null }));
    tabela(document.getElementById("val-uf"), [
      { k: "uf", rot: "UF" }, { k: "vendas", rot: "Vendas ABVE", n: true, fmt: fInt }, { k: "cresc", rot: "Crescimento", n: true, fmt: fInt },
      { k: "d", rot: "Diferença", n: true, html: (l) => desvio(l.cresc, l.vendas) },
    ], ufs, { ordem: S.ordValUf || ["vendas", -1], aoOrdenar: (o) => { S.ordValUf = o; desenharValidacao(); } });
  }

  // ---------- Dados ----------
  function desenharDados() {
    const kb = (b) => (b > 1e6 ? f1(b / 1e6) + " MB" : fInt(Math.max(1, b / 1e3)) + " kB");
    tabela(document.getElementById("dados-tratados"), [
      { k: "arquivo", rot: "Arquivo", html: (l) => `<a href="${esc(l.url)}" download>${esc(l.arquivo)}</a>` },
      { k: "descricao", rot: "Conteúdo", html: (l) => `<span class="etiqueta">${esc(l.descricao)}</span>` },
      { k: "bytes", rot: "Tamanho", n: true, fmt: kb },
    ], D.arquivos);
    const link = (f) => {
      if (!f) return "—";
      const texto = `${f.arquivo.split(".").pop()} · ${f.origem || "fonte"}`;
      return f.url ? `<a href="${esc(f.url)}" title="${esc(f.arquivo)}">${esc(texto)}</a>` : `<span title="${esc(f.arquivo)}">${esc(texto)}</span>`;
    };
    const obs = (r) => [r.modelo, r.combustivel].filter((f) => f && (f.ajuste || f.incluido === false))
      .map((f) => esc(f.ajuste || "fora da série")).join("; ");
    const brutos = document.getElementById("dados-brutos");
    if (!D.fontes.length) brutos.innerHTML = '<div class="vazio">Lista de arquivos não gerada (rode com --atualizar-fontes).</div>';
    else tabela(brutos, [
      { k: "mes", rot: "Mês", fmt: rotMes },
      { k: "modelo", rot: "Por marca/modelo", html: (r) => link(r.modelo) },
      { k: "combustivel", rot: "Por combustível", html: (r) => link(r.combustivel) },
      { k: "obs", rot: "Observação", html: (r) => `<span class="etiqueta">${obs(r)}</span>` },
    ], D.fontes.slice().reverse());
    const doc = (nome) => (D.arquivos.find((a) => a.arquivo === nome) || {}).url || D.meta.repositorio;
    document.getElementById("link-leiame").href = doc("LEIAME.md");
    document.getElementById("link-dicionario").href = doc("DICIONARIO.md");
    document.getElementById("link-repo").href = D.meta.repositorio;
  }

  // ---------- dúvidas ----------
  const CONTATO = "demob@mme.gov.br";
  document.getElementById("faq-lista").href = `${D.meta.repositorio}/issues`;
  document.querySelectorAll(".link-licenca").forEach((a) => { a.href = `${D.meta.repositorio}/blob/main/LICENSE`; });
  document.getElementById("citar-ano").textContent = D.meta.gerado.slice(0, 4);
  document.getElementById("link-regras").href = `${D.meta.repositorio}/tree/main/src/eletromobilidade/dados`;
  document.getElementById("duvida-texto").addEventListener("input", () => { document.getElementById("duvida-aviso").hidden = true; });
  document.querySelector("#duvida-form .envio").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-via]");
    if (!b) return;
    const campo = (id) => document.getElementById(id).value.trim();
    const texto = campo("duvida-texto"), contexto = campo("duvida-contexto");
    document.getElementById("duvida-aviso").hidden = Boolean(texto);
    if (!texto) { document.getElementById("duvida-texto").focus(); return; }
    const titulo = "Painel: " + texto.split("\n")[0].slice(0, 60);
    if (b.dataset.via === "github") {
      // issue é pública: nome e e-mail ficam de fora
      const corpo = (contexto ? `**Aba e filtros:** ${contexto}\n\n` : "") + texto;
      window.open(`${D.meta.repositorio}/issues/new?title=${encodeURIComponent(titulo)}&body=${encodeURIComponent(corpo)}`, "_blank", "noopener");
    } else {
      const dados = [["Aba e filtros", contexto], ["Nome", campo("duvida-nome")], ["E-mail", campo("duvida-email")]]
        .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
      const corpo = dados.length ? `${texto}\n\n${dados.join("\n")}` : texto;
      location.href = `mailto:${CONTATO}?subject=${encodeURIComponent(titulo)}&body=${encodeURIComponent(corpo)}`;
    }
  });

  // ---------- início ----------
  document.getElementById("cobertura").textContent = `${rotMes(MESES[0])} a ${rotMes(MESES[ULTIMO])}`;
  document.getElementById("gerado").textContent = `Atualizado em ${D.meta.gerado.split("-").reverse().join("/")}`;
  montarFiltros();
  segmentado("evo-modo", "modoEvo", desenharEvolucao);
  segmentado("energia-modo", "modoEnergia", desenharEnergia);
  segmentado("uf-metrica", "metricaUF", desenharEstados);
  segmentado("mun-metrica", "metricaMun", desenharMunicipios);
  document.getElementById("mun-voltar").addEventListener("click", () => {
    S.ufs.clear(); S.buscaMun = ""; document.getElementById("mun-busca").value = ""; atualizar();
  });
  document.getElementById("evo-tabela-bt").addEventListener("click", () => { S.tabelaEvo = !S.tabelaEvo; desenharEvolucao(); });
  document.getElementById("mun-busca").addEventListener("input", (ev) => { S.buscaMun = ev.target.value; S.limiteMun = 50; desenharMunicipios(); });
  document.getElementById("modelo-busca").addEventListener("input", (ev) => { S.buscaMod = ev.target.value; S.limiteMod = 50; desenharModelos(); });
  document.querySelector(".abas").addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) irPara(b.dataset.aba); });
  document.addEventListener("click", (ev) => { const a = ev.target.closest("[data-ir]"); if (a) { ev.preventDefault(); irPara(a.dataset.ir); } });
  window.addEventListener("hashchange", () => irPara(location.hash.slice(1)));
  let espera;
  window.addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(() => DESENHOS[S.aba](), 150); });
  irPara(location.hash.slice(1) || "inicio");
})();
