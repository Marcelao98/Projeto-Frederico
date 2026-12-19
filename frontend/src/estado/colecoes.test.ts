import { beforeEach, describe, expect, it } from "vitest";
import { musicasDaColecao } from "../comum/guardados";
import { colecoes, criarColecao, excluirColecao, porMusicasNaColecao, porPlaylistNaColecao, renomearColecao } from "./colecoes";
import { excluirPlaylist, mudarPlaylist, playlists, salvarPlaylist } from "./playlists";

const m = (n: number) => ({ titulo: `M${n}`, link: `https://youtu.be/m${n}` });

describe("coleções", () => {
  beforeEach(() => {
    colecoes.escrever([]);
    playlists.escrever([]);
  });

  it("junta playlists, álbuns e músicas soltas, na ordem", () => {
    const a = salvarPlaylist("Cripta", [m(1), m(2)]);
    const b = salvarPlaylist("Hollow Knight", [m(3)]);
    const { id } = criarColecao("Campanha do Lich")!;
    expect(porPlaylistNaColecao(id, b.id)).toBe(true);
    expect(porPlaylistNaColecao(id, a.id)).toBe(true);
    expect(porPlaylistNaColecao(id, a.id)).toBe(false);
    expect(porMusicasNaColecao(id, [m(9), m(9), m(8)])).toEqual({ entraram: 2, jaEstavam: 1, naoCouberam: 0 });
    const titulos = () => musicasDaColecao(colecoes.ler()[0], playlists.ler()).map((x) => x.titulo);
    expect(titulos()).toEqual(["M3", "M1", "M2", "M9", "M8"]);
    excluirPlaylist(a.id); // a playlist apagada só some da coleção
    expect(titulos()).toEqual(["M3", "M9", "M8"]);
    excluirColecao(id);
    expect(playlists.ler().map((p) => p.nome)).toEqual(["Hollow Knight"]);
  });

  it("nomes: não repete, e renomear recusa o de outra", () => {
    const a = criarColecao("Lich")!;
    expect(criarColecao(" lich ")!.id).toBe(a.id);
    const b = criarColecao("Dragão")!;
    expect(renomearColecao(b.id, "LICH")).toContain("já existe");
    expect(renomearColecao(b.id, "dragao")).toBeNull();
    expect(criarColecao("  ")).toBeNull();
  });

  it("salvar a fila por cima de uma playlist não apaga as anotações dela", () => {
    const p = salvarPlaylist("Sessão", [m(1)]);
    const notas = { m1: { geral: "calma", marcas: [] } };
    mudarPlaylist(p.id, () => ({ notas, tipo: "album" }));
    expect(salvarPlaylist("sessao", [m(1), m(2)])).toMatchObject({ id: p.id, notas, tipo: "album", musicas: [{}, {}] });
  });
});
