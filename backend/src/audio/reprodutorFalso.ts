/**
 * Reprodutor que não toca nada: pros testes e pro `--sem-som`.
 *
 * Guarda o que mandaram e deixa quem testa disparar os eventos. Com
 * `simular` ele finge que tocou: avisa "tocando" logo depois de carregar, o
 * relógio anda sozinho e, no fim da duração simulada, avisa "fim". Os avisos
 * saem por `agendar`, nunca no meio da chamada do motor.
 */

import type { OuvinteReprodutor, Reprodutor } from "../salas/motor";

export type Agendar = (f: () => void) => void;

const agora = () => performance.now() / 1000;

export class ReprodutorFalso implements Reprodutor {
  ouvinte: OuvinteReprodutor | null = null;
  carregados: string[] = [];
  volume = 0;
  readonly simular: boolean;
  readonly duracaoSimulada: number;
  readonly agendar: Agendar;
  private carga = 0; // muda a cada carregar(): aviso de carga velha é ignorado
  private inicio: number | null = null; // relógio da simulação
  private acumulado = 0;

  constructor(opcoes: { simular?: boolean; duracaoSimulada?: number; agendar?: Agendar } = {}) {
    this.simular = opcoes.simular ?? false;
    this.duracaoSimulada = opcoes.duracaoSimulada ?? 180;
    this.agendar = opcoes.agendar ?? ((f) => f());
  }

  ouvir(ouvinte: OuvinteReprodutor): void {
    this.ouvinte = ouvinte;
  }

  carregar(link: string): void {
    this.carregados.push(link);
    this.acumulado = 0;
    this.inicio = null;
    this.carga += 1;
    if (this.simular && this.ouvinte) {
      this.inicio = agora();
      this.avisar("tocando");
    }
  }

  private avisar(nome: "tocando" | "fim"): void {
    const carga = this.carga;
    this.agendar(() => {
      if (carga === this.carga && this.ouvinte) this.ouvinte[nome]();
    });
  }

  tocar(): void {
    if (this.simular && this.inicio === null) this.inicio = agora();
  }

  pausar(): void {
    if (this.inicio !== null) {
      this.acumulado += agora() - this.inicio;
      this.inicio = null;
    }
  }

  parar(): void {
    this.carga += 1;
    this.inicio = null;
    this.acumulado = 0;
  }

  buscar(segundos: number): void {
    this.acumulado = segundos;
    if (this.inicio !== null) this.inicio = agora();
  }

  definirVolume(volume: number): void {
    this.volume = volume;
  }

  posicao(): number {
    if (!this.simular) return 0;
    const andou = this.acumulado + (this.inicio !== null ? agora() - this.inicio : 0);
    if (andou >= this.duracaoSimulada && this.inicio !== null) {
      this.inicio = null;
      this.acumulado = this.duracaoSimulada;
      this.avisar("fim");
    }
    return Math.round(Math.min(andou, this.duracaoSimulada) * 10) / 10;
  }

  duracao(): number {
    return this.simular && this.carregados.length ? this.duracaoSimulada : 0;
  }
}
