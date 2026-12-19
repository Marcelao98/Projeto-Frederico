/** Pros testes: um Freddy numa pasta temporária e um jeito de falar com ele. */

import { mkdtempSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import type { YoutubeDados } from "../audio/fontes/youtube";
import { NadaEncontrado } from "../audio/fontes/youtube";
import { ReprodutorFalso } from "../audio/reprodutorFalso";
import { criarConfig } from "../config";
import type { Segredos } from "../dados/segredos";
import { calar } from "../registro";
import { ErroDoBot, type Bot } from "./bot";
import { ligarServidor, type Pecas, type Servidor } from "./servidor";

export const PAINEL = { origin: "http://localhost:5173" };

export const m = (n: number) => ({ titulo: `Música ${n}`, link: `https://youtu.be/v${n}` });

export const youtubeFalso: YoutubeDados = {
  info: async (link) => ({ titulo: "Vídeo Colado", link, duracaoSegundos: 123 }),
  buscar: async (texto) => {
    if (texto === "nada") throw new NadaEncontrado(texto);
    if (texto === "quebra") throw new Error("ERROR: Private video");
    return { titulo: `Achei ${texto}`, link: "https://www.youtube.com/watch?v=abc123", duracaoSegundos: 200 };
  },
  conferir: async () => ({ titulo: "Vídeo Colado" }),
  varios: async () => [],
  playlist: async () => [],
};

/** Faz o papel do bot do Discord (o de verdade precisa do Discord). */
export class BotFalso implements Bot {
  aoMudar = () => {};
  tokens: string[] = [];
  canal: string | null = null;
  ouvir = true;

  constructor(readonly segredos: Segredos) {}

  estado() {
    return { situacao: this.tokens.length ? "conectado" : "desligado", canal: this.canal, ouvirAqui: this.ouvir };
  }
  async ligar() {
    if (this.segredos.token()) this.tokens.push("guardado");
  }
  async conectar(token: string) {
    this.tokens.push(token);
    this.aoMudar();
  }
  async desconectar() {
    this.tokens = [];
    this.canal = null;
  }
  async entrar(canalId: string) {
    if (canalId === "404404") throw new ErroDoBot("não achei esse canal de voz");
    this.canal = canalId;
    this.aoMudar();
  }
  async sair() {
    this.canal = null;
  }
  async assobiar() {}
  definirOuvirAqui(ligado: boolean) {
    this.ouvir = ligado;
  }
  diagnostico() {
    return {};
  }
}

export interface RespostaDeTeste {
  status: number;
  cabecalhos: Record<string, string | string[] | undefined>;
  texto: string;
  json(): any;
}

export interface FreddyDeTeste {
  servidor: Servidor;
  pasta: string;
  endereco: string;
  reprodutor: ReprodutorFalso;
  bot: BotFalso;
  abertos: string[];
  pedir(metodo: string, caminho: string, opcoes?: { json?: unknown; corpo?: string; cabecalhos?: Record<string, string> }): Promise<RespostaDeTeste>;
  conectar(cabecalhos?: Record<string, string>): Promise<PainelDeTeste>;
  fechar(): Promise<void>;
}

/** Um painel conectado no /ws: guarda o que chegou e deixa esperar a próxima mensagem. */
export class PainelDeTeste {
  private recebidas: any[] = [];
  private esperando: ((msg: any) => void)[] = [];

  constructor(readonly socket: WebSocket) {
    socket.on("message", (dados) => {
      const msg = JSON.parse(String(dados));
      const proximo = this.esperando.shift();
      if (proximo) proximo(msg);
      else this.recebidas.push(msg);
    });
  }

  receber(): Promise<any> {
    const ja = this.recebidas.shift();
    if (ja !== undefined) return Promise.resolve(ja);
    return new Promise((resolver, rejeitar) => {
      const prazo = setTimeout(() => rejeitar(new Error("o Freddy não mandou nada em 5 s")), 5000);
      this.esperando.push((msg) => {
        clearTimeout(prazo);
        resolver(msg);
      });
    });
  }

  /** Recebe até chegar uma mensagem desse tipo. */
  async receberDoTipo(tipo: string): Promise<any> {
    for (;;) {
      const msg = await this.receber();
      if (msg.tipo === tipo) return msg;
    }
  }

  enviar(mensagem: unknown): void {
    this.socket.send(typeof mensagem === "string" ? mensagem : JSON.stringify(mensagem));
  }

  /** Manda o comando e devolve a resposta e o que chegou antes dela. */
  async comando(id: number, comando: unknown): Promise<{ resposta: any; antes: any[] }> {
    this.enviar({ tipo: "comando", id, comando });
    const antes: any[] = [];
    for (;;) {
      const msg = await this.receber();
      if (msg.tipo === "resposta") return { resposta: msg, antes };
      antes.push(msg);
    }
  }

  fechar(): void {
    this.socket.terminate();
  }
}

export async function ligarFreddyDeTeste(pecas: Pecas = {}): Promise<FreddyDeTeste> {
  calar();
  const pasta = mkdtempSync(join(tmpdir(), "freddy-teste-"));
  const reprodutor = new ReprodutorFalso({ agendar: (f) => void setImmediate(f) });
  const abertos: string[] = [];
  let bot!: BotFalso;
  const servidor = await ligarServidor({
    config: criarConfig({ pasta, porta: 0, pastaDownloads: join(pasta, "Downloads") }),
    criarReprodutor: () => reprodutor,
    youtube: youtubeFalso,
    criarBot: (estado) => (bot = new BotFalso(estado.segredos)),
    abrirLink: (url) => abertos.push(url) > 0,
    ...pecas,
  });
  const endereco = `127.0.0.1:${servidor.porta}`;
  const paineis: PainelDeTeste[] = [];

  return {
    servidor,
    pasta,
    endereco,
    reprodutor,
    bot,
    abertos,
    pedir(metodo, caminho, opcoes = {}) {
      const corpo = opcoes.json !== undefined ? JSON.stringify(opcoes.json) : opcoes.corpo;
      const cabecalhos: Record<string, string> = { ...(opcoes.json !== undefined ? { "content-type": "application/json" } : {}), ...opcoes.cabecalhos };
      return new Promise((resolver, rejeitar) => {
        const req = request({ host: "127.0.0.1", port: servidor.porta, path: encodeURI(caminho), method: metodo, headers: cabecalhos }, (res) => {
          const pedacos: Buffer[] = [];
          res.on("data", (p: Buffer) => pedacos.push(p));
          res.on("end", () => {
            const texto = Buffer.concat(pedacos).toString("utf-8");
            resolver({ status: res.statusCode ?? 0, cabecalhos: res.headers, texto, json: () => JSON.parse(texto) });
          });
        });
        req.on("error", rejeitar);
        req.end(corpo);
      });
    },
    conectar(cabecalhos = PAINEL) {
      return new Promise((resolver, rejeitar) => {
        const socket = new WebSocket(`ws://${endereco}/ws`, { headers: cabecalhos });
        const painel = new PainelDeTeste(socket);
        paineis.push(painel);
        socket.once("open", () => resolver(painel));
        socket.once("error", rejeitar);
        socket.once("unexpected-response", (_req, res) => rejeitar(new Error(`recusado: ${res.statusCode}`)));
      });
    },
    async fechar() {
      for (const p of paineis) p.fechar();
      await servidor.fechar();
      rmSync(pasta, { recursive: true, force: true });
    },
  };
}
