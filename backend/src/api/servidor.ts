/**
 * O servidor local do Freddy: monta as peças e liga as rotas.
 *
 * As rotas moram em api/rotas/ (um arquivo por assunto) e o canal de tempo
 * real em api/canal.ts. Tudo que elas usam fica no `Estado` (api/estado.ts).
 * O Porteiro (api/porteiro.ts) confere todo pedido antes de qualquer rota.
 */

import { spawn } from "node:child_process";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { WebSocketServer } from "ws";
import { YoutubeDoYtdlp, resolverYoutube, type YoutubeDados } from "../audio/fontes/youtube";
import { Ytdlp } from "../audio/fontes/ytdlp";
import { ReprodutorFalso } from "../audio/reprodutorFalso";
import { ReprodutorMesa } from "../audio/reprodutorMesa";
import { abrirSaidaLocal } from "../audio/saidas/caixa";
import { CatalogoDoApp } from "../catalogo/servico";
import { CATALOGO_PRONTO, PASTA_ACERVO, arquivoAprendidas, arquivoColecoes, arquivoFiltros, arquivoDiscord, arquivoMesa, arquivoPlaylists, criarConfig, hostsDe, type Config } from "../config";
import { Conversa } from "../conversa/cerebro";
import { Acervo } from "../dados/acervo";
import { Guardados } from "../dados/guardados";
import { filtrosDeFabrica } from "@painel/navegador/filtros";
import { Biblioteca } from "../catalogo/biblioteca";
import { ModoDaMesa } from "../dados/mesa";
import { Playlists } from "../dados/playlists";
import { Segredos } from "../dados/segredos";
import { BotDoFreddy } from "../integracoes/discord/bot";
import { registro, textoDoErro } from "../registro";
import { Motor } from "../salas/motor";
import type { Bot } from "./bot";
import { atenderPainel } from "./canal";
import type { Estado } from "./estado";
import { Pedido, Resposta, Rotas, comoResposta, erroComoResposta, ErroHttp } from "./http";
import { Paineis } from "./paineis";
import { Porteiro } from "./porteiro";
import { rotasDoAcervo } from "./rotas/acervo";
import { rotasDoCatalogo } from "./rotas/catalogo";
import { rotasDasColecoes } from "./rotas/colecoes";
import { rotasDoDiscord } from "./rotas/discord";
import { rotasDosFiltros } from "./rotas/filtros";
import { rotasDaMesa } from "./rotas/mesa";
import { rotasDasPlaylists } from "./rotas/playlists";
import { rotasDoSistema } from "./rotas/sistema";
import { rotasDoYoutube } from "./rotas/youtube";
import { Invalido } from "./validar";

const log = registro("freddy.api");

/** Os avisos do som pro motor chegam por aqui: nunca no meio de um comando. */
const agendar = (f: () => void) => void setImmediate(f);

/** O que dá pra trocar ao ligar o servidor (os testes trocam quase tudo). */
export interface Pecas {
  config?: Config;
  criarReprodutor?: (config: Config) => Estado["reprodutor"];
  /** Sem isto, o YouTube é o de verdade (yt-dlp, que se baixa e se atualiza sozinho). */
  youtube?: YoutubeDados;
  criarBot?: (estado: Omit<Estado, "bot">, conversa: Conversa) => Bot;
  catalogo?: CatalogoDoApp;
  /** Compila o catálogo fora deste processo e devolve os erros dos CSV (ver principal.ts). */
  compilarFora?: (pastaCsv: string, arquivoDb: string) => Promise<string[]>;
  abrirLink?: (url: string) => boolean;
  versaoDoYtdlp?: () => string | null;
}

export interface Servidor {
  estado: Estado;
  porta: number;
  fechar(): Promise<void>;
}

/** Pros testes de ponta a ponta: um Freddy que não fala com o YouTube. */
export const youtubeAusente: YoutubeDados = {
  info: async () => {
    throw new Error("este Freddy está sem YouTube (modo de teste)");
  },
  buscar: async () => {
    throw new Error("este Freddy está sem YouTube (modo de teste)");
  },
  conferir: async () => {
    throw new Error("este Freddy está sem YouTube (modo de teste)");
  },
  varios: async () => [],
  playlist: async () => {
    throw new Error("este Freddy está sem YouTube (modo de teste)");
  },
};

