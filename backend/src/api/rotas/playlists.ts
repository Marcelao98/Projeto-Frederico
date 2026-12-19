/** Playlists salvas (playlists.json na pasta do mestre). */

import type { Estado } from "../estado";
import { ErroHttp, Resposta, type Rotas } from "../http";
import { MAX_MUSICAS_POR_PEDIDO, validarMusicas } from "../protocolo";
import { numero, objeto, texto } from "../validar";

export function rotasDasPlaylists(rotas: Rotas, estado: Estado): void {
  const { playlists } = estado;

  rotas.get("/playlists", () => playlists.listar());

  rotas.put("/playlists/:id", async (pedido) => {
    const o = objeto(await pedido.json());
    const playlist = {
      id: texto(o, "id", { min: 1, max: 100 }),
      nome: texto(o, "nome", { min: 1, max: 200 }),
      musicas: validarMusicas(o, MAX_MUSICAS_POR_PEDIDO, "body"),
      atualizadaEm: numero(o, "atualizadaEm"),
    };
    if (playlist.id !== pedido.params.id) throw new ErroHttp(400, "o id da rota e o da playlist não batem");
    return playlists.salvar(playlist);
  });

  rotas.delete("/playlists/:id", (pedido) => {
    if (!playlists.excluir(pedido.params.id)) throw new ErroHttp(404, "playlist não encontrada");
    return new Resposta(204, null);
  });
}
