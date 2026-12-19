/**
 * O filtro escrito: `(combate ou chefe) e floresta sem coral`.
 *
 * "sem" (ou "não", ou "-") nega; "e" junta, e dois termos lado a lado também;
 * "ou" vale por último; parênteses mandam. Tema com "e" no meio ("mar e água")
 * funciona com ou sem aspas, porque o dicionário conhece os temas. Pra forçar
 * onde procurar: tema:, de: (jogo, filme, artista) e nome:. Palavra que não é
 * tema procura no nome da música. A tela só mexe nesta árvore: o texto é o
 * filtro, e é ele que fica guardado.
 */

import { normalizar } from "../comum/texto";
import { PALAVRAS_DE_PREENCHIMENTO } from "./busca";

export type Campo = "tema" | "de" | "nome";
export interface Termo {
  op: "termo";
  texto: string;
  campo?: Campo;
}
export interface Grupo {
  op: "e" | "ou";
  filhos: No[];
}
export type No = Termo | Grupo | { op: "sem"; filho: No };

const CAMPOS = ["tema", "de", "nome"];
const MAX_PALAVRAS_DE_TEMA = 8;
const MAX_FUNDURA = 40;

type Peca = { tipo: "(" | ")" | "," | "-" } | { tipo: "palavra" | "aspas"; texto: string; campo?: Campo };

function pecas(texto: string): Peca[] {
  const saida: Peca[] = [];
  const re = /(?:(tema|de|nome):\s*)?(?:"([^"]*)"?|“([^”]*)”?)|[(),]|-(?=[^\s-])|[^\s(),"“]+/giu;
  let antes = " "; // "-" só nega no começo da palavra ("spider-man" é uma palavra)
  for (const m of texto.matchAll(re)) {
    const t = m[0];
    if (t === "(" || t === ")" || t === ",") saida.push({ tipo: t });
    else if (t === "-" && /[\s(,]/.test(antes)) saida.push({ tipo: "-" });
    else if (m[2] !== undefined || m[3] !== undefined) {
      const dentro = (m[2] ?? m[3]).trim();
      if (dentro) saida.push({ tipo: "aspas", texto: dentro, ...(m[1] ? { campo: m[1].toLowerCase() as Campo } : {}) });
    } else {
      const [campo, ...resto] = t.split(":");
      const valor = resto.join(":");
      if (valor && CAMPOS.includes(campo.toLowerCase())) saida.push({ tipo: "palavra", texto: valor, campo: campo.toLowerCase() as Campo });
      else saida.push({ tipo: "palavra", texto: t });
    }
    antes = texto[m.index! + t.length] ?? " ";
  }
  return saida;
}

/** Junta grupos iguais, tira os vazios e os de um filho só. */
export function arrumar(no: No | null): No | null {
  if (!no || no.op === "termo") return no;
  if (no.op === "sem") {
    const filho = arrumar(no.filho);
    if (!filho) return null;
    return filho.op === "sem" ? filho.filho : { op: "sem", filho };
  }
  const filhos = no.filhos.flatMap((f) => {
    const a = arrumar(f);
    return !a ? [] : a.op === no.op ? (a as Grupo).filhos : [a];
  });
  return filhos.length > 1 ? { op: no.op, filhos } : (filhos[0] ?? null);
}

/** Lê o filtro. Nunca falha: parêntese faltando fecha no fim. null = vazio. */
export function ler(texto: string, conhece: (chave: string) => boolean = () => false): No | null {
  const ps = pecas(texto);
  let i = 0;
  const operador = (p: Peca | undefined): "e" | "ou" | "sem" | null => {
    if (!p) return null;
    if (p.tipo === ",") return "e";
    if (p.tipo === "-") return "sem";
    if (p.tipo !== "palavra" || p.campo) return null;
    const t = normalizar(p.texto);
    return t === "e" || t === "ou" ? t : t === "sem" || t === "nao" ? "sem" : null;
  };
  /** O maior tema conhecido que começa aqui ("mar e água", "fire emblem"). */
  const frase = (): number => {
    const palavras: string[] = [];
    let achou = 0;
    for (let n = 0; n < MAX_PALAVRAS_DE_TEMA; n++) {
      const p = ps[i + n];
      if (p?.tipo !== "palavra" || (n > 0 && p.campo)) break;
      palavras.push(p.texto);
      if (conhece(normalizar(palavras.join(" ")))) achou = n + 1;
    }
    return achou;
  };

  function termo(fundura: number): No | null {
    const p = ps[i];
    if (!p) return null;
    const achou = frase();
    if (!achou && operador(p) === "sem") {
      i++;
      const filho = termo(fundura + 1);
      return filho && { op: "sem", filho };
    }
    if (p.tipo === "(") {
      i++;
      const dentro = fundura < MAX_FUNDURA ? ou(fundura + 1) : null;
      if (ps[i]?.tipo === ")") i++;
      return dentro;
    }
    if (p.tipo === "aspas") {
      i++;
      return { op: "termo", texto: p.texto, ...(p.campo ? { campo: p.campo } : {}) };
    }
    if (p.tipo !== "palavra") {
      i++;
      return null;
    }
    const n = Math.max(1, achou);
    const texto = ps.slice(i, i + n).map((x) => (x as { texto: string }).texto).join(" ");
    i += n;
    if (!achou && !p.campo && PALAVRAS_DE_PREENCHIMENTO.has(normalizar(texto))) return null;
    return { op: "termo", texto, ...(p.campo ? { campo: p.campo } : {}) };
  }
  function e(fundura: number): No | null {
    const filhos: No[] = [];
    while (ps[i] && ps[i].tipo !== ")") {
      if (!frase()) {
        const o = operador(ps[i]);
        if (o === "ou") break;
        if (o === "e") {
          i++;
          continue;
        }
      }
      const t = termo(fundura);
      if (t) filhos.push(t);
    }
    return filhos.length ? { op: "e", filhos } : null;
  }
  function ou(fundura: number): No | null {
    const filhos: No[] = [];
    for (;;) {
      const parte = e(fundura);
      if (parte) filhos.push(parte);
      if (operador(ps[i]) !== "ou") break;
      i++;
    }
    return filhos.length ? { op: "ou", filhos } : null;
  }

  const partes: No[] = [];
  while (i < ps.length) {
    const parte = ou(0);
    if (parte) partes.push(parte);
    if (ps[i]?.tipo === ")") i++; // fechou sem abrir
  }
  return arrumar({ op: "e", filhos: partes });
}

