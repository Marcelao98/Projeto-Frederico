import { afterEach, describe, expect, it } from "vitest";
import type { ApiFreddy } from "../api/freddy";
import { guardarEmNova, guardarNaPlaylist } from "./guardarMusicas";
import {
  adicionarVariasNaPlaylist,
  excluirPlaylist,
  playlists,
  salvarPlaylist,
  usarPlaylistsDoFreddy,
  usarPlaylistsDoNavegador,
  type PlaylistSalva,
} from "./playlists";

function freddyFalso(inicial: PlaylistSalva[] = []) {
  let lista = [...inicial];
  const chamadas: string[] = [];
  const api = {
    playlists: async () => lista,
    salvarPlaylist: async (p: PlaylistSalva) => {
      chamadas.push(`salvar ${p.nome}`);
      lista = [p, ...lista.filter((x) => x.id !== p.id)];
      return p;
    },
    excluirPlaylist: async (id: string) => {
      chamadas.push(`excluir ${id}`);
      lista = lista.filter((x) => x.id !== id);
    },
  } as unknown as ApiFreddy;
  return { api, chamadas, lista: () => lista };
}

const musica = { titulo: "M", link: "https://youtu.be/m" };

describe("playlists", () => {
  afterEach(() => {
    usarPlaylistsDoNavegador();
    for (const p of playlists.ler()) excluirPlaylist(p.id);
  });

  it("sem o Freddy, salva no navegador; mesmo nome substitui", () => {
    salvarPlaylist("Cripta", [musica]);
    salvarPlaylist("cripta", [musica, musica]);
    expect(playlists.ler().map((p) => [p.nome, p.musicas.length])).toEqual([["cripta", 2]]);
  });

  it("mudanças seguidas chegam no Freddy na ordem, mesmo se a primeira demora", async () => {
    const f = freddyFalso();
    const salvar = f.api.salvarPlaylist.bind(f.api);
    let primeira = true;
    f.api.salvarPlaylist = async (p) => {
      if (primeira) {
        primeira = false;
        await new Promise((r) => setTimeout(r, 20));
      }
      return salvar(p);
    };
    await usarPlaylistsDoFreddy(f.api, () => true);
    guardarEmNova("Rápida", [musica]);
    await new Promise((r) => setTimeout(r, 40));
    expect(f.lista()[0].musicas).toHaveLength(1);
  });

  it("várias de uma vez: sem repetir vídeo, e diz o que não coube", () => {
    const m = (n: number) => ({ titulo: `M${n}`, link: `https://youtu.be/m${n}` });
    const { id } = salvarPlaylist("Muitas", [m(1)]);
    expect(guardarNaPlaylist(id, [m(1), m(2), m(2), m(3)])).toBe('2 músicas em "Muitas" (2 já estavam lá)');
    expect(adicionarVariasNaPlaylist(id, Array.from({ length: 1200 }, (_, i) => m(i + 10)))).toEqual({ entraram: 997, jaEstavam: 0, naoCouberam: 203 });
    expect(playlists.ler()[0].musicas).toHaveLength(1000);
    expect(guardarEmNova("muitas", [m(2)])?.frase).toBe('"M2" já está em "Muitas"'); // não troca a que existe
    expect(guardarEmNova("Outra", [m(1), m(2), m(1)])?.frase).toBe('Playlist "Outra" criada com 2 músicas (1 repetida de fora)');
    expect(guardarEmNova("  ", [m(1)])).toBeNull();
  });

  it("com o Freddy, usa as dele e grava lá", async () => {
    const f = freddyFalso([{ id: "x", nome: "Do Freddy", musicas: [], atualizadaEm: 1 }]);
    await usarPlaylistsDoFreddy(f.api, () => true);
    expect(playlists.ler().map((p) => p.nome)).toEqual(["Do Freddy"]);
    salvarPlaylist("Nova", [musica]);
    excluirPlaylist("x");
    await new Promise((r) => setTimeout(r));
    expect(f.chamadas).toEqual(["salvar Nova", "excluir x"]);
    expect(f.lista().map((p) => p.nome)).toEqual(["Nova"]);
  });

  it("primeira vez: oferece levar as do navegador, uma vez só", async () => {
    salvarPlaylist("Antiga", [musica]);
    salvarPlaylist("Mais nova", [musica]);
    const f = freddyFalso();
    let perguntas = 0;
    await usarPlaylistsDoFreddy(f.api, () => (perguntas++, true));
    expect(perguntas).toBe(1);
    expect(f.lista().map((p) => p.nome)).toEqual(["Mais nova", "Antiga"]);

    const outro = freddyFalso();
    await usarPlaylistsDoFreddy(outro.api, () => (perguntas++, true));
    expect(perguntas).toBe(1);
  });
});
