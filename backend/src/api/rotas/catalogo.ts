/** O catálogo novo (o banco do Fredify): o pedido em português vira músicas prontas pra fila. */

import type { Estado } from "../estado";
import { ErroHttp, type Rotas } from "../http";
import { objeto, texto } from "../validar";

export function rotasDoCatalogo(rotas: Rotas, estado: Estado): void {
  const cat = estado.catalogo;

  rotas.get("/catalogo", () => ({ pronto: cat.pronto, musicas: cat.quantas, erro: cat.erro }));

  rotas.post("/catalogo/buscar", async (pedido) => {
    const frase = texto(objeto(await pedido.json()), "texto", { min: 1, max: 300 });
    if (!cat.pronto) throw new ErroHttp(503, "o catálogo ainda não está pronto");
    return cat.buscar(frase, undefined, estado.mesa.estado());
  });
}
