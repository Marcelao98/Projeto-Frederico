/** O estado de um filtro: a árvore, o que está sendo digitado, e as músicas que passam. */

import { useDeferredValue, useMemo, useState } from "react";
import type { Faixa } from "../../comum/tipos";
import { escrever, type No } from "../../navegador/expressao";
import { juntar } from "../../navegador/montarFiltro";
import type { Dicionario } from "../../navegador/temas";

export function useFiltro(dicionario: Dicionario, faixas: Faixa[], textoInicial = "") {
  const [arvore, setArvore] = useState<No | null>(() => dicionario.ler(textoInicial));
  /** O texto digitado que ainda não virou etiqueta, já com a sugestão acesa no lugar do pedaço. */
  const [previa, setPrevia] = useState("");
  const adiada = useDeferredValue(previa); // digitar nunca espera a lista

  const fixas = useMemo(() => (arvore ? faixas.filter(dicionario.compilar(arvore)) : faixas), [arvore, faixas, dicionario]);
  const resultado = useMemo(
    () => (adiada.trim() ? faixas.filter(dicionario.compilar(juntar(arvore, adiada, dicionario))) : fixas),
    [adiada, arvore, faixas, dicionario, fixas],
  );
  const contas = useMemo(() => dicionario.contar(fixas), [dicionario, fixas]);
  return {
    dicionario,
    arvore,
    texto: escrever(arvore),
    ligado: arvore !== null || previa.trim() !== "",
    /** As que passam nas etiquetas (sem o que está sendo digitado). */
    fixas,
    resultado,
    contas,
    setArvore,
    setPrevia,
  };
}
export type EstadoDoFiltro = ReturnType<typeof useFiltro>;
