/** Acervo com ajustes e aprendidas, e a planilha (CSV). Dataset de mentira numa pasta temporária. */

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PASTA_ACERVO } from "../config";
import { Acervo, FaixaNaoEncontrada } from "./acervo";
import { MusicaJaNoAcervo } from "./acervoOficial";
import { lerTabela, linhaDeCsv } from "./csv";
import * as planilha from "./planilha";

const DATASET = {
  _comentario: "teste",
  musicas: [
    {
      id: "hk-greenpath",
      nome: "Greenpath",
      link: "https://www.youtube.com/watch?v=green",
      escopo: "faixa_individual",
      origem: { nome: "Hollow Knight", tipo: "jogo" },
      temas: ["calmo", "floresta"],
      categorias: ["calmo", "natureza"],
      comentario_pessoal: "",
    },
    {
      id: "bb-cleric",
      nome: "Cleric Beast",
      link: "https://www.youtube.com/watch?v=cleric",
      escopo: "faixa_individual",
      origem: { nome: "Bloodborne", tipo: "jogo" },
      temas: ["não classificado"],
      categorias: [],
      comentario_pessoal: "",
    },
  ],
};

let pasta: string;
let acervo: Acervo;

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), "freddy-acervo-"));
  const dataset = join(pasta, "dataset");
  mkdirSync(dataset);
  writeFileSync(join(dataset, "musicas.json"), JSON.stringify(DATASET), "utf-8");
  copyFileSync(join(PASTA_ACERVO, "vocabulario.json"), join(dataset, "vocabulario.json"));
  acervo = new Acervo(join(pasta, "mestre", "aprendidas.json"), dataset);
});
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

describe("ajustes", () => {
  it("editar temas recalcula categorias e não mexe no dataset", () => {
    const f = acervo.editar("bb-cleric", { temas: ["Chefe", "terror", "chefe", " "] });
    expect(f.temas).toEqual(["chefe", "terror"]);
    expect(f.categorias).toContain("chefe");
    expect(acervo.faixa("bb-cleric").temas).toEqual(["chefe", "terror"]);
    const dataset = JSON.parse(readFileSync(join(pasta, "dataset", "musicas.json"), "utf-8"));
    expect(dataset.musicas[1].temas).toEqual(["não classificado"]);
    expect(existsSync(join(pasta, "mestre", "ajustes.json"))).toBe(true);
  });

  it("voltar ao original apaga o ajuste", () => {
    acervo.editar("hk-greenpath", { nome: "Greenpath (remix)" });
    expect(acervo.ajustes()).toHaveProperty("hk-greenpath");
    acervo.editar("hk-greenpath", { nome: "Greenpath" });
    expect(acervo.ajustes()).toEqual({});
  });

  it("temas vazios viram não classificado", () => {
    expect(acervo.editar("hk-greenpath", { temas: [] }).temas).toEqual(["não classificado"]);
  });

  it("só campos editáveis", () => {
    const hack = { link: "https://youtu.be/hack", id: "x", comentario_pessoal: "linda" };
    const f = acervo.editar("hk-greenpath", hack);
    expect(f.link).toBe("https://www.youtube.com/watch?v=green");
    expect(f.comentario_pessoal).toBe("linda");
  });

  it("faixa que não existe", () => {
    expect(() => acervo.editar("nada", { temas: ["x"] })).toThrow(FaixaNaoEncontrada);
  });

  it("editar aprendida muda o próprio arquivo", () => {
    const nova = acervo.aprender("Taverna", "https://youtu.be/tav", ["alegre"]);
    acervo.editar(nova.id, { temas: ["taverna", "alegre"] });
    expect(acervo.aprendidas()[0].temas).toEqual(["taverna", "alegre"]);
    expect(acervo.ajustes()).toEqual({});
  });

  it("aprender vídeo repetido", () => {
    expect(() => acervo.aprender("x", "https://youtu.be/green", [])).toThrow(MusicaJaNoAcervo);
  });

  it("aprender dá id sem repetir e limita os temas", () => {
    const a = acervo.aprender("Taverna!", "https://youtu.be/tav1", ["a", "b", "c", "d", "e", "f"]);
    const b = acervo.aprender("Taverna", "https://youtu.be/tav2", []);
    expect([a.id, b.id]).toEqual(["descoberta-em-mesa-taverna", "descoberta-em-mesa-taverna-2"]);
    expect(a.temas).toHaveLength(5);
    expect(b.temas).toEqual(["não classificado"]);
  });
});

