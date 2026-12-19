/** Os filtros salvos do mestre. Moram no Freddy (filtros.json) e valem no chat e no Discord. */

import { filtroComNome, type FiltroSalvo } from "../navegador/filtros";
import { novoUid } from "../navegador/fila";
import { criarArmazem } from "./armazem";
import { noFreddy } from "./playlists";

export const filtrosSalvos = criarArmazem<FiltroSalvo[]>([]);

function gravar(f: FiltroSalvo) {
  filtrosSalvos.escrever((lista) => [f, ...lista.filter((x) => x.id !== f.id)]);
  noFreddy((api) => api.salvarFiltro(f));
}

/** Cria, ou troca a expressão do que já tem esse nome. O novo já nasce fixado. */
export function salvarFiltro(nome: string, expressao: string) {
  const ja = filtroComNome(filtrosSalvos.ler(), nome);
  gravar({ id: ja?.id ?? novoUid(), nome, expressao, fixado: ja?.fixado ?? true, atualizadaEm: Date.now() });
}

export function fixarFiltro(id: string, fixado: boolean) {
  const f = filtrosSalvos.ler().find((x) => x.id === id);
  if (f) gravar({ ...f, fixado, atualizadaEm: Date.now() });
}

export function excluirFiltro(id: string) {
  filtrosSalvos.escrever((lista) => lista.filter((x) => x.id !== id));
  noFreddy((api) => api.excluirFiltro(id));
}
