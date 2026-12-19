/** Coleções: pastas com playlists, álbuns e músicas soltas ("Campanha do Lich"). Moram no Freddy. */

import type { ApiFreddy } from "../api/freddy";
import type { Colecao, NotasDaMusica } from "../comum/guardados";
import { normalizar } from "../comum/texto";
import type { Musica } from "../comum/tipos";
import { videoId } from "../comum/youtube";
import { SEM_NOTAS, comNotas } from "../navegador/notas";
import { novoUid } from "../navegador/fila";
import { criarArmazem } from "./armazem";
import { MAX_NA_PLAYLIST, musicaLimpa, noFreddy } from "./playlists";

export const colecoes = criarArmazem<Colecao[]>([]);

export async function usarColecoesDoFreddy(api: ApiFreddy) {
  colecoes.escrever(await api.colecoes());
}

export const colecaoPorId = (id: string) => colecoes.ler().find((c) => c.id === id);
const comNome = (nome: string) => colecoes.ler().find((c) => normalizar(c.nome) === normalizar(nome));

function gravar(colecao: Colecao): Colecao {
  colecoes.escrever((lista) => [colecao, ...lista.filter((c) => c.id !== colecao.id)]);
  noFreddy((api) => api.salvarColecao(colecao));
  return colecao;
}

export function mudarColecao(id: string, mudanca: (c: Colecao) => Partial<Colecao>): Colecao | null {
  const atual = colecaoPorId(id);
  return atual ? gravar({ ...atual, ...mudanca(atual), atualizadaEm: Date.now() }) : null;
}

/** Cria (ou devolve a que já tem esse nome); null se o nome é vazio. */
export function criarColecao(nome: string): Colecao | null {
  const limpo = nome.trim();
  if (!limpo) return null;
  return comNome(limpo) ?? gravar({ id: novoUid(), nome: limpo, playlists: [], musicas: [], atualizadaEm: Date.now() });
}

/** Troca o nome. Devolve o motivo se não deu. */
export function renomearColecao(id: string, nome: string): string | null {
  const limpo = nome.trim();
  if (!limpo) return "o nome não pode ficar vazio";
  const outra = comNome(limpo);
  if (outra && outra.id !== id) return `já existe uma coleção "${limpo}"`;
  mudarColecao(id, () => ({ nome: limpo }));
  return null;
}

/** Muda as anotações de uma música solta desta coleção. */
export function anotarNaColecao(id: string, musica: Musica, mudanca: (n: NotasDaMusica) => NotasDaMusica) {
  const video = videoId(musica.link);
  mudarColecao(id, (c) => ({ notas: comNotas(c.notas, video, mudanca(c.notas?.[video] ?? SEM_NOTAS)) }));
}

/** Apaga só a pasta: as playlists e os álbuns dela continuam salvos. */
export function excluirColecao(id: string) {
  colecoes.escrever((lista) => lista.filter((c) => c.id !== id));
  noFreddy((api) => api.excluirColecao(id));
}

/** Põe a playlist ou o álbum na coleção; false se já estava. */
export function porPlaylistNaColecao(id: string, playlist: string): boolean {
  if (!colecaoPorId(id) || colecaoPorId(id)!.playlists.includes(playlist)) return false;
  mudarColecao(id, (c) => ({ playlists: [...c.playlists, playlist] }));
  return true;
}

export function porMusicasNaColecao(id: string, musicas: Musica[]): { entraram: number; jaEstavam: number; naoCouberam: number } {
  const atual = colecaoPorId(id);
  if (!atual) return { entraram: 0, jaEstavam: 0, naoCouberam: 0 };
  const videos = new Set(atual.musicas.map((m) => videoId(m.link)));
  const novas = musicas.filter((m) => !videos.has(videoId(m.link)) && videos.add(videoId(m.link)));
  const entram = novas.slice(0, Math.max(0, MAX_NA_PLAYLIST - atual.musicas.length));
  if (entram.length) mudarColecao(id, (c) => ({ musicas: [...c.musicas, ...entram.map(musicaLimpa)] }));
  return { entraram: entram.length, jaEstavam: musicas.length - novas.length, naoCouberam: novas.length - entram.length };
}
