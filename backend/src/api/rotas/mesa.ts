/** Modo Mesa ou Livre (mesa.json na pasta do mestre). Vale pro painel e pro Discord. */

import type { Modo } from "@painel/navegador/imersao";
import type { Estado } from "../estado";
import type { Rotas } from "../http";
import { Invalido, booleano, booleanoOpcional, objeto, textoOpcional } from "../validar";

export function rotasDaMesa(rotas: Rotas, { mesa }: Estado): void {
  rotas.get("/mesa", () => mesa.estado());

  rotas.put("/mesa", async (pedido) => {
    const o = objeto(await pedido.json());
    const modo = textoOpcional(o, "modo");
    if (modo !== undefined && modo !== "mesa" && modo !== "livre") throw new Invalido("body.modo", 'tem que ser "mesa" ou "livre"');
    return mesa.mudar({ modo: modo as Modo | undefined, aceitaCanto: booleanoOpcional(o, "aceitaCanto") });
  });

  // "Não cabe na mesa" / "cabe": a correção do mestre numa música; null volta pra regra.
  rotas.put("/mesa/musicas/:id", async (pedido) => {
    const o = objeto(await pedido.json());
    return mesa.corrigir(pedido.params.id, o.cabe === null ? null : booleano(o, "cabe"));
  });
}
