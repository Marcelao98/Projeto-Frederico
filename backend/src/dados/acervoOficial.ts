/**
 * O acervo oficial (acervo/musicas.json, versionado no git): o formato das
 * faixas e o que vale pra faixa descoberta em mesa. O que o mestre muda no
 * app fica por cima, na pasta dele (dados/acervo.ts).
 */

import type { Faixa } from "@painel/comum/tipos";

export const MAX_TEMAS_DESCOBERTA = 5;
export const ORIGEM_DESCOBERTA = { nome: "Descoberta em mesa", tipo: "outro" } as const;

/** A faixa já está no acervo (mesmo vídeo); `.musica` é a entrada que existe. */
export class MusicaJaNoAcervo extends Error {
  constructor(readonly musica: Faixa) {
    super(musica.nome);
  }
}
