/** O cérebro do chat (o mesmo pro Discord e, um dia, pro painel) e o token do bot. */

import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NadaEncontrado, type YoutubeDados } from "../audio/fontes/youtube";
import { ReprodutorFalso } from "../audio/reprodutorFalso";
import { filtrosDeFabrica } from "@painel/navegador/filtros";
import { Biblioteca } from "../catalogo/biblioteca";
import { PASTA_CATALOGO } from "../catalogo/compilar";
import { CatalogoDoApp } from "../catalogo/servico";
import { Acervo } from "../dados/acervo";
import { ModoDaMesa } from "../dados/mesa";
import { Playlists } from "../dados/playlists";
import { Segredos, VARIAVEL } from "../dados/segredos";
import { calar } from "../registro";
import { Motor } from "../salas/motor";
import { AJUDA, Conversa, falaDoEvento } from "./cerebro";

calar();

const m = (n: number) => ({ titulo: `Música ${n}`, link: `https://www.youtube.com/watch?v=v${n}` });

const youtubeFalso: YoutubeDados = {
  info: async (link) => ({ titulo: "Vídeo Colado", link, duracaoSegundos: 200 }),
  buscar: async (texto) => {
    if (texto === "nada existe") throw new NadaEncontrado(texto);
    return { titulo: `Achei ${texto}`, link: "https://www.youtube.com/watch?v=yt1", duracaoSegundos: 100 };
  },
  conferir: async () => ({ titulo: "Vídeo Colado" }),
  varios: async () => [],
  playlist: async () => [],
};

let pasta: string;
let motor: Motor;
let playlists: Playlists;
let conversa: Conversa;
const diz = (texto: string) => conversa.responder(texto);

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), "freddy-conversa-"));
  motor = new Motor(new ReprodutorFalso());
  playlists = new Playlists(join(pasta, "playlists.json"));
  conversa = new Conversa(motor, new Acervo(join(pasta, "aprendidas.json")), playlists, youtubeFalso);
});
afterEach(async () => {
  await motor.executar({ tipo: "parar" });
  rmSync(pasta, { recursive: true, force: true });
});

function ligarBiblioteca(): CatalogoDoApp {
  const cat = new CatalogoDoApp(PASTA_CATALOGO, join(pasta, "catalogo.db"));
  cat.preparar();
  conversa.biblioteca = new Biblioteca(conversa.acervo, cat, new ModoDaMesa(join(pasta, "mesa.json")), { listar: filtrosDeFabrica });
  return cat;
}

