/** Links do YouTube: reconhecer, extrair e tirar o id do vídeo. */

const PADRAO_URL =
  "(https?://)?(www\\.|music\\.)?(youtube\\.com/watch\\?v=[\\w-]+|youtu\\.be/[\\w-]+)(\\S*)?";

export const URL_YOUTUBE_RE = new RegExp(PADRAO_URL, "i");
export const URL_YOUTUBE_GLOBAL_RE = new RegExp(PADRAO_URL, "gi");

/** A primeira URL do YouTube no texto, ou null. */
export function extrairLinkYoutube(texto: string): string | null {
  return URL_YOUTUBE_RE.exec(texto)?.[0] ?? null;
}

/** O id do vídeo (watch?v=, youtu.be/), ou o próprio texto se não achar. */
export function videoId(link: string): string {
  return /(?:[?&]v=|youtu\.be\/)([\w-]+)/.exec(link)?.[1] ?? link;
}

/** Link de watch "limpo", que não expira e serve de chave do vídeo. */
export function linkDeWatch(link: string): string {
  return `https://www.youtube.com/watch?v=${videoId(link)}`;
}

export function miniatura(link: string): string {
  return `https://i.ytimg.com/vi/${videoId(link)}/mqdefault.jpg`;
}

/** Quantas músicas entram de uma vez pela janela de colar links. */
export const MAX_POR_LOTE = 200;

/** O que veio na janela de colar links: cada vídeo lido, repetido ou com problema. */
export interface ItemDoLote {
  link: string;
  titulo: string;
  duracaoSegundos: number | null;
  situacao: "ok" | "repetida" | "erro";
  /** Por que não entrou (erro). */
  motivo?: string;
}

export interface Lote {
  itens: ItemDoLote[];
  /** Quantas passaram do limite e ficaram de fora. */
  cortadas: number;
}

export interface LinksDoTexto {
  /** Na ordem do texto, com os repetidos. */
  videos: string[];
  playlists: string[];
  /** O que parece link mas não é de vídeo do YouTube. */
  estranhos: string[];
}

const VIDEO_RE = /(?:youtube\.com\/(?:watch\?(?:\S*?&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i;
// Os mixes (RD...) são infinitos e mudam a cada pessoa: não são uma playlist.
const PLAYLIST_RE = /youtube\.com\/\S*?[?&]list=((?!RD)[\w-]{10,})/i;

/**
 * Os links de um texto colado. O link de um vídeo dentro de uma playlist
 * ("watch?v=...&list=...") é o vídeo, a não ser que ele venha sozinho: aí a
 * pessoa copiou o endereço da playlist que está ouvindo.
 */
export function linksDoTexto(texto: string): LinksDoTexto {
  const pedacos = texto.split(/[\s,;<>"]+/).filter((p) => /https?:\/\/|youtu\.?be/i.test(p));
  const r: LinksDoTexto = { videos: [], playlists: [], estranhos: [] };
  for (const p of pedacos) {
    const video = VIDEO_RE.exec(p)?.[1];
    const playlist = PLAYLIST_RE.exec(p)?.[1];
    if (playlist && (!video || pedacos.length === 1)) {
      if (!r.playlists.includes(playlist)) r.playlists.push(playlist);
    } else if (video) r.videos.push(video);
    else r.estranhos.push(p);
  }
  return r;
}

/** O texto é pra janela de colar vários (mais de um link, ou uma playlist)? */
export function pareceLote(texto: string): boolean {
  const { videos, playlists } = linksDoTexto(texto);
  return playlists.length > 0 || videos.length > 1;
}
