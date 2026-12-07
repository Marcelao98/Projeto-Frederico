/** O que o Freddy escreve no terminal (ou no freddy.log, no app instalado). */

import { createWriteStream, mkdirSync, type WriteStream } from "node:fs";
import { dirname } from "node:path";

type Nivel = "DEBUG" | "INFO" | "WARNING" | "ERROR";
const ORDEM: Nivel[] = ["DEBUG", "INFO", "WARNING", "ERROR"];

let minimo: Nivel = "INFO";
let arquivo: WriteStream | null = null;
let calado = false;

export function mostrarDetalhes(ligar: boolean) {
  minimo = ligar ? "DEBUG" : "INFO";
}

/** Nos testes: nada no terminal. */
export function calar(sim = true) {
  calado = sim;
}

/** Empacotado não tem terminal: tudo vai pro freddy.log na pasta do mestre. */
export function registrarEmArquivo(caminho: string) {
  mkdirSync(dirname(caminho), { recursive: true });
  arquivo = createWriteStream(caminho, { flags: "w", encoding: "utf-8" });
}

export function escrever(linha: string) {
  if (calado) return;
  if (arquivo) arquivo.write(linha + "\n");
  else console.log(linha);
}

function registrar(nivel: Nivel, nome: string, mensagem: string) {
  if (ORDEM.indexOf(nivel) < ORDEM.indexOf(minimo)) return;
  const hora = new Date().toTimeString().slice(0, 8);
  escrever(`${hora} ${nivel.padEnd(7)} ${nome}: ${mensagem}`);
}

export function registro(nome: string) {
  return {
    detalhe: (m: string) => registrar("DEBUG", nome, m),
    info: (m: string) => registrar("INFO", nome, m),
    aviso: (m: string) => registrar("WARNING", nome, m),
    erro: (m: string) => registrar("ERROR", nome, m),
  };
}

/** O texto de um erro qualquer (o `str(e)` do Python). */
export function textoDoErro(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
