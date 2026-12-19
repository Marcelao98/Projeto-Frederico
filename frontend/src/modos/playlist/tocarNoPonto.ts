/** Clicar numa marca: pula pro segundo dela, tocando a música antes se não for a que toca. */

import type { Musica } from "../../comum/tipos";
import { videoId } from "../../comum/youtube";
import type { Motor } from "../../motor/tipos";

const PRAZO_MS = 30_000;

export async function tocarNoPonto(motor: Motor, musica: Musica, segundos: number, prazoMs = PRAZO_MS): Promise<boolean> {
  const ehEla = () => {
    const { tocando } = motor.estado();
    return tocando !== null && videoId(tocando.link) === videoId(musica.link);
  };
  if (!ehEla()) {
    const r = await motor.executar({ tipo: "adicionar", musicas: [musica], onde: "agora" });
    if (!r.entraram) return false;
  }
  // Enquanto o áudio carrega não dá pra pular: espera começar (ou desiste se trocarem de música).
  const pronta = await new Promise<boolean>((resolver) => {
    const olhar = () => {
      const { situacao } = motor.estado();
      if (!ehEla() || situacao === "parado") acabar(false);
      else if (situacao !== "carregando") acabar(true);
    };
    let sair = () => {};
    const prazo = setTimeout(() => acabar(false), prazoMs);
    let feito = false;
    function acabar(v: boolean) {
      if (feito) return;
      feito = true;
      clearTimeout(prazo);
      sair();
      resolver(v);
    }
    sair = motor.inscrever(olhar);
    if (feito) sair();
    else olhar();
  });
  return pronta && (await motor.executar({ tipo: "buscar_posicao", segundos })).ok;
}
