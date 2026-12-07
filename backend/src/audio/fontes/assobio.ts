/**
 * O assobio do Frederico: o som de teste do Discord ("fiu-fiuuu" de calopsita).
 *
 * Gerado aqui mesmo (sem arquivo, sem YouTube), então toca na hora e não
 * engasga: se você ouviu o assobio pela call, o caminho Freddy → Discord
 * funciona. Duas frases do assobio de lobo que calopsita adora imitar: uma
 * subidinha curta e uma subida longa que desce no fim, com o tremido do bico.
 */

import { BYTES_POR_QUADRO, TAXA } from "../pcm";

const VOLUME = 0.35;
const limitar = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function nota(duracao: number, freqDe: number, freqMeio: number, freqAte: number, vibrato = 18): number[] {
  const n = Math.trunc(TAXA * duracao);
  const som: number[] = [];
  let soma = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    // Sobe até o meio e vai pro fim (curva suave, como assobio de verdade).
    const subida = limitar(t / 0.6, 0, 1);
    const descida = limitar((t - 0.6) / 0.4, 0, 1);
    let freq = freqDe + (freqMeio - freqDe) * Math.sin((subida * Math.PI) / 2) + (freqAte - freqMeio) * descida ** 2;
    freq *= 1 + 0.012 * Math.sin(2 * Math.PI * vibrato * t * duracao);
    soma += freq;
    const fase = (2 * Math.PI * soma) / TAXA;
    // Entra e sai sem estalo.
    const env = Math.min(1, (t * duracao) / 0.02, ((1 - t) * duracao) / 0.05);
    som.push((Math.sin(fase) + 0.18 * Math.sin(2 * fase) + 0.05 * Math.sin(3 * fase)) * env);
  }
  return som;
}

const silencio = (duracao: number): number[] => new Array<number>(Math.trunc(TAXA * duracao)).fill(0);

let pronto: readonly Buffer[] | null = null;

/** O assobio (duas vezes) em quadros de 20 ms prontos pra Mesa. */
export function quadrosDoAssobio(): readonly Buffer[] {
  if (pronto) return pronto;
  const frase = [
    ...nota(0.22, 1700, 2900, 2900), // fiu
    ...silencio(0.12),
    ...nota(0.65, 1500, 3300, 1900), // fiuuu
  ];
  const mono = [...silencio(0.1), ...frase, ...silencio(0.45), ...frase, ...silencio(0.2)];
  const maior = mono.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const total = Math.ceil((mono.length * 4) / BYTES_POR_QUADRO) * BYTES_POR_QUADRO;
  const estereo = Buffer.alloc(total);
  mono.forEach((v, i) => {
    const amostra = Math.trunc(limitar((v / maior) * VOLUME, -1, 1) * 32767);
    estereo.writeInt16LE(amostra, i * 4);
    estereo.writeInt16LE(amostra, i * 4 + 2);
  });
  const quadros: Buffer[] = [];
  for (let i = 0; i < total; i += BYTES_POR_QUADRO) quadros.push(estereo.subarray(i, i + BYTES_POR_QUADRO));
  return (pronto = quadros);
}
