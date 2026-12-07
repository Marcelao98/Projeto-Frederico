/**
 * O porteiro: só o painel (e programas deste computador) falam com o Freddy.
 *
 * Vale pra todas as rotas, HTTP e WebSocket, antes de qualquer coisa:
 *
 * - **Endereço (Host):** só `127.0.0.1:<porta>` e `localhost:<porta>`. Um site
 *   que troca o próprio DNS pra apontar pro 127.0.0.1 ("DNS rebinding") chega
 *   com o nome dele no Host e é recusado.
 * - **Origem (Origin):** o navegador diz de que site veio o pedido. Se veio de
 *   um site que não é o painel, recusa. Sem isso, qualquer página aberta
 *   conseguia mandar um POST "simples" (sem preflight de CORS) e, por exemplo,
 *   reescrever o acervo pela planilha ou tirar o bot da call.
 * - **Sem Origin** passa: navegador sempre manda Origin nesses pedidos, então
 *   quem não manda é um programa local (curl, script, os testes).
 */

import type { IncomingHttpHeaders } from "node:http";

export class Porteiro {
  private readonly origens: Set<string>;
  private readonly hosts: Set<string>;

  constructor(origens: readonly string[], hosts: readonly string[]) {
    this.origens = new Set(origens);
    this.hosts = new Set(hosts.map((h) => h.toLowerCase()));
  }

  /** O motivo da recusa, ou null se pode entrar. */
  recusar(cabecalhos: IncomingHttpHeaders): string | null {
    const host = (cabecalhos.host ?? "").toLowerCase();
    const origem = cabecalhos.origin;
    if (!this.hosts.has(host)) return `endereço não permitido (${host || "sem Host"})`;
    if (origem !== undefined && !this.origens.has(origem)) return `origem não permitida (${origem})`;
    return null;
  }

  /** A origem do pedido, se for uma das do painel (pro CORS responder só a elas). */
  origemDoPainel(cabecalhos: IncomingHttpHeaders): string | null {
    const origem = cabecalhos.origin;
    return origem !== undefined && this.origens.has(origem) ? origem : null;
  }
}
