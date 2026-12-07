/**
 * O YouTube visto pelo resto do Freddy: o que o painel e o chat perguntam
 * (título de um link, busca livre) e os erros em português.
 */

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
  ["this video has been removed", "o vídeo foi removido"],
  ["sign in to confirm you", "o YouTube pediu login (bloqueou o acesso por enquanto)"],
  ["http error 403", "o YouTube recusou o áudio"],
  ["unable to download webpage", "sem internet, ou o YouTube não respondeu"],
  ["name or service not known", "sem internet"],
];

export function motivoEmPortugues(erro: unknown): string {
  const texto = (erro instanceof Error ? erro.message : String(erro)).toLowerCase();
  return MOTIVOS.find(([trecho]) => texto.includes(trecho))?.[1] ?? "não consegui abrir o vídeo";
}
