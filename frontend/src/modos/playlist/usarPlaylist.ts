/** Tocar ou enfileirar uma playlist salva pelos botões (o chat faz o mesmo em playlistsChat.ts). */

import type { Musica } from "../../comum/tipos";
import type { Motor } from "../../motor/tipos";
import { avisoDeLimite } from "../chat/playlistsChat";

/** Uma playlist, um álbum ou uma coleção inteira. */
type ListaDeMusicas = { nome: string; musicas: Musica[] };

const plural = (n: number) => `${n} música${n === 1 ? "" : "s"}`;

/** Troca a fila pela playlist e começa a tocar (o "começar a sessão"). */
export async function tocarPlaylist(motor: Motor, p: ListaDeMusicas, avisar: (t: string) => void) {
  await motor.executar({ tipo: "limpar_fila" });
  const r = await motor.executar({ tipo: "adicionar", musicas: p.musicas, onde: "agora" });
  avisar(`Tocando "${p.nome}" (${plural(r.entraram)})${avisoDeLimite(r.entraram, p.musicas.length).replace("\n", " · ")}`);
}

export async function porPlaylistNaFila(motor: Motor, p: ListaDeMusicas, avisar: (t: string) => void) {
  const r = await motor.executar({ tipo: "adicionar", musicas: p.musicas });
  if (!r.entraram) return avisar("A fila está cheia.");
  avisar(`"${p.nome}" na fila (${plural(r.entraram)})${avisoDeLimite(r.entraram, p.musicas.length).replace("\n", " · ")}`);
}
