/** Gravar arquivo sem corromper (a pasta do mestre). */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

let contador = 0;

/** Grava inteiro ou nada: escreve num temporário e troca (falta de luz não corrompe). */
export function gravarArquivo(arquivo: string, conteudo: string | Uint8Array): void {
  const pasta = dirname(arquivo);
  mkdirSync(pasta, { recursive: true });
  const temporario = join(pasta, `.${basename(arquivo)}.${process.pid}-${++contador}.tmp`);
  try {
    writeFileSync(temporario, conteudo);
    renameSync(temporario, arquivo);
  } catch (e) {
    rmSync(temporario, { force: true });
    throw e;
  }
}

export function gravarJson(arquivo: string, dados: unknown): void {
  gravarArquivo(arquivo, JSON.stringify(dados, null, 2) + "\n");
}

/** O JSON do arquivo, ou `padrao` se ele não existe. */
export function lerJson<T>(arquivo: string, padrao: T): T {
  if (!existsSync(arquivo)) return padrao;
  return JSON.parse(readFileSync(arquivo, "utf-8")) as T;
}
