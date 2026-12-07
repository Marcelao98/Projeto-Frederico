/**
 * O formato do som dentro do Freddy: PCM 16 bits, 48 kHz, estéreo, quadros de 20 ms.
 *
 * É exatamente o que o Discord pede. Por isso tudo passa por aqui: a caixa de
 * som, o bot e (um dia) o mic virtual leem o mesmo som da Mesa.
 */

export const TAXA = 48_000;
export const CANAIS = 2;
export const BYTES_POR_AMOSTRA = 2;
export const QUADRO_MS = 20;
export const AMOSTRAS_POR_QUADRO = (TAXA * QUADRO_MS) / 1000; // 960
export const BYTES_POR_QUADRO = AMOSTRAS_POR_QUADRO * CANAIS * BYTES_POR_AMOSTRA; // 3840
export const QUADROS_POR_SEGUNDO = 1000 / QUADRO_MS; // 50
export const SILENCIO: Buffer = Buffer.alloc(BYTES_POR_QUADRO);
