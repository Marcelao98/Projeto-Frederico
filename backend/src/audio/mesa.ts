/**
 * A Mesa: onde o som é montado antes de sair, quadro a quadro.
 *
 * Hoje tem uma camada só (a música). Depois ganha ambiente e efeitos,
 * crossfade e ducking: tudo aqui, e as saídas não mudam. Quem dita o ritmo é
 * a saída (a caixa de som pede quadros; o Discord também): a Mesa sempre
 * responde na hora, com silêncio se não tiver nada.
 *
 * Um relógio só: com o bot numa call, quem puxa a Mesa é o Discord (ele pede
 * um quadro a cada 20 ms). A caixa de som então toca uma CÓPIA do que foi pra
 * call (se "ouvir aqui" estiver ligado), senão a música andaria em dobro. É o
 * "loopback" do Kenku FM.
 */

import { quadrosDoAssobio } from "./fontes/assobio";
import type { Fonte } from "./fontes/ffmpeg";
import { BYTES_POR_QUADRO, QUADROS_POR_SEGUNDO, SILENCIO } from "./pcm";

const MAX_COPIAS = 25; // 0,5 s de folga entre o Discord e a caixa de som
const MAX_PICOS = 25; // ~0,5 s

export interface DiagnosticoDaMesa {
  musica: "sem música" | "carregando" | "tocando" | "engasgou" | "pausada" | "assobiando";
  bufferSegundos: number;
  nivelLocal: number;
  mudoLocal: boolean;
}

export class Mesa {
  private fonte: Fonte | null = null;
  private etiqueta: unknown = null;
  ganho = 0.5;
  pausada = false;
  quadrosTocados = 0; // da fonte atual
  private sobra: Buffer = Buffer.alloc(0);
  private avisouPrimeiro = false;
  // Discord puxando (a caixa de som só ouve a cópia).
  noDiscord = false;
  ouvirAqui = true;
  private copias: Buffer[] = [];
  private sobraCopia: Buffer = Buffer.alloc(0);
  // O assobio de teste (toca no lugar da música enquanto durar).
  private assobio: Buffer[] = [];
  // Pro diagnóstico: o volume do que saiu na caixa de som (últimos ~0,5 s).
  private picosLocal: number[] = [];
  // Chamados com a etiqueta da fonte: quem recebe ignora etiqueta velha.
  aoPrimeiroQuadro: (etiqueta: unknown) => void = () => {};
  aoEsgotar: (etiqueta: unknown, fonte: Fonte, quadros: number) => void = () => {};

  /** Põe outra fonte no lugar (fecha a anterior). `jaTocando`: é a mesma música, de outro ponto. */
  trocar(fonte: Fonte | null, etiqueta: unknown = null, jaTocando = false): void {
    const antiga = this.fonte;
    this.fonte = fonte;
    this.etiqueta = etiqueta;
    this.quadrosTocados = 0;
    this.avisouPrimeiro = jaTocando;
    this.sobra = Buffer.alloc(0);
    if (antiga !== null && antiga !== fonte) antiga.fechar();
  }

  /** `nbytes` de som pronto pra sair (sempre exatamente isso). */
  ler(nbytes: number = BYTES_POR_QUADRO): Buffer {
    const partes = [this.sobra];
    let tem = this.sobra.length;
    while (tem < nbytes) {
      const q = this.quadro();
      partes.push(q);
      tem += q.length;
    }
    const junto = Buffer.concat(partes);
    this.sobra = junto.subarray(nbytes);
    return junto.subarray(0, nbytes);
  }

  /** O quadro que vai pra call (e a cópia pra caixa de som, se pedirem). */
  lerParaDiscord(): Buffer {
    const quadro = this.ler(BYTES_POR_QUADRO);
    if (this.ouvirAqui) {
      this.copias.push(quadro);
      if (this.copias.length > MAX_COPIAS) this.copias.shift();
    }
    return quadro;
  }