describe("Conversa", () => {
  it("busca no acervo e comandos", async () => {
    expect(await diz("toca calmo e hollow knight")).toMatch(/^Tocando \*\*/);
    expect(motor.estado().tocando?.origem).toBe("Hollow Knight");
    expect(await diz("fila")).toContain("Próximas:");
    expect(await diz("pula")).toMatch(/^Pulei\b/);
    expect(await diz("volume 30")).toBe("Volume em 30%");
    expect(await diz("qual o volume?")).toBe("O volume está em 30%.");
    expect(await diz("repete")).toContain("Repetindo");
    expect(await diz("para de repetir")).toContain("desligada");
    expect(await diz("para")).toBe("Parei");
    expect(await diz("pausa")).toBe("Não tem nada tocando.");
  });

  it("catálogo novo vem antes do acervo antigo", async () => {
    const cat = ligarBiblioteca();
    conversa.biblioteca!.mesa.mudar({ modo: "livre" });
    expect(await diz("toca pagode anos 90")).toMatch(/^Tocando \*\*/);
    const tocando = motor.estado().tocando!;
    expect(cat.cat!.musicas.get(tocando.faixaId!)!.generos.has("pagode")).toBe(true);
    expect(tocando.titulo).toContain(" - ");
    // o que o catálogo não entende inteiro continua indo pro acervo antigo e pro YouTube
    expect(await diz("toca uma coisa que nao tem no acervo zzz")).toContain("procurei no YouTube");
  });

  it("modo Mesa: a mesma regra do painel", async () => {
    const cat = ligarBiblioteca();
    const naFila = () => [motor.estado().tocando, ...motor.estado().proximas].filter((x) => x !== null);
    for (const pedido of ["toca triste", "toca música triste", "toca combate", "toca taverna animada"]) {
      await diz(pedido);
      expect(naFila().length, pedido).toBeGreaterThan(0);
      for (const x of naFila()) {
        const generos = cat.cat!.musicas.get(x.faixaId!)!.generos;
        expect(["trilha-sonora", "classica", "ambiente"].some((g) => generos.has(g)), `${pedido}: ${x.titulo}`).toBe(true);
      }
      await motor.executar({ tipo: "parar" });
    }
    expect(await diz("toca sertanejo")).toContain("fora do modo Mesa");
    expect(naFila()).toEqual([]);
    expect(await diz("toca uma coisa que nao tem no acervo zzz")).toContain("É essa?");
    expect(naFila()).toEqual([]);
    expect(await diz("toca assim mesmo")).toContain("Tocando");
    expect(await diz("toca assim mesmo")).toContain("Não tem nada esperando");
    await motor.executar({ tipo: "parar" });
    expect(await diz("modo livre")).toContain("**Livre**");
    expect(await diz("toca sertanejo")).toMatch(/^Tocando/);
  });

  it("link e busca livre", async () => {
    expect(await diz("toca https://youtu.be/abc")).toBe("Tocando **Vídeo Colado**");
    expect(await diz("toca uma coisa que nao tem no acervo zzz")).toContain("procurei no YouTube: **Achei uma coisa que nao tem no acervo zzz**, na fila (posição 1)");
    expect(await diz("toca nada existe")).toContain("nem no acervo nem no YouTube");
  });

  it("playlists pelo Discord", async () => {
    expect(await diz("playlists")).toContain("Nenhuma playlist");
    await motor.executar({ tipo: "adicionar", musicas: [m(1), m(2)] });
    expect(await diz("salva a fila como Sessão 12")).toBe("Salvei a playlist **Sessão 12** com 2 músicas");
    expect(await diz('salva a fila como "Sessão 12"')).toContain("Atualizei");
    expect(playlists.listar()).toHaveLength(1);
    await motor.executar({ tipo: "parar" });
    await motor.executar({ tipo: "adicionar", musicas: [m(9)] });
    expect(await diz("toca a playlist sessao 12")).toContain("Tocando a playlist **Sessão 12** (2 músicas)");
    const e = motor.estado();
    expect([e.tocando, ...e.proximas].map((x) => x?.titulo)).toEqual(["Música 1", "Música 2"]);
    expect(await diz("põe a playlist sessão 12 na fila")).toContain("Pus a playlist");
    expect(await diz("toca a playlist dragão")).toContain('Não achei a playlist "dragão"');
    expect(await diz("playlists")).toContain("**Sessão 12** (2 músicas)");
  });

  it("ajuda e não entendi", async () => {
    expect(await diz("")).toBe(AJUDA);
    expect(await diz("ajuda")).toBe(AJUDA);
    expect(await diz("bom dia")).toContain("Não entendi");
  });

  it("sair e markdown", () => {
    expect(Conversa.querSair("sai da call")).toBe(true);
    expect(Conversa.querSair("toca sai")).toBe(false);
    expect(falaDoEvento({ tipo: "tocando_agora", musica: { uid: "u", titulo: "a*b", link: "x" } })).toBe("Tocando agora **a\\*b**");
  });
});

describe("Segredos (o token do bot)", () => {
  it("guarda, lê e esquece", () => {
    const s = new Segredos(join(pasta, "discord.json"));
    expect(s.token()).toBeNull();
    s.guardar("  abc.def  ");
    expect(s.token()).toBe("abc.def");
    expect(JSON.parse(readFileSync(join(pasta, "discord.json"), "utf-8"))).toEqual({ token: "abc.def" });
    if (process.platform !== "win32") expect(statSync(join(pasta, "discord.json")).mode & 0o777).toBe(0o600);
    s.esquecer();
    expect(s.token()).toBeNull();
  });

  it("variável de ambiente ganha", () => {
    const s = new Segredos(join(pasta, "discord.json"));
    s.guardar("do-arquivo");
    process.env[VARIAVEL] = "do-ambiente";
    try {
      expect(s.token()).toBe("do-ambiente");
      expect(s.doAmbiente).toBe(true);
    } finally {
      delete process.env[VARIAVEL];
    }
  });
});
