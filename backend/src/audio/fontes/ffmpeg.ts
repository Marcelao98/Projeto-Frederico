/**
 * Uma fonte de som: o FFmpeg decodifica um link (ou arquivo) em quadros PCM.
 *
 * A saída do FFmpeg enche um buffer de alguns segundos; quem toca (a Mesa)
 * tira um quadro por vez, sem nunca esperar. Buffer cheio = o FFmpeg espera
 * (a leitura para). Pular pra um ponto da música = abrir outra fonte com
 * `inicio` (o -ss do FFmpeg).
 */

import { spawn, type ChildProcess } from "node:child_process";
import { BYTES_POR_QUADRO, CANAIS, QUADROS_POR_SEGUNDO, TAXA } from "../pcm";

const SEGUNDOS_DE_BUFFER = 5;
const MAX_QUADROS = SEGUNDOS_DE_BUFFER * QUADROS_POR_SEGUNDO;

export function comandoFfmpeg(url: string, cabecalhos: Record<string, string> | null = null, inicio = 0, ffmpeg = "ffmpeg"): string[] {
  const cmd = [ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "error"];
  if (/^https?:\/\//.test(url)) {
    // Flags de reconexão: um soluço de rede não derruba a música.
    cmd.push("-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5");
    const linhas = Object.entries(cabecalhos ?? {}).map(([k, v]) => `${k}: ${v}\r\n`);
    if (linhas.length) cmd.push("-headers", linhas.join(""));
  }
  if (inicio > 0) cmd.push("-ss", inicio.toFixed(2));
  cmd.push("-i", url, "-vn", "-f", "s16le", "-ar", String(TAXA), "-ac", String(CANAIS), "pipe:1");
  return cmd;
}

/** O que a Mesa precisa de uma fonte (os testes usam uma de mentira). */
export interface Fonte {
  /** O próximo quadro, ou null se ainda não chegou (ou acabou). */
  lerQuadro(): Buffer | null;
  /** A fonte terminou e o buffer já foi todo tocado. */
  readonly esgotada: boolean;
  /** Quanto de música já chegou e está esperando pra tocar. */
  readonly segundosNoBuffer: number;
  fechar(): void;
  /** Só a do FFmpeg tem: de onde começou, como saiu e o que reclamou. */
  readonly inicio?: number;
  readonly codigoSaida?: number | null;
  readonly naoRodou?: boolean;
  readonly erro?: string;
}

export class FonteFfmpeg implements Fonte {
  readonly cmd: string[];
  private readonly quadros: Buffer[] = [];
  private resto: Buffer = Buffer.alloc(0);
  private proc: ChildProcess | null = null;
  private acabou = false;
  private fechada = false;
  private readonly erros: string[] = [];
  /** O código com que o FFmpeg saiu (null enquanto roda). */
  codigoSaida: number | null = null;
  /** O FFmpeg nem começou (não está instalado). */
  naoRodou = false;

  constructor(
    url: string,
    cabecalhos: Record<string, string> | null = null,
    readonly inicio = 0,
    ffmpeg = "ffmpeg",
  ) {
    this.cmd = comandoFfmpeg(url, cabecalhos, inicio, ffmpeg);
  }

  comecar(): void {
    // windowsHide: sem janela preta piscando.
    const proc = spawn(this.cmd[0], this.cmd.slice(1), { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    this.proc = proc;
    proc.stdout!.on("data", (pedaco: Buffer) => this.chegou(pedaco));
    proc.stderr!.on("data", (pedaco: Buffer) => {
      for (const linha of pedaco.toString("utf-8").split("\n")) {
        if (!linha.trim()) continue;
        this.erros.push(linha.trim());
        if (this.erros.length > 5) this.erros.shift();
      }
    });
    proc.on("error", (e) => {
      this.naoRodou = true;
      this.erros.push(String(e));
      this.terminar(-1);
    });
    proc.on("close", (codigo) => this.terminar(codigo ?? -1));
  }

  private chegou(pedaco: Buffer): void {
    if (this.fechada) return;
    let dados = this.resto.length ? Buffer.concat([this.resto, pedaco]) : pedaco;
    while (dados.length >= BYTES_POR_QUADRO) {
      this.quadros.push(dados.subarray(0, BYTES_POR_QUADRO));
      dados = dados.subarray(BYTES_POR_QUADRO);
    }
    this.resto = dados;
    if (this.quadros.length >= MAX_QUADROS) this.proc?.stdout?.pause(); // cheio: o FFmpeg espera
  }

  private terminar(codigo: number): void {
    if (this.acabou) return;
    if (this.resto.length && !this.fechada) {
      // O último pedaço, completado com silêncio.
      this.quadros.push(Buffer.concat([this.resto, Buffer.alloc(BYTES_POR_QUADRO - this.resto.length)]));
    }
    this.resto = Buffer.alloc(0);
    this.codigoSaida = codigo;
    this.acabou = true;
  }

  lerQuadro(): Buffer | null {
    const quadro = this.quadros.shift() ?? null;
    if (this.quadros.length < MAX_QUADROS / 2 && this.proc?.stdout?.isPaused()) this.proc.stdout.resume();
    return quadro;
  }

  get segundosNoBuffer(): number {
    return this.quadros.length / QUADROS_POR_SEGUNDO;
  }

  get esgotada(): boolean {
    return this.acabou && this.quadros.length === 0;
  }

  get erro(): string {
    return this.erros.join(" ");
  }

  fechar(): void {
    this.fechada = true;
    this.quadros.length = 0;
    if (this.proc && this.proc.exitCode === null && this.proc.signalCode === null) this.proc.kill("SIGKILL");
  }
}
