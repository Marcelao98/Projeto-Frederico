/** Escolha do link oficial e da gravação do MusicBrainz, e a importação de um bloco. */

import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { COLUNAS, conferirLista, escolherGravacao, escolherVideo, escolherVideoIncerto, escolherVideoReserva, type Gravacao, type Video } from "./bloco";
import { PASTA_CATALOGO, carregar, compilar } from "./compilar";
import { importar } from "./importar";
import { gravar, ler } from "./tabelas";

const v = (title: string, channel: string, id = "x"): Video => ({ title, channel, id, duration: 200 });

describe("escolher o vídeo", () => {
  it("prefere o Topic ao clipe e ao cover", () => {
    const videos = [
      v("Evidências - Cover no violão", "Fulano Covers", "cover"),
      v("Chitãozinho & Xororó - Evidências (Clipe Oficial)", "Chitãozinho e Xororó", "clipe"),
      v("Evidências", "Chitãozinho & Xororó - Topic", "topic"),
    ];
    const [escolhido, motivo] = escolherVideo("Chitãozinho & Xororó", "Evidências", videos);
    expect(escolhido?.id).toBe("topic");
    expect(motivo).toContain("Topic");
  });

  it("canal VEVO", () => {
    const videos = [v("Queen - Bohemian Rhapsody (Official Video Remastered)", "Queen Official", "a"), v("Bohemian Rhapsody", "QueenVEVO", "b")];
    expect(escolherVideo("Queen", "Bohemian Rhapsody", videos)[0]?.id).toBe("b");
  });

  it("sem oficial não escolhe (letra e karaokê, com acento)", () => {
    const videos = [v("Garçom - Reginaldo Rossi (letra)", "Letras BR"), v("Garçom karaokê", "Karaokê Brasil")];
    const [escolhido, motivo] = escolherVideo("Reginaldo Rossi", "Garçom", videos);
    expect(escolhido).toBeNull();
    expect(motivo).toContain("nenhum");
    expect(escolherVideoReserva("Reginaldo Rossi", "Garçom", [v("Garçom karaokê Reginaldo Rossi", "x")])[0]).toBeNull();
  });

  it("gravadora verificada vale como oficial", () => {
    const videos: Video[] = [
      { title: "Construção | Chico Buarque (Vídeo Oficial)", channel: "Biscoito Fino", id: "bf", channel_is_verified: true },
      { title: "Chico Buarque - Construção (letra)", channel: "MPB Legendado", id: "x" },
    ];
    const [escolhido, motivo] = escolherVideo("Chico Buarque", "Construção", videos);
    expect(escolhido?.id).toBe("bf");
    expect(motivo).toContain("gravadora");
  });

  it("a reserva pega o mais visto da gravação", () => {
    const videos: Video[] = [
      { title: "Chega de saudade João Gilberto", channel: "fulano", id: "a", view_count: 4_000_000, duration: 200 },
      { title: "João Gilberto - Chega de Saudade (1959)", channel: "arquivo", id: "album", view_count: 9e9, duration: 1497 },
      { title: "Chega de Saudade - João Gilberto (cover)", channel: "beltrano", id: "c", view_count: 9e9, duration: 200 },
      { title: "Chega de Saudade", channel: "Outra Cantora", id: "d", view_count: 9e9, duration: 200 },
    ];
    expect(escolherVideo("João Gilberto", "Chega de Saudade", videos)[0]).toBeNull();
    const [escolhido, motivo] = escolherVideoReserva("João Gilberto", "Chega de Saudade", videos);
    expect(escolhido?.id).toBe("a");
    expect(motivo).toContain("não oficial");
  });

  it("o incerto pega o 1º com esse título", () => {
    const [escolhido, motivo] = escolherVideoIncerto("So What", [v("Outra", "x", "a"), v("P!NK - So What", "P!NK", "b")]);
    expect(escolhido?.id).toBe("b");
    expect(motivo).toMatch(/^não confirmado/);
  });

  it("ao vivo só quando pedido", () => {
    const videos = [v("Primeiros Erros (Chove) - Ao Vivo", "Capital Inicial - Topic", "vivo")];
    expect(escolherVideo("Capital Inicial", "Primeiros Erros (Chove)", videos)[0]).toBeNull();
    expect(escolherVideo("Capital Inicial", "Primeiros Erros (Chove)", videos, true)[0]?.id).toBe("vivo");
  });

  it("dupla com 'e' no nome do canal", () => {
    expect(escolherVideo("Leandro & Leonardo", "Pense em Mim", [v("Pense em Mim", "Leandro e Leonardo - Topic", "t")])[0]?.id).toBe("t");
  });

  it("o título tem que bater", () => {
    expect(escolherVideo("Djavan", "Oceano", [v("Outra Música", "Djavan - Topic")])[0]).toBeNull();
  });
});

