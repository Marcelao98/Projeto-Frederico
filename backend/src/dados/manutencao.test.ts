/** A manutenção do acervo oficial: formato do arquivo, descoberta, extrair, mesclar, categorizar e promover. */

import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Faixa } from "@painel/comum/tipos";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PASTA_ACERVO } from "../config";
import { Acervo } from "./acervo";
import { CAMINHO, MusicaJaNoAcervo, adicionarDescoberta, formatar, lerDataset, vocabularioOficial } from "./acervoOficial";
import { StagingInvalido, categorizar, limparTitulo, mesclar, montarFaixas, promover, videosDisponiveis } from "./manutencao";

const LINK = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const GREENPATH: Faixa = {
  id: "hollow-knight-greenpath",
  nome: "Greenpath",
  link: "https://www.youtube.com/watch?v=ccc",
  escopo: "faixa_individual",
  origem: { nome: "Hollow Knight", tipo: "jogo" },
  temas: ["exploração", "sereno", "calmo"],
  comentario_pessoal: "",
} as Faixa;

let pasta: string;
let arquivo: string;
const vocabulario = vocabularioOficial();
const musicas = () => lerDataset(arquivo).musicas;

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), "freddy-manutencao-"));
  arquivo = join(pasta, "musicas.json");
  writeFileSync(arquivo, JSON.stringify({ _comentario: "teste", musicas: [GREENPATH] }), "utf-8");
});
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

describe("formato do musicas.json", () => {
  it("regravar o acervo de verdade não muda um byte", () => {
    expect(formatar(lerDataset(CAMINHO))).toBe(readFileSync(CAMINHO, "utf-8"));
  });

  it("recategorizar o acervo de verdade não muda nada", () => {
    const dataset = lerDataset(CAMINHO);
    categorizar(dataset, vocabulario);
    expect(formatar(dataset)).toBe(readFileSync(CAMINHO, "utf-8"));
  });
});

describe("faixa descoberta em mesa", () => {
  it("grava com temas e categorias", () => {
    const entrada = adicionarDescoberta("Bard's Song", LINK, ["triste"], arquivo);
    expect(entrada.id).toBe("descoberta-em-mesa-bards-song");
    expect(entrada.origem).toEqual({ nome: "Descoberta em mesa", tipo: "outro" });
    expect(entrada.categorias).toContain("triste");
    expect(musicas().at(-1)).toEqual(entrada);
  });

  it("sem temas vira não classificado", () => {
    expect(adicionarDescoberta("Bard's Song", LINK, [], arquivo).temas).toEqual(["não classificado"]);
  });

  it("não duplica pelo link", () => {
    adicionarDescoberta("Bard's Song", LINK, ["triste"], arquivo);
    expect(() => adicionarDescoberta("Outro título", "https://youtu.be/dQw4w9WgXcQ?t=5", [], arquivo)).toThrow(MusicaJaNoAcervo);
    // nem se já estava no acervo desde antes
    expect(() => adicionarDescoberta("Greenpath", GREENPATH.link, [], arquivo)).toThrow(MusicaJaNoAcervo);
    expect(musicas()).toHaveLength(2);
  });

  it("id repetido ganha sufixo", () => {
    adicionarDescoberta("Tema", LINK, [], arquivo);
    expect(adicionarDescoberta("Tema", "https://www.youtube.com/watch?v=outro", [], arquivo).id).toBe("descoberta-em-mesa-tema-2");
  });
});

describe("extrair uma playlist", () => {
  it("limpa o lixo do título do YouTube", () => {
    expect(limparTitulo("Hollow Knight OST - Greenpath")).toBe("Greenpath");
    expect(limparTitulo("01 Dirtmouth")).toBe("Dirtmouth");
    expect(limparTitulo("【Audio】 Weight of the World (NieR:Automata Original Soundtrack)")).toBe("Weight of the World");
    expect(limparTitulo("City Ruins (NieR:Automata Original Soundtrack")).toBe("City Ruins");
    expect(limparTitulo("Só o nome")).toBe("Só o nome");
  });

  it("monta as faixas sem repetir id nem a origem no id", () => {
    const videos = videosDisponiveis([
      { id: "a1", title: "Hollow Knight OST - Greenpath" },
      { id: "a2", title: "[Deleted video]" },
      { id: "a3", title: "Hollow Knight OST - Greenpath" },
      { id: "a4", title: "White Defender (Hollow Knight: Hidden Dreams)" },
      { id: null, title: "sem id" },
    ]);
    const faixas = montarFaixas(videos, "Hollow Knight", "jogo");
    expect(faixas.map((f) => f.id)).toEqual(["hollow-knight-greenpath", "hollow-knight-greenpath-2", "hollow-knight-white-defender-hidden-dreams"]);
    expect(faixas[0]).toEqual({
      id: "hollow-knight-greenpath",
      nome: "Greenpath",
      link: "https://www.youtube.com/watch?v=a1",
      escopo: "faixa_individual",
      origem: { nome: "Hollow Knight", tipo: "jogo" },
      temas: ["não classificado"],
      comentario_pessoal: "",
    });
  });
});

