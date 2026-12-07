/**
 * Pra onde o som da Mesa vai: a caixa de som, a call do Discord, nada (testes).
 * Depois: o mic virtual. Cada saída puxa os quadros no ritmo dela; com o
 * Discord ligado, ele manda no ritmo e a caixa toca a cópia (Mesa.lerParaLocal).
 */

export interface Saida {
  readonly nome: string;
  comecar(): Promise<void>;
  fechar(): Promise<void>;
}
