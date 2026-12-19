/**
 * O que o mestre guarda: playlists, álbuns e coleções, e as anotações de cada
 * música. O mesmo formato no painel e nos arquivos da pasta do mestre.
 */

import type { Musica } from "./tipos";

/** Um ponto da música ("1:32 o lich aparece"). O `id` fica fixo: é por ele que o soundboard vai chamar a marca. */
export interface Marca {
  id: string;
  /** Em segundos. */
  inicio: number;
  texto: string;
}

export interface NotasDaMusica {
  geral?: string;
  /** Em ordem de tempo. */
  marcas: Marca[];
}

/** Por vídeo (`videoId` do link): vale onde a música estiver na lista. */
export type Notas = Record<string, NotasDaMusica>;

/** Uma lista de músicas com nome. Álbum é a mesma coisa, só que de uma obra. */
export interface PlaylistSalva {
  id: string;
  nome: string;
  musicas: Musica[];
  atualizadaEm: number;
  /** Ausente = playlist (as de antes da 0.9.0). */
  tipo?: "playlist" | "album";
  notas?: Notas;
}

/** Uma pasta: aponta pras playlists e álbuns (apagar a pasta não apaga eles) e tem músicas soltas. */
export interface Colecao {
  id: string;
  nome: string;
  /** Os ids das playlists e álbuns, em ordem. Quem não existe mais é ignorado. */
  playlists: string[];
  musicas: Musica[];
  notas?: Notas;
  atualizadaEm: number;
}

/** As músicas da coleção, na ordem: as de cada playlist e depois as soltas. */
export function musicasDaColecao(colecao: Colecao, playlists: PlaylistSalva[]): Musica[] {
  const porId = new Map(playlists.map((p) => [p.id, p]));
  return [...colecao.playlists.flatMap((id) => porId.get(id)?.musicas ?? []), ...colecao.musicas];
}