describe("mesclar", () => {
  const nova = (id: string, nome: string, video: string, temas = ["triste"]): Faixa =>
    ({ id, nome, link: `https://youtu.be/${video}`, escopo: "faixa_individual", origem: { nome: "Hollow Knight", tipo: "jogo" }, temas }) as Faixa;

  it("entra o que é novo, com categorias; pula o que já existe", () => {
    const dataset = lerDataset(arquivo);
    const r = mesclar(
      dataset,
      [
        nova("hollow-knight-dirtmouth", "Dirtmouth", "novo1"),
        nova("outro-id", "Outro nome", "ccc"), // mesmo vídeo
        nova("hollow-knight-greenpath", "Greenpath 2", "novo2"), // mesmo id
        nova("mais-um", "GREENPATH", "novo3"), // mesmo nome na mesma origem
        nova("hollow-knight-city", "City of Tears", "novo4", ["não classificado"]),
        nova("repete", "Repete", "novo1"), // repetida dentro do próprio staging
      ],
      vocabulario,
    );
    expect(r.entram.map((m) => m.id)).toEqual(["hollow-knight-dirtmouth", "hollow-knight-city"]);
    expect(r.puladas).toHaveLength(4);
    expect(r.semTema.map((m) => m.nome)).toEqual(["City of Tears"]);
    expect(r.entram[0].categorias).toContain("triste");
    expect(r.entram[0].comentario_pessoal).toBe("");
    expect(dataset.musicas).toHaveLength(3);
  });

  it("staging sem campo obrigatório para tudo", () => {
    expect(() => mesclar(lerDataset(arquivo), [{ id: "x", nome: "X" } as Faixa], vocabulario)).toThrow(StagingInvalido);
  });
});

describe("categorizar", () => {
  it("põe as categorias dos temas, mantém as postas à mão e avisa quem ficou sem", () => {
    const dataset = { _comentario: "t", musicas: [{ ...GREENPATH, categorias: ["taverna"] }, { ...GREENPATH, id: "b", nome: "Sem nada", temas: ["zzz"] }] };
    expect(categorizar(dataset, vocabulario)).toEqual(["Sem nada"]);
    expect(dataset.musicas[0].categorias).toContain("taverna");
    expect(dataset.musicas[0].categorias).toContain("calmo");
    expect(dataset.musicas[0].categorias).toEqual([...dataset.musicas[0].categorias!].sort());
  });
});

describe("promover (o que o mestre mudou → acervo oficial)", () => {
  let acervo: Acervo;
  beforeEach(() => {
    const oficial = join(pasta, "acervo");
    mkdirSync(oficial);
    writeFileSync(join(oficial, "musicas.json"), JSON.stringify({ _comentario: "teste", musicas: [GREENPATH] }), "utf-8");
    copyFileSync(join(PASTA_ACERVO, "vocabulario.json"), join(oficial, "vocabulario.json"));
    arquivo = join(oficial, "musicas.json");
    acervo = new Acervo(join(pasta, "mestre", "aprendidas.json"), oficial);
    acervo.editar("hollow-knight-greenpath", { temas: ["chefe", "terror"] });
    acervo.aprender("Taverna", "https://youtu.be/tav", ["alegre"]);
    acervo.aprender("Sem tema", "https://youtu.be/semtema", []);
  });

  it("só mostrar não mexe em nada", () => {
    const r = promover(acervo, arquivo, true);
    expect([r.ajustes, r.novas]).toEqual([1, 2]);
    expect(r.linhas[0]).toBe('~ Greenpath  (temas: ["exploração","sereno","calmo"] → ["chefe","terror"])');
    expect(r.linhas[1]).toBe("+ Taverna  (alegre)  https://www.youtube.com/watch?v=tav");
    expect(musicas()).toHaveLength(1);
    expect(Object.keys(acervo.ajustes())).toHaveLength(1);
  });

  it("aplica no acervo oficial e esvazia os arquivos do mestre", () => {
    const r = promover(acervo, arquivo, false);
    expect(r.linhas).toContain("+ Taverna  → descoberta-em-mesa-taverna");
    const depois = musicas();
    expect(depois.map((m) => m.id)).toEqual(["hollow-knight-greenpath", "descoberta-em-mesa-taverna", "descoberta-em-mesa-sem-tema"]);
    expect(depois[0].temas).toEqual(["chefe", "terror"]);
    expect(depois[0].categorias).toContain("chefe");
    expect(depois[2].temas).toEqual(["não classificado"]);
    expect(acervo.ajustes()).toEqual({});
    expect(acervo.aprendidas()).toEqual([]);
    expect(promover(acervo, arquivo, false)).toEqual({ linhas: [], ajustes: 0, novas: 0 });
  });

  it("faixa aprendida que já está no acervo não duplica", () => {
    adicionarDescoberta("Taverna (oficial)", "https://youtu.be/tav", ["alegre"], arquivo);
    const r = promover(acervo, arquivo, false);
    expect(r.linhas).toContain("= Taverna já estava no acervo como descoberta-em-mesa-taverna-oficial");
    expect(musicas()).toHaveLength(3);
  });
});
