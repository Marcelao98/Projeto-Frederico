/**
 * Playlists salvas, num JSON na pasta do mestre (ver config.pastaPadrao).
 *
 * Mesmo formato do PlaylistSalva do painel (frontend/src/estado/playlists.ts):
 * {id, nome, musicas, atualizadaEm}. A lista fica da mais recente pra mais velha.
 */

import type { Musica } from "@painel/comum/tipos";
import { gravarJson, lerJson } from "./arquivos";

export interface PlaylistSalva {
  id: string;
  nome: string;
  musicas: Musica[];
  atualizadaEm: number;
}

export class Playlists {
  constructor(readonly arquivo: string) {}

  listar(): PlaylistSalva[] {
    return lerJson<{ playlists: PlaylistSalva[] }>(this.arquivo, { playlists: [] }).playlists;
  }

  /** Cria ou substitui (pelo id) e põe no topo da lista. */
  salvar(playlist: PlaylistSalva): PlaylistSalva {
    gravarJson(this.arquivo, { playlists: [playlist, ...this.listar().filter((p) => p.id !== playlist.id)] });
    return playlist;
  }

  excluir(id: string): boolean {
    const lista = this.listar();
    const restantes = lista.filter((p) => p.id !== id);
    if (restantes.length === lista.length) return false;
    gravarJson(this.arquivo, { playlists: restantes });
    return true;
  }
}

/** minúsculas, sem acento e sem pontuação: "Sessão 12 — a cripta" → "sessao 12 a cripta". */
function limpo(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^\p{L}\p{N}_ ]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

export function mesmoNome(a: string, b: string): boolean {
  return limpo(a) === limpo(b);
}

/**
 * Nome igual ganha; senão as que começam com o texto; senão as que têm
 * todas as palavras (igual ao acharPlaylist do painel).
 */
export function acharPlaylist(texto: string, lista: PlaylistSalva[]): PlaylistSalva[] {
  const alvo = limpo(texto);
  if (!alvo) return [];
  const iguais = lista.filter((p) => limpo(p.nome) === alvo);
  if (iguais.length) return iguais;
  const comecam = lista.filter((p) => limpo(p.nome).startsWith(alvo));
  if (comecam.length) return comecam;
  const palavras = alvo.split(" ");
  return lista.filter((p) => palavras.every((w) => ` ${limpo(p.nome)} `.includes(` ${w}`)));
}
