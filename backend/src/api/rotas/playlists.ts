/** Playlists e álbuns salvos (playlists.json na pasta do mestre). */

import type { PlaylistSalva } from "@painel/comum/guardados";
import type { Estado } from "../estado";
import { ErroHttp, Resposta, type Rotas } from "../http";
import { MAX_MUSICAS_POR_PEDIDO, validarMusicas, validarNotas } from "../protocolo";
import { Invalido, numero, objeto, texto, textoOpcional } from "../validar";

export function rotasDasPlaylists(rotas: Rotas, estado: Estado): void {
  const { playlists } = estado;

  rotas.get("/playlists", () => playlists.listar());

  rotas.put("/playlists/:id", async (pedido) => {
    const o = objeto(await pedido.json());
    const tipo = textoOpcional(o, "tipo");
    if (tipo !== undefined && tipo !== "playlist" && tipo !== "album") throw new Invalido("body.tipo", 'tem que ser "playlist" ou "album"');
    const notas = validarNotas(o, "body");
    const playlist: PlaylistSalva = {
      id: texto(o, "id", { min: 1, max: 100 }),
      nome: texto(o, "nome", { min: 1, max: 200 }),
      musicas: validarMusicas(o, MAX_MUSICAS_POR_PEDIDO, "body"),
      atualizadaEm: numero(o, "atualizadaEm"),
      ...(tipo ? { tipo } : {}),
      ...(notas ? { notas } : {}),
    };
    if (playlist.id !== pedido.params.id) throw new ErroHttp(400, "o id da rota e o da playlist não batem");
    return playlists.salvar(playlist);
  });

  rotas.delete("/playlists/:id", (pedido) => {
    if (!playlists.excluir(pedido.params.id)) throw new ErroHttp(404, "playlist não encontrada");
    return new Resposta(204, null);
  });
}