const PRECISA_DE_ASPAS = /[\s(),"“”:]|^-/;
const RESERVADAS = new Set(["e", "ou", "sem", "nao"]);

export function escreverTermo({ texto, campo }: Termo): string {
  const limpo = texto.replace(/["“”]/g, "");
  const chave = normalizar(limpo);
  const aspas = PRECISA_DE_ASPAS.test(limpo) || RESERVADAS.has(chave) || PALAVRAS_DE_PREENCHIMENTO.has(chave);
  return `${campo ? `${campo}:` : ""}${aspas ? `"${limpo}"` : limpo}`;
}

/** A árvore de volta em texto; ler(escrever(x)) dá x. */
export function escrever(no: No | null): string {
  if (!no) return "";
  if (no.op === "termo") return escreverTermo(no);
  if (no.op === "sem") return `sem ${no.filho.op === "termo" ? escrever(no.filho) : `(${escrever(no.filho)})`}`;
  const partes = no.filhos.map((f) => (f.op === "e" || f.op === "ou" ? `(${escrever(f)})` : escrever(f)));
  // "a e sem b" se lê melhor como "a sem b".
  return partes.reduce((texto, p, n) => texto + (no.op === "e" && no.filhos[n].op === "sem" ? " " : ` ${no.op} `) + p);
}

// --- o que os botões da tela fazem ---------------------------------------------

/** Onde um pedaço está na árvore: a posição em cada grupo, de fora pra dentro ("sem" não conta). */
export type Caminho = number[];

function trocarEm(no: No, caminho: Caminho, troca: (n: No) => No | null): No | null {
  if (!caminho.length) return troca(no);
  if (no.op === "sem") {
    const filho = trocarEm(no.filho, caminho, troca);
    return filho && { op: "sem", filho };
  }
  if (no.op === "termo") return no;
  const [n, ...resto] = caminho;
  return { ...no, filhos: no.filhos.flatMap((f, k) => (k === n ? (trocarEm(f, resto, troca) ?? []) : [f])) };
}

export const tirar = (no: No, caminho: Caminho) => arrumar(trocarEm(no, caminho, () => null));
export const alternarSem = (no: No, caminho: Caminho) =>
  arrumar(trocarEm(no, caminho, (n) => (n.op === "sem" ? n.filho : { op: "sem", filho: n })));

/** Troca o "e"/"ou" entre o pedaço n e o seguinte de um grupo: só os dois mudam, os outros ficam. */
export function alternarLigacao(no: No, grupo: Caminho, n: number): No | null {
  const trocar = (g: No): No => {
    if (g.op === "sem") return { op: "sem", filho: trocar(g.filho) };
    if (g.op === "termo") return g;
    const outro = g.op === "e" ? "ou" : "e";
    return { op: g.op, filhos: [...g.filhos.slice(0, n), { op: outro, filhos: [g.filhos[n], g.filhos[n + 1]] }, ...g.filhos.slice(n + 2)] };
  };
  return arrumar(trocarEm(no, grupo, trocar));
}

/** Põe um tema no filtro: "e" restringe, "ou" vale no lugar do último, "sem" tira. */
export function acrescentar(no: No | null, termo: No, como: "e" | "ou" | "sem"): No | null {
  const novo: No = como === "sem" ? { op: "sem", filho: termo } : termo;
  if (!no) return novo;
  if (como !== "ou") return arrumar({ op: "e", filhos: [no, novo] });
  if (no.op !== "e") return arrumar({ op: "ou", filhos: [no, novo] });
  return arrumar({ op: "e", filhos: [...no.filhos.slice(0, -1), { op: "ou", filhos: [no.filhos.at(-1)!, novo] }] });
}
