/**
 * O YouTube: do link (ou da busca) ao áudio que o FFmpeg toca, e os erros em
 * português. A única peça que fala com o YouTube (pelo yt-dlp).
 */

import type { Ytdlp } from "./ytdlp";

// Opus primeiro: é o formato nativo do YouTube e o ffmpeg-free do Fedora toca
// sem precisar do RPM Fusion. Se não tiver, qualquer áudio serve.
export const FORMATO = "bestaudio[acodec=opus]/bestaudio/best";

/** O que o reprodutor precisa pra tocar um link. */
export interface FonteInfo {
  titulo: string;
  /** A URL de áudio de verdade (expira em horas: resolve na hora de tocar). */
  url: string;
  duracao: number;
  /** O FFmpeg precisa mandar os mesmos cabeçalhos pra URL de áudio. */
  cabecalhos: Record<string, string>;
  /**
   * Em vídeo com anúncio o YouTube só libera o áudio depois do tempo de pular
   * o anúncio (uns 5 s): antes disso responde 403. Segundos desde 1970.
   */
  liberaEm?: number;
}

/** O que o painel e o chat perguntam ao YouTube (os testes trocam por um falso). */
export interface YoutubeDados {
  info(link: string): Promise<{ titulo: string; link: string; duracaoSegundos: number | null }>;
  buscar(texto: string): Promise<{ titulo: string; link: string; duracaoSegundos?: number | null }>;
}

/** A busca não trouxe nada (diferente de "o YouTube deu erro"). */
export class NadaEncontrado extends Error {}

const MOTIVOS: [trecho: string, motivo: string][] = [
  ["private video", "o vídeo é privado"],
  ["sign in to confirm your age", "o vídeo tem restrição de idade"],
  ["age-restricted", "o vídeo tem restrição de idade"],
  ["not available in your country", "o vídeo não está disponível no Brasil"],
  ["video unavailable", "o vídeo não existe mais (ou foi removido)"],
  ["this video is unavailable", "o vídeo não existe mais (ou foi removido)"],
  ["this video has been removed", "o vídeo foi removido"],
  ["sign in to confirm you", "o YouTube pediu login (bloqueou o acesso por enquanto)"],
  ["http error 403", "o YouTube recusou o áudio"],
  ["403 forbidden", "o YouTube recusou o áudio"],
  ["unable to download webpage", "sem internet, ou o YouTube não respondeu"],
  ["name or service not known", "sem internet"],
  ["o yt-dlp ainda não está pronto", "o yt-dlp ainda está baixando: tenta de novo daqui a pouco"],
];

export function motivoEmPortugues(erro: unknown): string {
  const texto = (erro instanceof Error ? erro.message : String(erro)).toLowerCase();
  return MOTIVOS.find(([trecho]) => texto.includes(trecho))?.[1] ?? "não consegui abrir o vídeo";
}

interface Extraido {
  id: string;
  title?: string;
  duration?: number | null;
  url: string;
  http_headers?: Record<string, string>;
  available_at?: number | null;
}

const CAMPOS = "%(.{id,title,duration,url,http_headers,available_at})j";

/** Pergunta ao yt-dlp por um link ou uma busca; devolve o primeiro vídeo. */
async function extrair(ytdlp: Ytdlp, alvo: string): Promise<Extraido> {
  const saida = await ytdlp.rodar(["-f", FORMATO, "--no-playlist", "--no-warnings", "--skip-download", "--default-search", "auto", "-O", CAMPOS, "--", alvo]);
  const linha = saida.split("\n").find((l) => l.trim().startsWith("{"));
  if (!linha) throw new NadaEncontrado(`nada encontrado para ${alvo}`);
  const info = JSON.parse(linha) as Extraido;
  if (!info.url) throw new Error("o YouTube não entregou o áudio");
  return info;
}

/** Resolve um link do YouTube na URL de áudio direto + o que se sabe do vídeo. */
export async function resolverYoutube(ytdlp: Ytdlp, link: string): Promise<FonteInfo> {
  const info = await extrair(ytdlp, link);
  return { titulo: info.title || "música desconhecida", url: info.url, duracao: Number(info.duration) || 0, cabecalhos: info.http_headers ?? {}, ...(info.available_at ? { liberaEm: info.available_at } : {}) };
}

export class YoutubeDoYtdlp implements YoutubeDados {
  constructor(private readonly ytdlp: Ytdlp) {}

  async info(link: string) {
    const f = await resolverYoutube(this.ytdlp, link);
    return { titulo: f.titulo, link, duracaoSegundos: f.duracao || null };
  }

  /** Busca `texto` no YouTube e devolve o primeiro resultado (o link de watch não expira). */
  async buscar(texto: string) {
    // "ytsearch1:" é a pseudo-URL de busca do yt-dlp (primeiro resultado).
    const info = await extrair(this.ytdlp, `ytsearch1:${texto}`);
    return { titulo: info.title || "música desconhecida", link: `https://www.youtube.com/watch?v=${info.id}`, duracaoSegundos: info.duration ?? null };
  }
}