describe("escolher a gravação", () => {
  const g = (title: string, artista: string, data: string, score = 100, id = "g"): Gravacao => ({
    id,
    title,
    score,
    "first-release-date": data,
    "artist-credit": [{ name: artista, artist: { name: artista } }],
  });

  it("pega o lançamento mais antigo", () => {
    const grav = [g("Evidências", "Chitãozinho & Xororó", "2005-01-01", 100, "coletanea"), g("Evidências", "Chitãozinho & Xororó", "1990-05-01", 100, "original")];
    expect(escolherGravacao("Chitãozinho & Xororó", "Evidências", grav)[0]?.id).toBe("original");
  });

  it("ignora outro artista e nota baixa", () => {
    const grav = [g("Evidências", "Banda Cover", "1985"), g("Evidências", "Chitãozinho & Xororó", "1990", 50)];
    expect(escolherGravacao("Chitãozinho & Xororó", "Evidências", grav)[0]).toBeNull();
  });

  it("dois artistas", () => {
    expect(escolherGravacao("Elis Regina & Tom Jobim", "Águas de Março", [g("Águas de Março", "Elis Regina", "1974")])[0]).not.toBeNull();
  });
});

describe("um bloco conferido", () => {
  let tmp = "";
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  const base = Object.fromEntries(COLUNAS.map((c) => [c, ""]));
  const linhas = [
    {
      ...base, artista: "Chitãozinho & Xororó", titulo: "Evidências", ano: "1992",
      genero: "sertanejo-romantico", idioma: "pt", tem_voz: "1", energia: "3", animacao: "2",
      climas: "sofrido|romantico", ocasioes: "karaoke", temas: "amor", popularidade: "98",
      essencial: "1", canta_junto: "1", explicita: "0", ao_vivo: "0",
    },
    {
      ...base, artista: "Fulano", titulo: "Sem Link", ano: "2001", genero: "pop",
      idioma: "pt", tem_voz: "1", energia: "3", animacao: "3", climas: "alegre|animado",
      popularidade: "10", essencial: "0", canta_junto: "0", explicita: "0", ao_vivo: "0",
    },
  ]; // prettier-ignore

  it("a lista passa na conferência (e o erro aparece)", () => {
    const d = carregar(PASTA_CATALOGO);
    const generos = new Set(d.generos.map((x) => x.id));
    const tags = new Map(d.tags.map((x) => [x.id, x.gaveta]));
    expect(conferirLista(linhas, generos, tags)).toEqual([]);
    const erros = conferirLista([{ ...linhas[0], ano: "92", climas: "sofrido", genero: "nao-existe" }, linhas[0]], generos, tags);
    expect(erros.join("\n")).toMatch(/ano '92'/);
    expect(erros.join("\n")).toMatch(/genero 'nao-existe' não existe/);
    expect(erros.join("\n")).toMatch(/pelo menos 2 em clima/);
    expect(erros.join("\n")).toMatch(/repetida/);
  });

  it("entra no catálogo e compila; de novo, não duplica", () => {
    tmp = mkdtempSync(join(tmpdir(), "freddy-bloco-"));
    const cat = join(tmp, "catalogo");
    cpSync(PASTA_CATALOGO, cat, { recursive: true, filter: (origem) => !origem.endsWith("blocos") });
    const blocos = join(cat, "blocos");
    mkdirSync(blocos);
    gravar(join(blocos, "bloco-02.csv"), COLUNAS, linhas);
    gravar(join(blocos, "bloco-02.musicbrainz.csv"), ["artista", "titulo", "ano_lista", "ano_mb", "confere", "mbid", "duracao", "motivo"], [
      { artista: "Chitãozinho & Xororó", titulo: "Evidências", ano_lista: "1992", ano_mb: "1990", confere: "NÃO", mbid: "abc", duracao: "270", motivo: "" },
    ]);
    gravar(join(blocos, "bloco-02.youtube.csv"), ["artista", "titulo", "endereco", "canal", "oficial", "duracao", "motivo"], [
      { artista: "Chitãozinho & Xororó", titulo: "Evidências", endereco: "https://www.youtube.com/watch?v=x", canal: "Chitãozinho & Xororó - Topic", oficial: "1", duracao: "270", motivo: "Topic" },
      { artista: "Fulano", titulo: "Sem Link", endereco: "", canal: "", oficial: "0", duracao: "", motivo: "nenhum upload oficial nos resultados" },
    ]);

    const rel = importar(cat);
    expect(rel.porBloco["bloco-02"].entrou).toBe(1);
    expect(rel.pendentes).toHaveLength(1);
    expect(rel.anosCorrigidos).toHaveLength(1);
    expect(compilar(cat, join(tmp, "c.db")).erros).toEqual([]);
    importar(cat);
    const novas = ler(join(cat, "musicas.csv")).filter((m) => m.lote === "bloco-02");
    expect(novas.map((m) => [m.titulo, m.ano])).toEqual([["Evidências", "1990"]]);
    expect(ler(join(blocos, "pendentes.csv")).map((p) => p.titulo)).toEqual(["Sem Link"]);
  });
});
