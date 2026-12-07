/**
 * Saída que puxa a Mesa no ritmo do relógio e joga o som fora: pros testes e
 * pra quando não tem placa de som.
 */

import type { Mesa } from "../mesa";
import { BYTES_POR_QUADRO, QUADRO_MS } from "../pcm";
import type { Saida } from "./saida";

const MAX_ATRASADOS = 50; // se o relógio travar (computador dormiu), não corre atrás de tudo

export class SaidaMuda implements Saida {
  readonly nome = "muda";
  private relogio: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly mesa: Mesa,
    private readonly velocidade = 1.0, // >1 nos testes: a música "toca" mais rápido
  ) {}

  async comecar(): Promise<void> {
    const passo = QUADRO_MS / this.velocidade;
    let puxados = 0;
    const inicio = performance.now();
    // O temporizador do Node não é exato: a cada batida, puxa os quadros que já venceram.
    this.relogio = setInterval(() => {
      const devidos = Math.floor((performance.now() - inicio) / passo);
      if (devidos - puxados > MAX_ATRASADOS) puxados = devidos - MAX_ATRASADOS;
      for (; puxados < devidos; puxados++) this.mesa.lerParaLocal(BYTES_POR_QUADRO);
    }, Math.max(1, passo / 2));
  }

  async fechar(): Promise<void> {
    if (this.relogio !== null) clearInterval(this.relogio);
    this.relogio = null;
  }
}
