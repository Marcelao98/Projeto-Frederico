/**
 * Catálogo novo: compila, confere as regras e roda os pedidos de ouro.
 *
 * Pedidos de ouro (acervo/catalogo/pedidos_de_ouro.csv): cada frase diz o que
 * a consulta tem que entender (colunas 'entende') e, nas 10 primeiras músicas
 * de cada parte (partes separadas por ' > '), o que todas têm que ter ('deve')
 * e o que nenhuma pode ter com clareza ('nao_pode': marcação forte). Se o
 * catálogo ainda não tem nenhuma música que cumpra o 'deve', a parte de
 * resultado fica pendente; o 'entende' é conferido sempre.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PASTA_ACERVO } from "../config";
import { lerTabela } from "../dados/csv";
import { PASTA_CATALOGO, carregar, compilar, conferir, type Resultado } from "./compilar";
import { Catalogo, alvosDaParte } from "./consulta";

const TOPO = 10;

const pedidos = lerTabela(readFileSync(join(PASTA_CATALOGO, "pedidos_de_ouro.csv"), "utf-8"), ";").linhas;

function partes(campo: string, n: number): string[][] {
  const pedacos = campo.trim() ? campo.split(/\s>\s?|^>\s|\s>$/).map((p) => p.trim()) : [];
  while (pedacos.length < n) pedacos.push("");
  return pedacos.map((p) => p.split("|").filter(Boolean));
}

let pasta: string;
let resultado: Resultado;
let cat: Catalogo;

beforeAll(() => {
  pasta = mkdtempSync(join(tmpdir(), "freddy-catalogo-"));
  const db = join(pasta, "catalogo.db");
  resultado = compilar(PASTA_CATALOGO, db);
  if (!resultado.erros.length) cat = new Catalogo(db);
});
afterAll(() => rmSync(pasta, { recursive: true, force: true }));

function cumpre(mid: string, cond: string, minimo = 0): boolean {
  const musica = cat.musicas.get(mid)!;
  const comp = /^(energia|animacao)(>=|<=)(\d)$/.exec(cond);
  if (comp) {
    const v = musica[comp[1] as "energia" | "animacao"];
    return v !== null && (comp[2] === ">=" ? v >= Number(comp[3]) : v <= Number(comp[3]));
  }
  const i = cond.indexOf(":");
  return cat.forca(musica, { tipo: cond.slice(0, i), alvo: cond.slice(i + 1), peso: 1.0 }) > minimo;
}

describe("regras do catálogo", () => {
  it("compila sem erro", () => {
    expect(resultado.erros).toEqual([]);
  });

  it("pegam música sem clima", () => {
    const d = carregar();
    const mid = d.musicas.find((x) => x.revisar === "0")!.id;
    d.musica_tag = d.musica_tag.filter((l) => l.musica !== mid);
    expect(conferir(d).erros.some((e) => e.includes("menos de 2 climas"))).toBe(true);
  });

  it("cobram ano e fonte viva fora do legado", () => {
    const d = carregar();
    const musica = d.musicas.find((x) => !x.ano)!;
    musica.lote = "bloco-01";
    for (const f of d.fontes) if (f.musica === musica.id) f.viva = "0";
    const erros = conferir(d).erros;
    expect(erros.some((e) => e.includes(musica.id) && e.includes("sem ano"))).toBe(true);
    expect(erros.some((e) => e.includes(musica.id) && e.includes("fonte viva"))).toBe(true);
  });

  it("pegam gíria apontando pro nada", () => {
    const d = carregar();
    d.palavras.push({ palavra: "xyz", tipo: "genero", alvo: "nao-existe", peso: "1" });
    expect(conferir(d).erros.some((e) => e.includes("xyz"))).toBe(true);
  });

  it("toda música do acervo migrou", () => {
    const antigas = (JSON.parse(readFileSync(join(PASTA_ACERVO, "musicas.json"), "utf-8")) as { musicas: { id: string }[] }).musicas;
    // as de RPG continuam lá, junto das dos blocos
    expect(antigas.filter((a) => !cat.musicas.has(a.id)).map((a) => a.id)).toEqual([]);
  });
});

describe("pedidos de ouro", () => {
  it(`são ${pedidos.length}`, () => expect(pedidos.length).toBeGreaterThan(100));

  for (const p of pedidos) {
    it(`${p.id}: ${p.frase}`, () => {
      const entendidas = cat.interpretar(p.frase);
      const esperado = partes(p.entende, entendidas.length);
      expect(entendidas.length, "número de partes").toBe(Math.max(esperado.length, 1));
      entendidas.forEach((parte, i) => {
        const alvos = alvosDaParte(parte);
        const faltam = (esperado[i] ?? []).filter((q) => !alvos.has(q));
        expect(faltam, `não entendeu; entendeu ${[...alvos].sort().join(", ")}`).toEqual([]);
      });
      const respostas = cat.buscar(p.frase, TOPO);
      const deves = partes(p.deve, respostas.length);
      const naos = partes(p.nao_pode, respostas.length);
      respostas.forEach((resp, i) => {
        const deve = deves[i] ?? [];
        const existe = [...cat.musicas.keys()].some((mid) => deve.every((c) => cumpre(mid, c)));
        if (deve.length && !existe) return; // pendente: o catálogo ainda não tem música que cumpra
        const ids = resp.achados.map((a) => a.musica);
        expect(ids.length, "não achou nada").toBeGreaterThan(0);
        for (const mid of ids) {
          for (const c of deve) expect(cumpre(mid, c), `${mid} não cumpre ${c}`).toBe(true);
          // 'não pode' = marcado com clareza (a curadoria), não um palpite fraco
          for (const c of naos[i] ?? []) expect(cumpre(mid, c, 0.7), `${mid} não podia ter ${c}`).toBe(false);
        }
      });
    });
  }
});
