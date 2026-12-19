/** Os filtros salvos (filtros.json na pasta do mestre). */

import type { Estado } from "../estado";
import { ErroHttp, Resposta, type Rotas } from "../http";
import { booleano, numero, objeto, texto } from "../validar";

export function rotasDosFiltros(rotas: Rotas, { filtros }: Estado): void {
  rotas.get("/filtros", () => filtros.listar());

  rotas.put("/filtros/:id", async (pedido) => {
    const o = objeto(await pedido.json());
    const id = texto(o, "id", { min: 1, max: 100 });
    if (id !== pedido.params.id) throw new ErroHttp(400, "o id da rota e o do filtro não batem");
    return filtros.salvar({
      id,
      nome: texto(o, "nome", { min: 1, max: 100 }),
      expressao: texto(o, "expressao", { min: 1, max: 2000 }),
      fixado: booleano(o, "fixado"),
      atualizadaEm: numero(o, "atualizadaEm"),
    });
  });

  rotas.delete("/filtros/:id", (pedido) => {
    if (!filtros.excluir(pedido.params.id)) throw new ErroHttp(404, "filtro não encontrado");
    return new Resposta(204, null);
  });
}
