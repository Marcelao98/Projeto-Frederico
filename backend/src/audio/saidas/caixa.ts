/**
 * A caixa de som deste computador (ALSA no Linux, que no Fedora vai pro
 * PipeWire; MME no Windows; Core Audio no Mac). Quem pede o som é a placa: a
 * cada ~100 ms ela chama de volta e a Mesa entrega. Sem placa de som, cai na
 * SaidaMuda.
 */

import { registro, textoDoErro } from "../../registro";
import type { Mesa } from "../mesa";
import { CANAIS, TAXA } from "../pcm";
import { SaidaMuda } from "./muda";
import type { Saida } from "./saida";

const log = registro("freddy.audio");

// Folga contra engasgo: quem entrega o som é o mesmo fio que atende o painel,
// então uma resposta pesada não pode durar mais que isto. O atraso (pausar,
// volume) não incomoda em música.
const BUFFER_MS = 200;

export class SaidaLocal implements Saida {
  readonly nome = "local";
  private saida: { dispose(): Promise<void> } | null = null;

  constructor(private readonly mesa: Mesa) {}

  async comecar(): Promise<void> {
    // Importa só aqui: se a biblioteca de som não carregar, o resto do Freddy ainda sobe.
    const { createAudioOutput } = await import("@echogarden/audio-io");
    this.saida = await createAudioOutput({ sampleRate: TAXA, channelCount: CANAIS, bufferDuration: BUFFER_MS }, (amostras) => {
      const destino = Buffer.from(amostras.buffer, amostras.byteOffset, amostras.byteLength);
      this.mesa.lerParaLocal(destino.length).copy(destino);
    });
  }

  async fechar(): Promise<void> {
    const saida = this.saida;
    this.saida = null;
    await saida?.dispose();
  }
}

/** A caixa de som; se não der (sem placa, sem a biblioteca), avisa e segue mudo. */
export async function abrirSaidaLocal(mesa: Mesa): Promise<Saida> {
  const saida = new SaidaLocal(mesa);
  try {
    await saida.comecar();
    return saida;
  } catch (e) {
    log.aviso(`Não consegui abrir a caixa de som (${textoDoErro(e)}). Sigo sem som.`);
    const muda = new SaidaMuda(mesa);
    await muda.comecar();
    return muda;
  }
}
