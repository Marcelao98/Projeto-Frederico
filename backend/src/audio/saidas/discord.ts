/**
 * O som indo pra call: entrega a Mesa quadro a quadro, já em Opus.
 *
 * Do jeito do Kenku FM (PlaybackManager.ts, © Owlbear Rodeo, GPL-3.0): cada
 * vez que o som começa o bot cria uma SaidaDiscord nova e dá play; quando
 * para, dá stop (bot.ts, atualizarPlayer). Enquanto toca, sempre tem um
 * quadro pra entregar (silêncio se a música ainda está carregando).
 *
 * Quem dita o ritmo é o player do Discord, que pede um pacote a cada 20 ms.
 * O fluxo guarda só um pacote adiantado: a caixa de som toca a cópia quase
 * junto com a call.
 */

import { Readable } from "node:stream";
import OpusScript from "opusscript";
import { pico, type Mesa } from "../mesa";
import { AMOSTRAS_POR_QUADRO, CANAIS, TAXA } from "../pcm";

const agora = () => performance.now() / 1000;
const BITRATE = 128_000; // música: bem acima do padrão de voz

export interface Medidor {
  quadros: number;
  quadrosComSom: number;
  quadrosPorSegundo: number;
  comSomPorSegundo: number;
  nivel: number;
  segundosDesdeUltimo: number | null;
}

export class SaidaDiscord {
  // O medidor (GET /discord → transmissao): prova que o som saiu pra call.
  quadros = 0;
  quadrosComSom = 0;
  private ultimo = 0;
  private recentes: [quando: number, pico: number][] = []; // dos últimos ~2 s
  private codificador: OpusScript | null = null;

  constructor(readonly mesa: Mesa) {}

  /** O próximo quadro pra call: 3840 bytes, 20 ms de 48 kHz estéreo 16 bits. */
  ler(): Buffer {
    const quadro = this.mesa.lerParaDiscord();
    const t = agora();
    const p = pico(quadro);
    this.quadros += 1;
    if (p > 0) this.quadrosComSom += 1;
    this.ultimo = t;
    this.recentes.push([t, p]);
    if (this.recentes.length > 100) this.recentes.shift();
    return quadro;
  }

  /** O próximo quadro, codificado em Opus (o formato que o Discord transmite). */
  lerOpus(): Buffer {
    this.codificador ??= novoCodificador();
    return this.codificador.encode(this.ler(), AMOSTRAS_POR_QUADRO);
  }

  /** O que o player do Discord lê: um pacote Opus por pedido, sem fim. */
  fluxoOpus(): Readable {
    const ler = () => this.lerOpus();
    const fechar = () => this.fechar();
    return new Readable({
      objectMode: true,
      highWaterMark: 1,
      read() {
        this.push(ler());
      },
      destroy(erro, pronto) {
        fechar();
        pronto(erro);
      },
    });
  }

  medidor(): Medidor {
    const t = agora();
    const ultimoSegundo = this.recentes.filter(([quando]) => t - quando <= 1);
    return {
      quadros: this.quadros,
      quadrosComSom: this.quadrosComSom,
      // O Discord pede 50 por segundo; bem menos que isso = player travado.
      quadrosPorSegundo: ultimoSegundo.length,
      comSomPorSegundo: ultimoSegundo.filter(([, p]) => p > 0).length,
      nivel: Math.max(0, ...this.recentes.filter(([quando]) => t - quando <= 0.5).map(([, p]) => p)),
      segundosDesdeUltimo: this.ultimo ? Math.round((t - this.ultimo) * 100) / 100 : null,
    };
  }

  /**
   * O bot para o player quando a música para (como o Kenku) e toca de novo
   * depois: quem tira a Mesa do Discord é o sair() do bot, não isto.
   */
  fechar(): void {
    this.codificador?.delete();
    this.codificador = null;
  }
}

function novoCodificador(): OpusScript {
  const codificador = new OpusScript(TAXA, CANAIS, OpusScript.Application.AUDIO);
  codificador.setBitrate(BITRATE);
  return codificador;
}
