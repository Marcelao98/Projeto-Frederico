/**
 * O que o campo de filtro faz com o que está sendo digitado. Tudo termina na
 * mesma árvore (expressao.ts): é por aqui que outra entrada (o chat, um
 * agente, as cenas) também pode montar um filtro, só escrevendo o texto dele.
 */

import { acrescentar, escreverTermo, type No } from "./expressao";
import { chaveDoTema, type Dicionario, type Tema } from "./temas";

/** Separa o pedaço que ainda está sendo digitado: "combate ou flor" → "combate ou " + "flor". */
export function separar(texto: string, dicionario: Dicionario): { cabeca: string; pedaco: string } {
  const comeca = (t: string) => {
    const alvo = chaveDoTema(t);
    return alvo !== "" && [...dicionario.temas.keys()].some((c) => c.startsWith(alvo));
  };
  // Cada lugar onde um tema pode começar, do mais longo pro mais curto: "mar e á" ainda é um tema só.
  const inicios = [0, ...[...texto.matchAll(/[(,]\s*|(?<=^|\s)-|(?<=^|[\s(])(?:e|ou|sem|n[ãa]o)\s+/giu)].map((m) => m.index! + m[0].length)];
  const livre = inicios.filter((i) => !/^(?:(?:ou|sem|n[ãa]o|e)\s|[(-])/iu.test(texto.slice(i)));
  const certo = livre.find((i) => comeca(texto.slice(i))) ?? inicios.at(-1)!;
  return { cabeca: texto.slice(0, certo), pedaco: texto.slice(certo) };
}

/** O filtro com o que foi digitado junto. Começando por "ou", vale no lugar do último; senão restringe. */
export function juntar(arvore: No | null, digitado: string, dicionario: Dicionario): No | null {
  const ou = /^\s*ou\s+/iu.test(digitado);
  const novo = dicionario.ler(digitado.replace(/^\s*(?:ou|e)\s+/iu, ""));
  return novo ? acrescentar(arvore, novo, ou ? "ou" : "e") : arvore;
}

export const textoDoTema = (t: Pick<Tema, "nome">) => escreverTermo({ op: "termo", texto: t.nome });
export const parentesesAbertos = (t: string) => (t.match(/\(/g)?.length ?? 0) > (t.match(/\)/g)?.length ?? 0);

const GRUPOS_QUE_SUGERE = new Set(["meus", "cena", "clima", "cenario", "instrumento", "energia"]);

/** Os temas que mais ajudam a continuar: dividem bem o que sobrou, e no máximo dois de cada grupo. */
export function combinaCom(arvore: No, quantasSobraram: number, contas: Map<string, number>, dicionario: Dicionario, maximo = 6): Tema[] {
  const usados = new Set<string>();
  const ver = (n: No): void => void (n.op === "termo" ? usados.add(chaveDoTema(n.texto)) : n.op === "sem" ? ver(n.filho) : n.filhos.forEach(ver));
  ver(arvore);
  const nota = (q: number) => q * (quantasSobraram - q);
  const porGrupo = new Map<string, number>();
  return [...contas]
    .flatMap(([chave, quantas]) => {
      const t = dicionario.temas.get(chave);
      return t && GRUPOS_QUE_SUGERE.has(t.grupo) && !usados.has(chave) && quantas < quantasSobraram && !/\d/.test(chave) ? [{ ...t, quantas }] : [];
    })
    .sort((a, b) => nota(b.quantas) - nota(a.quantas))
    .filter((t) => {
      const n = porGrupo.get(t.grupo) ?? 0;
      porGrupo.set(t.grupo, n + 1);
      return n < 2;
    })
    .slice(0, maximo);
}
