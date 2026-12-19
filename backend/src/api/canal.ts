/** O canal de tempo real (/ws): o motor da sala. Protocolo em api/protocolo.ts. */

import type { WebSocket } from "ws";
import { PROTOCOLO, VERSAO } from "../versao";
import { somDe, type Estado } from "./estado";
import { descreverErro, validarComando } from "./protocolo";

type Resposta = { tipo: "pong" } | { tipo: "resposta"; id: unknown; ok: boolean; resultado?: unknown; erro?: string };

/** Um painel conectou. Quem pode conectar (só o painel) o Porteiro já conferiu. */
export function atenderPainel(socket: WebSocket, estado: Estado): void {
  const { paineis, motor } = estado;
  paineis.entrar(socket);
  const progresso = motor.progresso();
  paineis.enviar({ tipo: "ola", protocolo: PROTOCOLO, versao: VERSAO, som: somDe(estado) }, socket);
  paineis.enviar({ tipo: "estado", estado: motor.estado() }, socket);
  paineis.enviar({ tipo: "progresso", posicao: progresso.posicao, duracao: progresso.duracao }, socket);
  paineis.enviar({ tipo: "mesa", mesa: estado.mesa.estado() }, socket);
  paineis.enviar({ tipo: "discord", discord: estado.bot.estado() }, socket);

  // Uma mensagem de cada vez, na ordem em que chegaram.
  let fila: Promise<void> = Promise.resolve();
  socket.on("message", (dados) => {
    fila = fila.then(async () => {
      const resposta = await atender(String(dados), estado);
      paineis.enviar(resposta, socket);
    });
  });
  socket.on("close", () => paineis.sair(socket));
  socket.on("error", () => paineis.sair(socket));
}

export async function atender(texto: string, { motor, paineis }: Pick<Estado, "motor" | "paineis">): Promise<Resposta> {
  const erro = (id: unknown, mensagem: string): Resposta => ({ tipo: "resposta", id, ok: false, erro: mensagem });
  let mensagem: unknown;
  try {
    mensagem = JSON.parse(texto);
  } catch {
    return erro(null, "mensagem não é JSON");
  }
  if (typeof mensagem !== "object" || mensagem === null || Array.isArray(mensagem)) return erro(null, "mensagem não é um objeto");
  const { tipo, id = null, comando } = mensagem as { tipo?: unknown; id?: unknown; comando?: unknown };
  if (tipo === "ping") return { tipo: "pong" };
  if (tipo !== "comando") return erro(id, `tipo desconhecido: ${JSON.stringify(tipo)}`);
  try {
    const resultado = await motor.executar(validarComando(comando));
    paineis.descarregar(); // o estado novo sai antes da resposta, pra todo mundo
    return { tipo: "resposta", id, ok: true, resultado };
  } catch (e) {
    // Comando torto (ou um erro nosso): responde o erro, sem derrubar a conexão.
    return erro(id, descreverErro(e));
  }
}
