/** O Freddy em si: está ligado? (/saude), abrir link no navegador, diagnóstico. */

import { PROTOCOLO, VERSAO } from "../../versao";
import { somDe, type Estado } from "../estado";
import { ErroHttp, type Rotas } from "../http";
import { objeto, texto } from "../validar";

// O que o painel pode mandar abrir no navegador do sistema (o app não abre
// link sozinho). Lista fechada: a rota não vira "abre qualquer coisa".
export const SITES_QUE_ABRE = ["https://discord.com/", "https://github.com/Marcelao98/Projeto-Frederico"];

export function rotasDoSistema(rotas: Rotas, estado: Estado): void {
  rotas.get("/saude", () => ({
    ok: true,
    nome: "freddy",
    versao: VERSAO,
    protocolo: PROTOCOLO,
    som: somDe(estado),
    paineis: estado.paineis.quantos,
    ytdlp: estado.versaoDoYtdlp(),
    catalogo: estado.catalogo.quantas,
  }));

  rotas.post("/abrir", async (pedido) => {
    const url = texto(objeto(await pedido.json()), "url", { max: 2000 });
    if (!SITES_QUE_ABRE.some((site) => url.startsWith(site))) throw new ErroHttp(400, "só abro links do Discord e do GitHub do Freddy");
    if (!estado.abrirLink(url)) throw new ErroHttp(500, "não achei um navegador pra abrir");
    return { ok: true };
  });

  rotas.get("/diagnostico", () => estado.bot.diagnostico());
}
