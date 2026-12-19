/** O catálogo dentro do app (catalogo/servico.ts). */

import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MESA_PADRAO, cabeNaMesa } from "@painel/navegador/imersao";
import { calar } from "../registro";
import { PASTA_CATALOGO, compilar } from "./compilar";
import { CatalogoDoApp } from "./servico";

let pasta: string;
let cat: CatalogoDoApp;

beforeAll(() => {
  calar();
  pasta = mkdtempSync(join(tmpdir(), "freddy-servico-"));
  cat = new CatalogoDoApp(PASTA_CATALOGO, join(pasta, "catalogo.db"));
  cat.preparar();
});
afterAll(() => rmSync(pasta, { recursive: true, force: true }));

const musica = (faixaId: string | undefined) => cat.cat!.musicas.get(faixaId!)!;

describe("CatalogoDoApp", () => {
  it("compila sozinho e fica pronto", () => {
    expect(cat.erro).toBeNull();
    expect(cat.pronto).toBe(true);
    expect(cat.quantas).toBeGreaterThan(5000);
  });

  it("pedido vira músicas pra fila", () => {
    const r = cat.buscar("pagode anos 90 pro churrasco");
    expect(r.entendeu).toBe(true);
    expect(r.musicas.length).toBeGreaterThan(0);
    expect(r.musicas.length).toBeLessThanOrEqual(15);
    for (const m of r.musicas) {
      expect(m.link.startsWith("https://www.youtube.com/watch?v=")).toBe(true);
      expect(m.titulo).toContain(" - "); // "Artista - Título"
      expect(musica(m.faixaId).generos.has("pagode")).toBe(true);
    }
  });

  it("pedido pelo nome traz a certa primeiro", () => {
    expect(cat.buscar("evidências").musicas[0].titulo).toContain("Evidências");
  });

  it("RPG continua funcionando", () => {
    const r = cat.buscar("triste e bloodborne");
    expect(r.musicas.length).toBeGreaterThan(0);
    expect(r.musicas.every((m) => m.faixaId!.startsWith("bloodborne"))).toBe(true);
  });

  it("'e depois' divide o pedido", () => {
    const r = cat.buscar("um pagode e depois um rock internacional", 10);
    expect(musica(r.musicas[0].faixaId).generos.has("pagode")).toBe(true);
    expect(musica(r.musicas.at(-1)!.faixaId).generos.has("rock")).toBe(true);
  });

  it("modo Mesa: a regra em cima do catálogo de verdade", () => {
    const faixas = cat.faixasParaAcervo();
    const naMesa = faixas.filter((f) => cabeNaMesa(f.id, f.ficha, MESA_PADRAO));
    expect(naMesa.length).toBeGreaterThan(4000);
    for (const f of naMesa) {
      const m = musica(f.id);
      const generos = [...m.generos.keys()];
      expect(generos.some((g) => ["trilha-sonora", "classica", "ambiente"].includes(g)), f.nome).toBe(true);
      expect(m.generos.has("trilha-de-novela"), f.nome).toBe(false);
      expect(m.tem_voz && !m.tags.has("coral"), f.nome).toBeFalsy();
    }
    const tristes = naMesa.filter((f) => f.ficha!.climas.includes("triste"));
    expect(tristes.length).toBeGreaterThan(150);
    expect(faixas.filter((f) => f.ficha!.climas.includes("triste")).length).toBeGreaterThan(tristes.length);
    for (const id of new Set(faixas.flatMap((f) => [...f.ficha!.climas, ...f.ficha!.lugares, ...f.ficha!.ocasioes, ...f.ficha!.generos])))
      expect(cat.nomesDosFiltros[id], id).toBeTruthy();
  });

  it("a ficha segue os temas que o mestre mudou", () => {
    const base = { id: "elden-ring-tema-principal", nome: "x", link: "x", escopo: "faixa_individual", origem: { nome: "Elden Ring", tipo: "jogo" }, temas: [], categorias: ["descanso"] };
    expect(cat.comFicha(base).ficha!.cenas).toContain("rpg-abertura");
    expect(cat.comFicha(base, true).ficha).toMatchObject({ cenas: ["rpg-descanso"], climas: [], energia: 4, mesa: true });
    expect(cat.comFicha({ ...base, id: "ensinada" }).ficha).toMatchObject({ cenas: ["rpg-descanso"], mesa: true, canto: false });
  });

  it("palavra que não conhece deixa pro resto", () => {
    expect(cat.buscar("triste zzzxqw")).toEqual({ musicas: [], total: 0, entendeu: false });
  });

  it("sem CSV não quebra", () => {
    const fora = new CatalogoDoApp(join(pasta, "nao-existe"), join(pasta, "c.db"));
    fora.preparar();
    expect(fora.pronto).toBe(false);
    expect(fora.erro).toBeTruthy();
    expect(fora.buscar("pagode").musicas).toEqual([]);
  });

  it("com a compilação por fora dá no mesmo", async () => {
    const outra = join(pasta, "outra");
    const fora = new CatalogoDoApp(PASTA_CATALOGO, join(outra, "catalogo.db"));
    let chamou = 0;
    await fora.prepararFora(async (csv, db) => {
      chamou += 1;
      return compilar(csv, db).erros;
    });
    expect(fora.pronto).toBe(true);
    expect(fora.quantas).toBe(cat.quantas);
    expect(chamou).toBe(0); // os mesmos CSV já estavam carregados neste processo: nem compila

    const quebrada = new CatalogoDoApp(PASTA_CATALOGO, join(outra, "catalogo.db"));
    await quebrada.prepararFora(async () => {
      throw new Error("o compilador sumiu");
    });
    expect(quebrada.pronto).toBe(true); // idem: não precisou do compilador
  });

  it("com o banco que vem montado no app, só abre (não monta nada)", async () => {
    const pronto = join(pasta, "pronto.db");
    compilar(PASTA_CATALOGO, pronto);
    const doMestre = join(pasta, "mestre.db");
    const doApp = new CatalogoDoApp(join(pasta, "nao-existe"), doMestre, pronto); // sem CSV: só pode vir do pronto
    await doApp.prepararFora(async () => {
      throw new Error("não era pra compilar");
    });
    await doApp.tentado;
    expect(doApp.erro).toBeNull();
    expect(doApp.quantas).toBe(cat.quantas);
    expect(existsSync(doMestre)).toBe(false);
  });

  it("banco do app estragado: monta dos CSV", async () => {
    const estragado = join(pasta, "estragado.db");
    writeFileSync(estragado, "isto não é um banco");
    const c = new CatalogoDoApp(PASTA_CATALOGO, join(pasta, "catalogo.db"), estragado);
    c.preparar();
    expect(c.pronto).toBe(true);
    expect(c.quantas).toBe(cat.quantas);
  });

  it("avisa que a carga terminou mesmo quando falha", async () => {
    const c = new CatalogoDoApp(join(pasta, "nao-existe"), join(pasta, "x.db"));
    c.preparar();
    await c.tentado;
    expect(c.erro).toBeTruthy();
  });

  it("as faixas pro modo Acervo têm temas, categorias e link", () => {
    const faixas = cat.faixasParaAcervo();
    expect(faixas.length).toBeGreaterThan(9000);
    const doRpgAntigo = [...cat.cat!.musicas.values()].filter((x) => x.lote === "rpg-legado").map((x) => x.id);
    expect(doRpgAntigo.length).toBeGreaterThan(500);
    expect(faixas.some((f) => doRpgAntigo.includes(f.id))).toBe(false); // essas já estão no acervo antigo
    const elden = faixas.find((f) => f.id === "elden-ring-tsukasa-saitoh-elden-ring-main-theme")!;
    expect(elden.origem).toEqual({ nome: "Elden Ring", tipo: "jogo" });
    expect(elden.temas).toContain("anos 2020");
    expect(elden.categorias).toContain("epico");
    expect(faixas.some((f) => f.temas.includes("instrumental"))).toBe(true);
    expect(cat.faixasParaAcervo(new Set([elden.id])).some((f) => f.id === elden.id)).toBe(false);
  });
});
