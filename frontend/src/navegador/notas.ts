/** Anotações por trecho: mexer nas marcas de uma música e saber em qual delas a música está. */

import type { Marca, Notas, NotasDaMusica } from "../comum/guardados";

export const SEM_NOTAS: NotasDaMusica = { marcas: [] };
export const MAX_DA_NOTA = 5000;
export const MAX_DA_MARCA = 500;
export const MAX_MARCAS = 200;

const emOrdem = (marcas: Marca[]) => [...marcas].sort((a, b) => a.inicio - b.inicio);

export const temNotas = (n: NotasDaMusica | undefined) => Boolean(n && (n.geral || n.marcas.length));

/** Cria a marca, ou troca a que tem o mesmo id (o id nunca muda). */
export function porMarca(n: NotasDaMusica, marca: Marca): NotasDaMusica {
  const outras = n.marcas.filter((m) => m.id !== marca.id);
  if (outras.length >= MAX_MARCAS) return n;
  return { ...n, marcas: emOrdem([...outras, { ...marca, inicio: Math.max(0, marca.inicio) }]) };
}

export const tirarMarca = (n: NotasDaMusica, id: string): NotasDaMusica => ({ ...n, marcas: n.marcas.filter((m) => m.id !== id) });

/** Guarda as notas de um vídeo; vazias, tira do arquivo. */
export function comNotas(notas: Notas | undefined, video: string, n: NotasDaMusica): Notas {
  const { [video]: _, ...outras } = notas ?? {};
  return temNotas(n) ? { ...outras, [video]: n } : outras;
}

/** A última marca que já passou (null antes da primeira). */
export function marcaAtual(marcas: Marca[], posicao: number): Marca | null {
  let atual: Marca | null = null;
  for (const m of marcas) if (m.inicio <= posicao + 0.05) atual = m;
  return atual;
}

/** "1:32", "92" ou "1:02:03" em segundos; null se não é um tempo. */
export function lerTempo(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d+(:[0-5]?\d){0,2}$/.test(t)) return null;
  return t.split(":").reduce((s, p) => s * 60 + Number(p), 0);
}
