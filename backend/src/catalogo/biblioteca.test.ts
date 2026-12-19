/** Filtros, temas do mestre e modo Mesa em cima do catálogo de verdade. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Faixa } from "@painel/comum/tipos";
import { filtrosDeFabrica, type FiltroSalvo } from "@painel/navegador/filtros";
import { Dicionario } from "@painel/navegador/temas";
import { Acervo } from "../dados/acervo";
import { ModoDaMesa } from "../dados/mesa";
import { calar } from "../registro";
import { Biblioteca } from "./biblioteca";
import { PASTA_CATALOGO } from "./compilar";
import { CatalogoDoApp } from "./servico";

let pasta: string;
let b: Biblioteca;
let salvos: FiltroSalvo[] = filtrosDeFabrica();

beforeAll(() => {
  calar();
  pasta = mkdtempSync(join(tmpdir(), "freddy-biblioteca-"));
  const cat = new CatalogoDoApp(PASTA_CATALOGO, join(pasta, "catalogo.db"));
  cat.preparar();
  b = new Biblioteca(new Acervo(join(pasta, "aprendidas.json")), cat, new ModoDaMesa(join(pasta, "mesa.json")), { listar: () => salvos });
});
afterAll(() => rmSync(pasta, { recursive: true, force: true }));

const dic = () => new Dicionario(b.faixas(), b.acervo.vocabularioDaBusca(), b.grupos());
const passam = (texto: string, d = dic()): Faixa[] => b.faixas().filter(d.compilar(d.ler(texto)));
const noModo = () => b.faixas().filter((b as unknown as { cabe(): (f: Faixa) => boolean }).cabe());

describe("a biblioteca", () => {
  it("modo Mesa de fábrica: a mesma peneira de antes, sem nada que quebre a imersão", () => {
    const naMesa = noModo();
    console.info("na mesa:", naMesa.length, "de", b.faixas().length);
    expect(naMesa.length).toBeGreaterThan(4500);
    for (const f of naMesa) {
      const m = b.catalogo.cat!.musicas.get(f.id)!;
      expect(["trilha-sonora", "classica", "ambiente"].some((g) => m.generos.has(g)), f.nome).toBe(true);
      expect(m.generos.has("trilha-de-novela"), f.nome).toBe(false);
      expect(m.tem_voz && !m.tags.has("coral"), f.nome).toBeFalsy();
    }
  });

  it("os filtros de fábrica acham música, e nenhuma palavra deles é desconhecida", () => {
    const d = dic();
    for (const f of salvos) {
      expect(passam(f.expressao, d).length, f.nome).toBeGreaterThan(20);
      const ver = (no: ReturnType<typeof d.ler>): void => {
        if (!no) return;
        if (no.op === "termo") expect(d.comoBusca(no), `${f.nome}: ${no.texto}`).toBe("tema");
        else if (no.op === "sem") ver(no.filho);
        else no.filhos.forEach(ver);
      };
      ver(d.ler(f.expressao));
    }
  });

  it("e, ou e sem fazem a conta certa", () => {
    const d = dic();
    const ids = (t: string) => new Set(passam(t, d).map((f) => f.id));
    const [a, c, fl, co] = [ids("combate"), ids("chefe"), ids("floresta"), ids("coral")];
    const esperado = b.faixas().filter((f) => (a.has(f.id) || c.has(f.id)) && fl.has(f.id) && !co.has(f.id)).map((f) => f.id);
    expect(esperado.length).toBeGreaterThan(3);
    expect([...ids("(combate ou chefe) e floresta sem coral")]).toEqual(esperado);
  });

  it("tema próprio em música do catálogo: grava, filtra, e o chat entende", () => {
    const antes = passam("floresta")[0];
    const doCatalogo = noModo().filter((f) => f.temas.includes("anos 2020")).slice(0, 3);
    expect(b.mudarTemas([...doCatalogo.map((f) => f.id), "nao-existe"], ["Cripta do Lich"], [])).toBe(3);
    expect(b.mudarTemas([doCatalogo[0].id], ["cripta do lich"], [])).toBe(0); // já tinha
    expect(passam("cripta do lich")).toHaveLength(3);
    expect(b.faixas().find((f) => f.id === doCatalogo[0].id)!.temas.length).toBe(doCatalogo[0].temas.length + 1);
    expect(dic().temas.get("cripta do lich")!.grupo).toBe("meus");
    expect(b.buscar("cripta do lich")).toMatchObject({ total: 3, entendeu: true });
    const naMesa = new Set(noModo().map((f) => f.id));
    expect(doCatalogo.every((f) => naMesa.has(f.id))).toBe(true); // não sai da mesa
    expect(b.mudarTemas(doCatalogo.map((f) => f.id), [], ["cripta do lich"])).toBe(3);
    expect(dic().temas.has("cripta do lich")).toBe(false);
    expect(antes.temas).toEqual(passam("floresta")[0].temas);
  });

  it("filtro salvo pelo nome e expressão no chat; frase comum continua com o catálogo", () => {
    salvos = [...salvos, { id: "x", nome: "Emboscada", expressao: "combate e floresta", fixado: true, atualizadaEm: 1 }];
    const certas = new Set(passam("combate e floresta").map((f) => f.id));
    const r = b.buscar("emboscada");
    expect(r.musicas.length).toBeGreaterThan(0);
    expect(r.musicas.every((m) => certas.has(m.faixaId!))).toBe(true);
    expect(b.buscar("(combate ou chefe) sem coral").entendeu).toBe(true);
    expect(b.buscar("triste e bloodborne").musicas.every((m) => m.faixaId!.startsWith("bloodborne"))).toBe(true);
    expect(b.buscar("sertanejo").fora).toBe(true);
  });

  it("a regra da mesa é do mestre", () => {
    const antes = noModo().length;
    b.mesa.mudar({ regra: "jazz" });
    expect(noModo().filter((f) => !f.ficha?.ensinada).every((f) => f.temas.includes("jazz") || f.ficha!.marcas.includes("jazz"))).toBe(true);
    b.mesa.mudar({ regra: "" });
    expect(noModo()).toHaveLength(antes);
  });

  it("é rápido: montar tudo uma vez, e filtrar num instante", () => {
    let t = performance.now();
    const d = dic();
    const montar = performance.now() - t;
    const arvore = d.ler("(combate ou chefe) e floresta sem coral");
    t = performance.now();
    d.contar(b.faixas().filter(d.compilar(arvore)));
    const filtrar = performance.now() - t;
    console.info(`montar ${montar.toFixed(0)} ms, filtrar ${filtrar.toFixed(0)} ms`);
    expect(filtrar).toBeLessThan(300);
  });
});