/** Abre o link no navegador padrão do sistema. */
function abrirNoNavegador(url: string): boolean {
  const [programa, args] =
    process.platform === "win32"
      ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  try {
    const filho = spawn(programa, args, { detached: true, stdio: "ignore" });
    filho.on("error", (e) => log.aviso(`Não consegui abrir o navegador (${textoDoErro(e)}).`));
    filho.unref();
    return true;
  } catch {
    return false;
  }
}

const METODOS = "DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT";

export async function ligarServidor(pecas: Pecas = {}): Promise<Servidor> {
  const config = pecas.config ?? criarConfig();
  const ytdlp = pecas.youtube ? null : new Ytdlp(config.pasta);
  const semBot: Omit<Estado, "bot" | "biblioteca"> = (() => {
    const reprodutor: Estado["reprodutor"] = pecas.criarReprodutor
      ? pecas.criarReprodutor(config)
      : config.semSom || !ytdlp
        ? new ReprodutorFalso({ simular: true, agendar })
        : new ReprodutorMesa({ abrirSaida: abrirSaidaLocal, resolver: (link) => resolverYoutube(ytdlp, link), agendar });
    const motor = new Motor(reprodutor);
    return {
      config,
      acervo: new Acervo(arquivoAprendidas(config)),
      mesa: new ModoDaMesa(arquivoMesa(config)),
      playlists: new Playlists(arquivoPlaylists(config)),
      colecoes: new Guardados(arquivoColecoes(config), "colecoes"),
      filtros: new Guardados(arquivoFiltros(config), "filtros", filtrosDeFabrica),
      youtube: pecas.youtube ?? new YoutubeDoYtdlp(ytdlp!),
      segredos: new Segredos(arquivoDiscord(config)),
      catalogo: pecas.catalogo ?? new CatalogoDoApp(join(PASTA_ACERVO, "catalogo"), join(config.pasta, "catalogo.db"), CATALOGO_PRONTO),
      reprodutor,
      motor,
      paineis: new Paineis(motor),
      abrirLink: pecas.abrirLink ?? abrirNoNavegador,
      versaoDoYtdlp: pecas.versaoDoYtdlp ?? (() => ytdlp?.versao ?? null),
    };
  })();
  const conversa = new Conversa(semBot.motor, semBot.acervo, semBot.playlists, semBot.youtube);
  const comBiblioteca: Omit<Estado, "bot"> = { ...semBot, biblioteca: new Biblioteca(semBot.acervo, semBot.catalogo, semBot.mesa, semBot.filtros) };
  conversa.biblioteca = comBiblioteca.biblioteca;
  const bot = (pecas.criarBot ?? ((e) => new BotDoFreddy(e.motor, e.reprodutor, conversa, e.segredos)))(comBiblioteca, conversa);
  const estado: Estado = { ...comBiblioteca, bot };
  estado.mesa.aoMudar = () => estado.paineis.enviar({ tipo: "mesa", mesa: estado.mesa.estado() });
  bot.aoMudar = () => estado.paineis.enviar({ tipo: "discord", discord: bot.estado() });

  const rotas = new Rotas();
  for (const registrar of [rotasDoSistema, rotasDoAcervo, rotasDoCatalogo, rotasDaMesa, rotasDasPlaylists, rotasDasColecoes, rotasDosFiltros, rotasDoYoutube, rotasDoDiscord]) {
    registrar(rotas, estado);
  }

  let porteiro = new Porteiro(config.origens, hostsDe(config));

  const responder = (res: ServerResponse, r: Resposta, origem: string | null) => {
    const cabecalhos: Record<string, string | number> = { ...r.cabecalhos };
    // CORS: só o painel recebe a permissão de ler a resposta.
    if (origem) Object.assign(cabecalhos, { "access-control-allow-origin": origem, vary: "Origin" });
    const corpo = r.corpo === null ? null : Buffer.from(r.corpo);
    if (corpo) cabecalhos["content-length"] = corpo.length;
    res.writeHead(r.status, cabecalhos);
    res.end(corpo ?? undefined);
  };

  const atender = async (req: IncomingMessage, res: ServerResponse) => {
    const motivo = porteiro.recusar(req.headers);
    if (motivo) {
      log.aviso(`Recusado: http ${req.url} — ${motivo}`);
      // Sem ler o corpo: fecha a conexão depois de responder.
      res.setHeader("connection", "close");
      return responder(res, erroComoResposta(new ErroHttp(403, `recusado: ${motivo}`)), null);
    }
    const origem = porteiro.origemDoPainel(req.headers);
    // O navegador pergunta antes (preflight) se pode mandar PUT/PATCH/DELETE ou JSON.
    if (req.method === "OPTIONS" && req.headers["access-control-request-method"]) {
      return responder(
        res,
        new Resposta(200, "OK", {
          "content-type": "text/plain; charset=utf-8",
          "access-control-allow-methods": METODOS,
          "access-control-allow-headers": String(req.headers["access-control-request-headers"] ?? "*"),
          "access-control-max-age": "600",
        }),
        origem,
      );
    }
    const pedido = new Pedido(req);
    try {
      const { rota, params } = rotas.achar(pedido.metodo, pedido.caminho);
      pedido.params = params;
      responder(res, comoResposta(await rota(pedido)), origem);
    } catch (e) {
      if (!(e instanceof ErroHttp) && !(e instanceof Invalido)) log.erro(`${pedido.metodo} ${pedido.caminho}: ${textoDoErro(e)}`);
      if (!res.headersSent) responder(res, erroComoResposta(e), origem);
      else res.destroy();
    }
  };

  const http: Server = createServer((req, res) => void atender(req, res));
  const ws = new WebSocketServer({ noServer: true });
  http.on("upgrade", (req, socket, cabeca) => {
    const motivo = porteiro.recusar(req.headers) ?? (new URL(req.url ?? "/", "http://freddy").pathname === "/ws" ? null : "não é o /ws");
    if (motivo) {
      log.aviso(`Recusado: websocket ${req.url} — ${motivo}`);
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    ws.handleUpgrade(req, socket, cabeca, (conexao) => atenderPainel(conexao, estado));
  });

  await new Promise<void>((resolver, rejeitar) => {
    http.once("error", rejeitar);
    http.listen(config.porta, config.host, () => {
      http.off("error", rejeitar);
      resolver();
    });
  });
  // Porta 0 (os testes) = a que o sistema deu: é ela que o Porteiro aceita no Host.
  const porta = (http.address() as AddressInfo).port;
  if (porta !== config.porta) {
    config.porta = porta;
    porteiro = new Porteiro(config.origens, hostsDe(config));
  }

  // Abre o catálogo (ou monta dos CSV, se não veio montado) sem atrasar a subida.
  const catalogoPronto = new Promise<void>((resolver) =>
    setImmediate(() => {
      if (pecas.compilarFora) void estado.catalogo.prepararFora(pecas.compilarFora).then(resolver);
      else {
        estado.catalogo.preparar();
        resolver();
      }
    }),
  );
  // Escolhe o yt-dlp (ou baixa, se não tem) sem atrasar a subida.
  const ytdlpLigando = ytdlp?.ligar().catch((e) => log.aviso(`O yt-dlp não ficou pronto: ${textoDoErro(e)}`));
  const botLigando = bot.ligar().catch((e) => log.aviso(`O bot não ligou: ${textoDoErro(e)}`));

  return {
    estado,
    porta,
    async fechar() {
      await catalogoPronto;
      await botLigando;
      await ytdlpLigando;
      await bot.desconectar().catch(() => {});
      await estado.motor.executar({ tipo: "parar" }); // para o relógio do motor
      await estado.reprodutor.fechar?.();
      for (const conexao of ws.clients) conexao.terminate();
      ws.close();
      await new Promise<void>((resolver) => {
        http.close(() => resolver());
        http.closeAllConnections();
      });
    },
  };
}
