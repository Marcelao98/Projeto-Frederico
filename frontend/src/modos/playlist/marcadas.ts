/** As músicas marcadas na lista, na ordem em que foram marcadas (é a ordem em que vão pra fila). */

export type Marcadas<T> = ReadonlyMap<string, T>;

/** Marca ou desmarca os itens; os que já estavam ficam no lugar deles. */
export function marcar<T extends { id: string }>(marcadas: Marcadas<T>, itens: T[], ligar: boolean): Marcadas<T> {
  const nova = new Map(marcadas);
  for (const item of itens) {
    if (!ligar) nova.delete(item.id);
    else if (!nova.has(item.id)) nova.set(item.id, item);
  }
  return nova;
}

/**
 * O clique na caixinha. Com Shift, faz com todas entre a última clicada e esta
 * o mesmo que fez com esta (a última pode ter saído da tela com outro filtro:
 * aí vale só esta).
 */
export function clicarNaCaixinha<T extends { id: string }>(
  marcadas: Marcadas<T>,
  lista: T[],
  id: string,
  { shift, ultima }: { shift: boolean; ultima: string | null },
): Marcadas<T> {
  const ate = lista.findIndex((x) => x.id === id);
  if (ate < 0) return marcadas;
  const de = shift && ultima !== null ? lista.findIndex((x) => x.id === ultima) : -1;
  const itens = de < 0 ? [lista[ate]] : lista.slice(Math.min(de, ate), Math.max(de, ate) + 1);
  return marcar(marcadas, itens, !marcadas.has(id));
}