describe("planilha", () => {
  const linhas = (texto: string) => lerTabela(texto.replace(/^﻿/, ""), ";").linhas;

  function editarEComparar(mexer: (linhas: Record<string, string>[]) => void): planilha.Resumo {
    const todas = linhas(planilha.exportar(acervo));
    mexer(todas);
    const texto = linhaDeCsv([...planilha.COLUNAS], ";") + todas.map((l) => linhaDeCsv(planilha.COLUNAS.map((c) => l[c] ?? ""), ";")).join("");
    return planilha.comparar(acervo, texto);
  }
  const vazio = () => Object.fromEntries(planilha.COLUNAS.map((c) => [c, ""]));

  it("exportar", () => {
    const texto = planilha.exportar(acervo);
    expect(texto.startsWith("﻿id;nome;franquia;link;temas;categorias;comentario")).toBe(true);
    const [primeira] = linhas(texto);
    expect(primeira.temas).toBe("calmo, floresta");
    expect(primeira.franquia).toBe("Hollow Knight");
  });

  it("ida e volta sem mexer não muda nada", () => {
    const r = editarEComparar(() => {});
    expect([r.mudancas, r.novas, r.ignoradas]).toEqual([{}, [], []]);
  });

  it("mudar temas e aplicar", () => {
    const r = editarEComparar((l) => {
      l[1].temas = "chefe; terror | sangue";
      l[1].categorias = "isso aqui é ignorado";
    });
    expect(r.mudancas).toEqual({ "bb-cleric": { temas: ["chefe", "terror", "sangue"] } });
    expect(r.exemplos[0].antes).toEqual(["não classificado"]);
    planilha.aplicar(acervo, r);
    expect(acervo.faixa("bb-cleric").temas).toEqual(["chefe", "terror", "sangue"]);
  });

  it("linha nova e linhas tortas", () => {
    const r = editarEComparar((l) => {
      l.push({ ...vazio(), nome: "Taverna", link: "https://youtu.be/tav", temas: "taverna" });
      l.push({ ...vazio(), nome: "Sem link", temas: "x" });
      l.push({ ...vazio(), id: "inventado", temas: "x" });
      l.push({ ...vazio(), nome: "Repetida", link: "https://youtu.be/green" });
      l.push(vazio()); // em branco: some
    });
    expect(r.novas).toEqual([["Taverna", "https://youtu.be/tav", ["taverna"]]]);
    expect(r.ignoradas.map((i) => i.linha)).toEqual([5, 6, 7]);
    planilha.aplicar(acervo, r);
    expect(acervo.aprendidas()[0].nome).toBe("Taverna");
  });

  it("apagar linha não apaga faixa", () => {
    const r = editarEComparar((l) => void l.shift());
    planilha.aplicar(acervo, r);
    expect(acervo.faixas()).toHaveLength(2);
  });

  it("aceita vírgula como separador", () => {
    const texto = 'id,nome,temas\nbb-cleric,Cleric Beast,"chefe, terror"\n';
    expect(planilha.comparar(acervo, texto).mudancas).toEqual({ "bb-cleric": { temas: ["chefe", "terror"] } });
  });

  it("planilha sem as colunas", () => {
    expect(() => planilha.comparar(acervo, "a;b\n1;2\n")).toThrow(planilha.PlanilhaInvalida);
    expect(() => planilha.comparar(acervo, "")).toThrow(planilha.PlanilhaInvalida);
  });

  it("campo com aspas, ponto e vírgula e quebra de linha vai e volta inteiro", () => {
    acervo.editar("hk-greenpath", { comentario_pessoal: 'a "melhor"; de longe\nsegunda linha' });
    const [primeira] = linhas(planilha.exportar(acervo));
    expect(primeira.comentario).toBe('a "melhor"; de longe\nsegunda linha');
    expect(editarEComparar(() => {}).mudancas).toEqual({});
  });
});
