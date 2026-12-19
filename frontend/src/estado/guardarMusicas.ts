/** Guardar uma ou várias músicas numa playlist ou coleção, com a frase que a tela mostra. */

import type { Musica } from "../comum/tipos";
import { colecaoPorId, porMusicasNaColecao } from "./colecoes";
import { MAX_NA_PLAYLIST, adicionarVariasNaPlaylist, playlists, salvarPlaylist } from "./playlists";

const musicas = (n: number) => `${n} música${n === 1 ? "" : "s"}`;

export function guardarNaPlaylist(id: string, lista: Musica[]): string {
  const nome = playlists.ler().find((p) => p.id === id)?.nome;
  if (nome === undefined) return "Essa playlist não existe mais";
  return frase(nome, lista, adicionarVariasNaPlaylist(id, lista));
}

/** Como músicas soltas da coleção. */
export function guardarNaColecao(id: string, lista: Musica[]): string {
  const nome = colecaoPorId(id)?.nome;
  if (nome === undefined) return "Essa coleção não existe mais";
  return frase(nome, lista, porMusicasNaColecao(id, lista));
}

function frase(nome: string, lista: Musica[], r: { entraram: number; jaEstavam: number; naoCouberam: number }): string {
  if (lista.length === 1) {
    const { titulo } = lista[0];
    if (r.naoCouberam) return `"${nome}" está cheia (cabem ${MAX_NA_PLAYLIST})`;
    return r.jaEstavam ? `"${titulo}" já está em "${nome}"` : `"${titulo}" entrou em "${nome}"`;
  }
  const avisos = [
    r.jaEstavam ? `${r.jaEstavam} já estava${r.jaEstavam === 1 ? "" : "m"} lá` : "",
    r.naoCouberam ? `${r.naoCouberam} não couberam (máximo ${MAX_NA_PLAYLIST})` : "",
  ].filter(Boolean);
  return `${musicas(r.entraram)} em "${nome}"${avisos.length ? ` (${avisos.join(", ")})` : ""}`;
}

/** Cria a playlist com as músicas; se o nome já existe, acrescenta na que existe (não troca o que tem lá). */
export function guardarEmNova(nome: string, lista: Musica[]): { id: string; frase: string } | null {
  const limpo = nome.trim();
  if (!limpo) return null;
  const existente = playlists.ler().find((p) => p.nome.trim().toLowerCase() === limpo.toLowerCase());
  if (existente) return { id: existente.id, frase: guardarNaPlaylist(existente.id, lista) };
  const { id } = salvarPlaylist(limpo, []);
  const r = adicionarVariasNaPlaylist(id, lista);
  const avisos = [
    r.jaEstavam ? `${r.jaEstavam} repetida${r.jaEstavam === 1 ? "" : "s"} de fora` : "",
    r.naoCouberam ? `${r.naoCouberam} não couberam, máximo ${MAX_NA_PLAYLIST}` : "",
  ].filter(Boolean);
  const resto = avisos.length ? ` (${avisos.join(", ")})` : "";
  return { id, frase: `Playlist "${limpo}" criada com ${lista.length === 1 ? `"${lista[0].titulo}"` : musicas(r.entraram)}${resto}` };
}
