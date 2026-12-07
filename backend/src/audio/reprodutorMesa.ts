/**
 * O Reprodutor de verdade: o yt-dlp acha o áudio, o FFmpeg decodifica, a Mesa toca.
 *
 * Implementa a mesma interface do Reprodutor do painel. Os avisos pro Motor
 * saem por `agendar`, nunca no meio de um comando. Cada carregar() ganha uma
 * "carga": aviso de carga velha (música que já foi pulada) é jogado fora.
 */

import { registro, textoDoErro } from "../registro";
import type { OuvinteReprodutor, Reprodutor } from "../salas/motor";
import { FonteFfmpeg, type Fonte } from "./fontes/ffmpeg";
import { motivoEmPortugues, type FonteInfo } from "./fontes/youtube";
import { Mesa } from "./mesa";
import { QUADROS_POR_SEGUNDO } from "./pcm";
import type { Saida } from "./saidas/saida";

const log = registro("freddy.audio");

// Música que "acaba" antes disso sem ninguém pular não tocou de verdade (o
// YouTube às vezes recusa a URL de áudio e o FFmpeg sai sem som).
const SEGUNDOS_PARA_FALHA_RAPIDA = 5;

// O máximo que se espera o YouTube liberar o áudio (ver FonteInfo.liberaEm).
const MAX_ESPERA_MS = 30_000;
const FOLGA_MS = 300;

export interface PecasDoReprodutor {
  /** Devolve a saída já tocando. */
  abrirSaida: (mesa: Mesa) => Promise<Saida>;
  resolver: (link: string) => Promise<FonteInfo>;
  agendar?: (f: () => void) => void;
  ffmpeg?: string;
  /** A hora de agora, em milissegundos (os testes trocam). */
  agora?: () => number;
}

export class ReprodutorMesa implements Reprodutor {
  readonly mesa = new Mesa();
  private ouvinte: OuvinteReprodutor | null = null;
  private saida: Promise<Saida> | null = null;
  private carga = 0;
  private info: FonteInfo | null = null;
  private base = 0; // de onde a fonte atual começou (depois de buscar)
  private readonly agendar: (f: () => void) => void;
  private readonly ffmpeg: string;

  constructor(private readonly pecas: PecasDoReprodutor) {
    this.agendar = pecas.agendar ?? ((f) => f());
    this.ffmpeg = pecas.ffmpeg ?? process.env.FREDDY_FFMPEG ?? "ffmpeg";
    this.mesa.aoPrimeiroQuadro = (carga) => this.avisar(carga as number, (o) => o.tocando());
    this.mesa.aoEsgotar = (carga, fonte, quadros) => this.aoEsgotar(carga as number, fonte, quadros);
  }

  // --- Reprodutor ----------------------------------------------------------

  ouvir(ouvinte: OuvinteReprodutor): void {
    this.ouvinte = ouvinte;
  }

  carregar(link: string): void {
    const carga = ++this.carga;
    this.info = null;
    this.base = 0;
    this.mesa.trocar(null);
    this.mesa.pausada = false;
    void this.preparar(link, carga);
  }

  tocar(): void {
    this.mesa.pausada = false;
  }

  pausar(): void {
    this.mesa.pausada = true;
  }

  parar(): void {
    this.carga += 1;
    this.info = null;
    this.mesa.trocar(null);
  }

  buscar(segundos: number): void {
    const info = this.info;
    if (info === null) return;
    if (info.duracao) segundos = Math.min(segundos, Math.max(info.duracao - 1, 0));
    this.base = Math.max(segundos, 0);
    const fonte = new FonteFfmpeg(info.url, info.cabecalhos, this.base, this.ffmpeg);
    fonte.comecar();
    this.mesa.trocar(fonte, this.carga, true);
  }

  definirVolume(volume: number): void {
    this.mesa.ganho = Math.max(0, Math.min(100, volume)) / 100;
  }

  posicao(): number {
    if (this.info === null) return 0;
    return Math.round((this.base + this.mesa.quadrosTocados / QUADROS_POR_SEGUNDO) * 10) / 10;
  }

  duracao(): number {
    return this.info?.duracao ?? 0;
  }

  async fechar(): Promise<void> {
    this.parar();
    const saida = this.saida;
    this.saida = null;
    await (await saida?.catch(() => null))?.fechar();
  }

  // --- por dentro ----------------------------------------------------------

  private avisar(carga: number, aviso: (ouvinte: OuvinteReprodutor) => void): void {
    this.agendar(() => {
      if (carga === this.carga && this.ouvinte) aviso(this.ouvinte);
    });
  }

  private async preparar(link: string, carga: number): Promise<void> {
    let info: FonteInfo;
    try {
      // A saída abre na primeira música (e fica aberta).
      await (this.saida ??= this.pecas.abrirSaida(this.mesa));
      info = await this.pecas.resolver(link);
    } catch (e) {
      // Qualquer falha do yt-dlp vira "falha" na fila.
      log.info(`Falha ao resolver ${link}: ${textoDoErro(e)}`);
      return this.avisar(carga, (o) => o.erro(motivoEmPortugues(e)));
    }
    if (carga !== this.carga) return; // pularam enquanto o yt-dlp trabalhava
    this.avisar(carga, (o) => o.titulo(info.titulo));
    const espera = this.faltaLiberar(info);
    if (espera > 0) {
      log.detalhe(`O YouTube libera o áudio em ${(espera / 1000).toFixed(1)} s (vídeo com anúncio).`);
      await new Promise((r) => setTimeout(r, espera));
      if (carga !== this.carga) return;
    }
    this.info = info;
    const fonte = new FonteFfmpeg(info.url, info.cabecalhos, 0, this.ffmpeg);
    fonte.comecar();
    this.mesa.trocar(fonte, carga);
  }

  private faltaLiberar(info: FonteInfo): number {
    if (!info.liberaEm) return 0;
    const falta = info.liberaEm * 1000 + FOLGA_MS - (this.pecas.agora ?? Date.now)();
    return Math.max(0, Math.min(falta, MAX_ESPERA_MS));
  }

  private aoEsgotar(carga: number, fonte: Fonte, quadros: number): void {
    const tocou = quadros / QUADROS_POR_SEGUNDO;
    const info = this.info;
    const curtaDemais = tocou < SEGUNDOS_PARA_FALHA_RAPIDA && (info === null || info.duracao > SEGUNDOS_PARA_FALHA_RAPIDA * 2);
    if (fonte.naoRodou) {
      log.erro(`Não consegui rodar o FFmpeg (${fonte.erro}). Ele está instalado?`);
      this.avisar(carga, (o) => o.erro("o FFmpeg não está instalado"));
    } else if (fonte.codigoSaida && curtaDemais) {
      log.info(`FFmpeg saiu com ${fonte.codigoSaida}: ${(fonte.erro ?? "").slice(0, 300)}`);
      this.avisar(carga, (o) => o.erro(motivoEmPortugues(fonte.erro ?? "")));
    } else if (curtaDemais && fonte.inicio === 0) this.avisar(carga, (o) => o.erro("o YouTube recusou o áudio"));
    else this.avisar(carga, (o) => o.fim());
  }
}
