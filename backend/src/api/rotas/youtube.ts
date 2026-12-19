/** Perguntar ao YouTube: título de um link colado e a busca livre. */

import { extrairLinkYoutube } from "@painel/comum/youtube";
import { lerLote } from "../../audio/fontes/lote";
import { NadaEncontrado, motivoEmPortugues } from "../../audio/fontes/youtube";
import type { Estado } from "../estado";
import { ErroHttp, type Rotas } from "../http";
import { Invalido, objeto, texto } from "../validar";

export function rotasDoYoutube(rotas: Rotas, estado: Estado): void {
  rotas.get("/youtube/info", async (pedido) => {
    const link = pedido.consulta.get("link");
    if (link === null) throw new Invalido("query.link", "faltou");
    if (!extrairLinkYoutube(link)) throw new ErroHttp(400, "isso não é um link do YouTube");
    try {
      return await estado.youtube.info(link);
    } catch (e) {
      throw new ErroHttp(502, motivoEmPortugues(e));
    }
  });

  // Vários links ou uma playlist: o que dá pra pôr, o que é repetido e o que não abre.
  rotas.post("/youtube/lote", async (pedido) => lerLote(texto(objeto(await pedido.json()), "texto", { min: 1, max: 60_000 }), estado.youtube));

  rotas.post("/youtube/buscar", async (pedido) => {
    const frase = texto(objeto(await pedido.json()), "texto", { min: 1, max: 300 });
    try {
      return await estado.youtube.buscar(frase);
    } catch (e) {
      if (e instanceof NadaEncontrado) throw new ErroHttp(404, "não achei nada no YouTube");
      throw new ErroHttp(502, motivoEmPortugues(e));
    }
  });
}
