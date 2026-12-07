/** Trilhas instrumentais: limpar título, escolher faixa, marcar e importar. */

import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Video } from "./bloco";
import { PASTA_CATALOGO, carregar, conferir } from "./compilar";
import * as ost from "./ost";
import { colunasDe, gravar, ler, type Linha } from "./tabelas";

const OBRA: Linha = {
  id: "jogo-teste", nome: "Hollow Knight", tipo: "jogo", ano: "2017",
  compositor: "Christopher Larkin", apelidos: "hk", grupo: "indie", meta: "3", playlist: "", nota: "",
}; // prettier-ignore

const v = (title: string, id: string, duration = 180, channel = "Fulano"): Video => ({ title, id, duration, channel });

describe("extrair", () => {
  it("tira o lixo do título", () => {
    const casos: Record<string, string> = {
      "Hollow Knight OST - Greenpath": "Greenpath",
      "Souls of Fire - Dark Souls Soundtrack 01": "Souls of Fire",
      "01. Dirtmouth": "Dirtmouth",
      "Greenpath (Hollow Knight Original Soundtrack)": "Greenpath",
      "🎵 RPG Combat Music | Paladin's Resolve": "Paladin's Resolve",
      "Hollow Knight - City of Tears": "City of Tears",
      "Nighttime Coming (Yoru Kitaru) - Spirited Away Ost「02」": "Nighttime Coming (Yoru Kitaru)",
    };
    for (const [bruto, limpo] of Object.entries(casos)) expect(ost.limparTitulo(bruto, "Hollow Knight"), bruto).toBe(limpo);
  });

  it("corta cover, compilação, vinheta e repetida", () => {
    const videos = [
      v("Hollow Knight OST - Greenpath", "a"), v("Greenpath (piano cover)", "b"),
      v("Hollow Knight Full OST", "c", 5000), v("Greenpath", "d"), v("Vinheta", "e", 10),
      v("City of Tears", "f", 180, "Christopher Larkin"),
    ]; // prettier-ignore
    const f = ost.faixasValidas(OBRA, videos);
    expect(f.map((x) => x.titulo)).toEqual(["Greenpath", "City of Tears"]);
    expect(f.map((x) => x.oficial)).toEqual(["0", "1"]);
    expect(f.map((x) => x.ordem)).toEqual(["1", "2"]);
  });

  it("playlist de arranjo não serve", () => {
    expect(ost.notaDaPlaylist(OBRA, "Hollow Knight Piano Collection", 30)).toBe(0);
    expect(ost.notaDaPlaylist(OBRA, "Elden Ring OST", 30)).toBe(0);
    const outra = { ...OBRA, id: "outra", nome: "Outro Jogo", apelidos: "hk" };
    expect(ost.nomesProprios(OBRA, [OBRA, outra])).toEqual(["Hollow Knight"]);
    expect(ost.notaDaPlaylist(OBRA, "Hollow Knight (Original Soundtrack)", 30)).toBeGreaterThan(ost.notaDaPlaylist(OBRA, "Hollow Knight songs", 30));
  });
});

describe("marcar e importar", () => {
  let tmp = "";
  let cat = "";
  let pastaOst = "";
  let faixas: Linha[] = [];

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), "freddy-ost-"));
    cat = join(tmp, "catalogo");
    cpSync(PASTA_CATALOGO, cat, { recursive: true, filter: (origem) => !origem.endsWith("ost") && !origem.endsWith("blocos") });
    pastaOst = join(cat, "ost");
    gravar(join(pastaOst, "obras.csv"), ost.COLUNAS_OBRA, [OBRA]);
    faixas = ost.faixasValidas(OBRA, [v("Greenpath", "a"), v("Mantis Lords", "b"), v("Jingle", "c")]);
    ost.aplicarMarcas(faixas, [
      "1|rpg-exploracao|floresta|calmo,misterioso|2|3|S|harpa,cordas|foco,relaxar|70|",
      "2|rpg-chefe||epico,tenso|5|3|E|orquestra||80|",
      "3||||||X",
    ]);
    gravar(join(pastaOst, "faixas", `${OBRA.id}.csv`), ost.COLUNAS_FAIXA, faixas);
  });
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  it("as marcas viram colunas", () => {
    const [f1, f2, f3] = faixas;
    expect([f1.climas, f1.estavel, f1.ocasioes, f1.uso]).toEqual(["calmo|misterioso", "1", "foco|relaxar", "rpg-exploracao"]);
    expect([f2.essencial, f2.estavel, f2.tem_voz]).toEqual(["1", "0", "0"]);
    expect(f3.fora).toBe("1");
    const tags = new Map(ler(join(cat, "tags.csv")).map((x) => [x.id, x.gaveta]));
    expect(ost.conferirFaixas(faixas, tags)).toEqual([]);
    expect(ost.conferirFaixas([{ ...f1, climas: "calmo", ocasioes: "rpg-chefe" }], tags).length).toBeGreaterThanOrEqual(2);
    expect(ost.aplicarMarcas(faixas, ["9|x"])[1]).toEqual(["faixa '9' não existe"]);
    expect(ost.situacao(faixas)).toBe("PRONTA");
  });

  it("importa, compila e é idempotente", () => {
    for (let i = 0; i < 2; i++) {
      const rel = ost.importar(cat, pastaOst);
      expect([rel.entraram, rel.fora, rel.erros]).toEqual([2, 1, []]);
    }
    const d = carregar(cat);
    expect(conferir(d).erros).toEqual([]);
    const novas = d.musicas.filter((m) => m.lote === ost.LOTE);
    expect(novas.map((m) => m.titulo).sort()).toEqual(["Greenpath", "Mantis Lords"]);
    const g = novas.find((m) => m.titulo === "Greenpath")!;
    expect([g.obra, g.estavel, g.ano]).toEqual(["jogo-teste", "1", "2017"]);
    expect(d.musica_genero).toContainEqual({ musica: g.id, genero: "trilha-de-jogo", peso: "1.0" });
    expect(d.obras.some((o) => o.id === "jogo-teste")).toBe(true);
  });

  it("importar de novo mantém a conferência dos links", () => {
    ost.importar(cat, pastaOst);
    const caminho = join(cat, "fontes.csv");
    const fontes = ler(caminho);
    const alvo = fontes.find((f) => f.musica.startsWith("jogo-teste"))!;
    alvo.viva = "0";
    alvo.conferida_em = "2026-11-20";
    gravar(caminho, colunasDe(caminho), fontes);
    ost.importar(cat, pastaOst);
    const depois = ler(caminho).find((f) => f.endereco === alvo.endereco)!;
    expect([depois.viva, depois.conferida_em]).toEqual(["0", "2026-11-20"]);
  });
});