  /** O que a caixa de som toca: a Mesa mesmo, ou a cópia do Discord. */
  lerParaLocal(nbytes: number = BYTES_POR_QUADRO): Buffer {
    let saiu: Buffer;
    if (!this.noDiscord) saiu = this.ler(nbytes);
    else {
      const partes = [this.sobraCopia];
      let tem = this.sobraCopia.length;
      while (tem < nbytes) {
        const q = this.copias.shift() ?? Buffer.alloc(nbytes - tem); // o Discord ainda não puxou: silêncio
        partes.push(q);
        tem += q.length;
      }
      const junto = Buffer.concat(partes);
      this.sobraCopia = junto.subarray(nbytes);
      saiu = junto.subarray(0, nbytes);
    }
    this.picosLocal.push(pico(saiu));
    if (this.picosLocal.length > MAX_PICOS) this.picosLocal.shift();
    return saiu;
  }

  entrarNoDiscord(): void {
    this.copias = [];
    this.sobraCopia = Buffer.alloc(0);
    this.noDiscord = true;
  }

  sairDoDiscord(): void {
    this.noDiscord = false;
    this.copias = [];
  }

  /** Toca o assobio do Frederico (no lugar da música). Devolve quantos segundos dura. */
  assobiar(): number {
    this.assobio = [...quadrosDoAssobio()];
    return this.assobio.length / QUADROS_POR_SEGUNDO;
  }

  get assobiando(): boolean {
    return this.assobio.length > 0;
  }

  /** O que a Mesa está fazendo agora (pro modo debug do painel). */
  diagnostico(): DiagnosticoDaMesa {
    const buffer = this.fonte?.segundosNoBuffer ?? 0;
    let musica: DiagnosticoDaMesa["musica"];
    if (this.assobiando) musica = "assobiando";
    else if (this.fonte === null) musica = "sem música";
    else if (this.pausada) musica = "pausada";
    else if (buffer > 0) musica = "tocando";
    else musica = this.quadrosTocados ? "engasgou" : "carregando";
    return {
      musica,
      bufferSegundos: Math.round(buffer * 10) / 10,
      nivelLocal: Math.max(0, ...this.picosLocal),
      mudoLocal: this.noDiscord && !this.ouvirAqui,
    };
  }

  private quadro(): Buffer {
    const doAssobio = this.assobio.shift();
    if (doAssobio) return doAssobio;
    const { fonte, etiqueta } = this;
    if (fonte === null || this.pausada) return SILENCIO;
    const quadro = fonte.lerQuadro();
    if (quadro === null) {
      if (!fonte.esgotada) return SILENCIO; // ainda carregando, ou a rede engasgou
      this.fonte = null;
      this.aoEsgotar(etiqueta, fonte, this.quadrosTocados);
      return SILENCIO;
    }
    this.quadrosTocados += 1;
    if (!this.avisouPrimeiro) {
      this.avisouPrimeiro = true;
      this.aoPrimeiroQuadro(etiqueta);
    }
    return aplicarGanho(quadro, this.ganho);
  }
}

export function aplicarGanho(quadro: Buffer, ganho: number): Buffer {
  if (ganho >= 0.999) return quadro;
  if (ganho <= 0.001) return SILENCIO.length === quadro.length ? SILENCIO : Buffer.alloc(quadro.length);
  const saida = Buffer.allocUnsafe(quadro.length);
  for (let i = 0; i + 1 < quadro.length; i += 2) saida.writeInt16LE(Math.trunc(quadro.readInt16LE(i) * ganho), i);
  return saida;
}

/** O volume mais alto do trecho (0 a 32767). */
export function pico(quadro: Buffer): number {
  if (!quadro.length || quadro === SILENCIO) return 0;
  let maior = 0;
  for (let i = 0; i + 1 < quadro.length; i += 2) {
    const v = Math.abs(quadro.readInt16LE(i));
    if (v > maior) maior = v;
  }
  return Math.min(maior, 32767);
}
