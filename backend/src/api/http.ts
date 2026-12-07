/**
 * O mínimo de servidor HTTP que o Freddy precisa: rotas por método e caminho,
 * corpo em JSON e erros no formato que o painel já lê ({"detail": ...}).
 */

import type { IncomingHttpHeaders, IncomingMessage } from "node:http";
import { Invalido } from "./validar";

const LIMITE_DO_JSON = 2_000_000; // bytes: uma playlist de 1000 músicas cabe folgado

/** Erro com resposta certa: o `detalhe` vai no {"detail": ...}. */
export class ErroHttp extends Error {
  constructor(
    readonly status: number,
    readonly detalhe: unknown,
  ) {
    super(typeof detalhe === "string" ? detalhe : `erro ${status}`);
  }
}

export class Resposta {
  constructor(
    readonly status: number,
    readonly corpo: string | Uint8Array | null,
    readonly cabecalhos: Record<string, string> = {},
  ) {}
}

export function json(dados: unknown, status = 200): Resposta {
  return new Resposta(status, JSON.stringify(dados), { "content-type": "application/json" });
}

export class Pedido {
  readonly consulta: URLSearchParams;
  readonly caminho: string;
  params: Record<string, string> = {};

  constructor(private readonly bruto: IncomingMessage) {
    const url = new URL(bruto.url ?? "/", "http://freddy");
    this.caminho = url.pathname;
    this.consulta = url.searchParams;
  }

  get metodo(): string {
    return this.bruto.method ?? "GET";
  }

  get cabecalhos(): IncomingHttpHeaders {
    return this.bruto.headers;
  }

  /** O corpo inteiro. Passou de `limite` bytes: 413. */
  async corpo(limite: number, grandeDemais = "pedido grande demais"): Promise<Buffer> {
    const pedacos: Buffer[] = [];
    let total = 0;
    for await (const pedaco of this.bruto) {
      total += (pedaco as Buffer).length;
      if (total > limite) throw new ErroHttp(413, grandeDemais);
      pedacos.push(pedaco as Buffer);
    }
    return Buffer.concat(pedacos);
  }

  /** O corpo como JSON (422 se não for). */
  async json(): Promise<unknown> {
    const texto = (await this.corpo(LIMITE_DO_JSON)).toString("utf-8");
    try {
      return JSON.parse(texto);
    } catch {
      throw new Invalido("body", "o corpo do pedido não é JSON");
    }
  }
}

export type Rota = (pedido: Pedido) => unknown | Promise<unknown>;

interface Registrada {
  metodo: string;
  partes: string[];
  rota: Rota;
}

export class Rotas {
  private readonly lista: Registrada[] = [];

  private registrar(metodo: string, caminho: string, rota: Rota): void {
    this.lista.push({ metodo, partes: caminho.split("/").filter(Boolean), rota });
  }

  get = (caminho: string, rota: Rota) => this.registrar("GET", caminho, rota);
  post = (caminho: string, rota: Rota) => this.registrar("POST", caminho, rota);
  put = (caminho: string, rota: Rota) => this.registrar("PUT", caminho, rota);
  patch = (caminho: string, rota: Rota) => this.registrar("PATCH", caminho, rota);
  delete = (caminho: string, rota: Rota) => this.registrar("DELETE", caminho, rota);

  /** A rota desse pedido (com os `:params` do caminho). 404 e 405 como o painel espera. */
  achar(metodo: string, caminho: string): { rota: Rota; params: Record<string, string> } {
    const partes = caminho.split("/").filter(Boolean);
    let caminhoExiste = false;
    for (const r of this.lista) {
      if (r.partes.length !== partes.length) continue;
      const params: Record<string, string> = {};
      const bate = r.partes.every((p, i) => {
        if (!p.startsWith(":")) return p === partes[i];
        try {
          params[p.slice(1)] = decodeURIComponent(partes[i]);
          return true;
        } catch {
          return false;
        }
      });
      if (!bate) continue;
      if (r.metodo === metodo) return { rota: r.rota, params };
      caminhoExiste = true;
    }
    throw new ErroHttp(caminhoExiste ? 405 : 404, caminhoExiste ? "Method Not Allowed" : "Not Found");
  }
}

/** O que a rota devolveu, como resposta: objeto vira JSON; `Resposta` passa direto. */
export function comoResposta(resultado: unknown): Resposta {
  if (resultado instanceof Resposta) return resultado;
  if (resultado === undefined) return new Resposta(204, null);
  return json(resultado);
}

/** Erro de rota como resposta. Erro que não é esperado vira 500 (e quem chama registra). */
export function erroComoResposta(e: unknown): Resposta {
  if (e instanceof ErroHttp) return json({ detail: e.detalhe }, e.status);
  if (e instanceof Invalido) return json({ detail: [{ loc: e.local.split("."), msg: e.motivo }] }, 422);
  return json({ detail: "erro interno do Freddy" }, 500);
}
