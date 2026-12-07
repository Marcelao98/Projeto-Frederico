/** Ler e gravar os CSV do catálogo (separados por ';', uma linha por registro). */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { lerCsv, lerTabela, linhaDeCsv } from "../dados/csv";

export type Linha = Record<string, string>;

/** As linhas do arquivo (vazio se ele não existe). */
export function ler(caminho: string): Linha[] {
  return existsSync(caminho) ? lerTabela(readFileSync(caminho, "utf-8"), ";").linhas : [];
}

/** Os nomes das colunas do arquivo, na ordem. */
export function colunasDe(caminho: string): string[] {
  return existsSync(caminho) ? (lerCsv(readFileSync(caminho, "utf-8"), ";")[0] ?? []) : [];
}

/** Grava só as colunas pedidas; a que a linha não tem fica vazia. */
export function gravar(caminho: string, colunas: string[], linhas: Linha[]): void {
  mkdirSync(dirname(caminho), { recursive: true });
  const texto = linhaDeCsv(colunas, ";", "\n") + linhas.map((l) => linhaDeCsv(colunas.map((c) => String(l[c] ?? "")), ";", "\n")).join("");
  writeFileSync(caminho, texto, "utf-8");
}

/** Acrescenta uma linha no fim (cria o arquivo, com o cabeçalho, se precisar). */
export function anexar(caminho: string, colunas: string[], campos: (string | number | null | undefined)[]): void {
  const linha = linhaDeCsv(campos.map((c) => (c === null || c === undefined ? "" : String(c))), ";", "\n");
  writeFileSync(caminho, (existsSync(caminho) ? "" : linhaDeCsv(colunas, ";", "\n")) + linha, { encoding: "utf-8", flag: "a" });
}

/** A data de hoje neste computador, como 2026-12-07. */
export function hoje(): string {
  const d = new Date();
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

// O `\b` das expressões regulares só conhece letra sem acento; este vale pra qualquer letra.
const P = "[\\p{L}\\p{N}_]";
export const FRONTEIRA = `(?:(?<=${P})(?!${P})|(?<!${P})(?=${P}))`;

/** Monta uma expressão regular em que `\b` entende acento ("karaokê", "acústico"). */
export function regex(padrao: string, flags = "iu"): RegExp {
  return new RegExp(padrao.replaceAll("\\b", FRONTEIRA), flags);
}

/** Texto pra entrar literal numa expressão regular. */
export const literal = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
