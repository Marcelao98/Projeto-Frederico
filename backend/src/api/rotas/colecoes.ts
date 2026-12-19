/** Coleções (colecoes.json na pasta do mestre). */

import type { Estado } from "../estado";
import { ErroHttp, Resposta, type Rotas } from "../http";
import { MAX_MUSICAS_POR_PEDIDO, validarMusicas, validarNotas } from "../protocolo";
import { numero, objeto, texto, textos } from "../validar";

const MAX_PLAYLISTS = 500;

export function rotasDasColecoes(rotas: Rotas, { colecoes }: Estado): void {
  rotas.get("/colecoes", () => colecoes.listar());

  rotas.put("/colecoes/:id", async (pedido) => {
    const o = objeto(await pedido.json());
    const notas = validarNotas(o, "body");
    const id = texto(o, "id", { min: 1, max: 100 });
    if (id !== pedido.params.id) throw new ErroHttp(400, "o id da rota e o da coleção não batem");
    return colecoes.salvar({
      id,
      nome: texto(o, "nome", { min: 1, max: 200 }),
      playlists: textos(o, "playlists", { max: MAX_PLAYLISTS }),
      musicas: validarMusicas(o, MAX_MUSICAS_POR_PEDIDO, "body"),
      ...(notas ? { notas } : {}),
      atualizadaEm: numero(o, "atualizadaEm"),
    });
  });

  rotas.delete("/colecoes/:id", (pedido) => {
    if (!colecoes.excluir(pedido.params.id)) throw new ErroHttp(404, "coleção não encontrada");
    return new Resposta(204, null);
  });
}
