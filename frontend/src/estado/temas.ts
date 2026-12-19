/**
 * Os temas: o Frederico e seis aves brasileiras. As cores moram em src/estilo/temas.css, uma regra
 * [data-tema="..."] por tema; aqui só a lista e a troca.
 * Pra criar um tema: um bloco novo no temas.css e uma linha aqui.
 */

import { criarArmazem } from "./armazem";

export interface Tema {
  id: string;
  nome: string;
  descricao: string;
  claro: boolean;
}

export const TEMAS: Tema[] = [
  { id: "frederico", nome: "Frederico", descricao: "O próprio: branco, prata e o rosado do bico", claro: true },
  { id: "ararajuba", nome: "Ararajuba", descricao: "Amarelo-ouro e verde", claro: true },
  { id: "guara", nome: "Guará", descricao: "Vermelho-coral do mangue", claro: true },
  { id: "arara-azul", nome: "Arara-azul", descricao: "Azul-cobalto e amarelo, de noite", claro: false },
  { id: "tucano-toco", nome: "Tucano-toco", descricao: "Preto, branco e laranja", claro: false },
  { id: "uirapuru", nome: "Uirapuru", descricao: "Preto, vermelho e amarelo", claro: false },
  { id: "harpia", nome: "Harpia", descricao: "Cinza-chumbo e branco", claro: false },
];

export const TEMA_PADRAO = "frederico";
/** A mesma chave que o script do index.html lê, pra não piscar o tema errado. */
export const CHAVE_DO_TEMA = "freddy.tema";

/** Os temas que saíram (plumagens de calopsita, até a 0.8.1) e o novo mais parecido. O index.html tem a mesma lista. */
export const TEMAS_ANTIGOS: Record<string, string> = {
  albina: "frederico",
  lutino: "ararajuba",
  canela: "uirapuru",
  cinza: "harpia",
  "cara-branca": "harpia",
};

/** O tema que vale pra um id guardado: ele mesmo, o novo no lugar do antigo, ou o padrão. */
export function temaValido(id: unknown): string {
  const novo = typeof id === "string" && Object.hasOwn(TEMAS_ANTIGOS, id) ? TEMAS_ANTIGOS[id] : id;
  return TEMAS.some((t) => t.id === novo) ? (novo as string) : TEMA_PADRAO;
}

export const temaAtual = criarArmazem<string>(TEMA_PADRAO, CHAVE_DO_TEMA);
if (temaValido(temaAtual.ler()) !== temaAtual.ler()) temaAtual.escrever(temaValido(temaAtual.ler()));

export function aplicarTema(id: string) {
  const tema = TEMAS.find((t) => t.id === id) ?? TEMAS[0];
  document.documentElement.dataset.tema = tema.id;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", tema.claro ? "light" : "dark");
}

export function proximoTema(id: string): string {
  const i = TEMAS.findIndex((t) => t.id === id);
  return TEMAS[(i + 1) % TEMAS.length].id;
}
