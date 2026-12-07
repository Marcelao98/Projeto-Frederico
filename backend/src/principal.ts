/**
 * Liga o Freddy (rodar de dentro de backend/):
 *
 *     npm run freddy                 toca na caixa de som deste computador
 *     npm run freddy -- --sem-som    finge que toca (pra testar o painel sem som)
 */

import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ligarServidor, youtubeAusente, type Pecas } from "./api/servidor";
import { ReprodutorFalso } from "./audio/reprodutorFalso";
import { compilar } from "./catalogo/compilar";
import { PORTA_PADRAO, criarConfig } from "./config";
import { escrever, mostrarDetalhes, registrarEmArquivo, registro, textoDoErro } from "./registro";
import { VERSAO } from "./versao";

const log = registro("freddy");

/** Ligado pelo app (FREDDY_PAI): se o app fechar ou cair, o Freddy desliga junto. */
function vigiarOApp(pid: number): void {
  const vivo = () => {
    try {
      process.kill(pid, 0); // sinal 0: só pergunta se o processo existe
      return true;
    } catch (e) {
      return (e as NodeJS.ErrnoException).code === "EPERM"; // existe, só não é nosso
    }
  };
  setInterval(() => {
    if (vivo()) return;
    log.info("O app fechou: desligando o Freddy.");
    process.exit(0);
  }, 2000).unref();
}

/**
 * A compilação do catálogo (uns 2 s) em outro processo, pra o servidor não
 * ficar surdo enquanto isso: este mesmo programa, com --compilar-catalogo.
 */
function compilarEmOutroProcesso(pastaCsv: string, arquivoDb: string): Promise<string[]> {
  const args = [...process.execArgv, process.argv[1], "--compilar-catalogo", pastaCsv, arquivoDb];
  return new Promise((resolver, rejeitar) => {
    execFile(process.execPath, args, { maxBuffer: 50_000_000, windowsHide: true }, (erro, saida) => {
      try {
        resolver((JSON.parse(saida) as { erros: string[] }).erros);
      } catch {
        rejeitar(new Error(`o compilador do catálogo não respondeu (${erro ? textoDoErro(erro) : "saída vazia"})`));
      }
    });
  });
}

async function principal(): Promise<void> {
  const { values: args, positionals: soltos } = parseArgs({
    allowPositionals: true,
    options: {
      porta: { type: "string", default: String(PORTA_PADRAO) },
      "sem-som": { type: "boolean", default: false }, // finge que toca: não usa yt-dlp, FFmpeg nem caixa de som
      pasta: { type: "string" }, // onde guardar playlists e faixas aprendidas
      // Pros testes de ponta a ponta (contrato.remoto.test.ts): o reprodutor não
      // toca nem finge tocar, como o ReprodutorFalso dos testes do motor.
      teste: { type: "boolean", default: false },
      detalhes: { type: "boolean", short: "v", default: false }, // mostra mais coisa no terminal
      "compilar-catalogo": { type: "boolean", default: false },
      log: { type: "string" }, // escreve neste arquivo em vez do terminal (o app instalado)
    },
  });

  if (args["compilar-catalogo"]) {
    const [pastaCsv, arquivoDb] = soltos;
    let erros: string[];
    try {
      erros = compilar(pastaCsv, arquivoDb).erros;
    } catch (e) {
      erros = [textoDoErro(e)];
    }
    process.stdout.write(JSON.stringify({ erros }));
    return;
  }

  const config = criarConfig({ porta: Number(args.porta), semSom: args["sem-som"] || args.teste, ...(args.pasta ? { pasta: args.pasta } : {}) });
  if (args.log) registrarEmArquivo(args.log === "padrao" ? join(config.pasta, "freddy.log") : args.log);
  mostrarDetalhes(args.detalhes);
  if (/^\d+$/.test(process.env.FREDDY_PAI ?? "")) vigiarOApp(Number(process.env.FREDDY_PAI));

  const pecas: Pecas = { config, compilarFora: compilarEmOutroProcesso };
  if (args.teste) {
    pecas.criarReprodutor = () => new ReprodutorFalso({ agendar: (f) => void setImmediate(f) });
    pecas.youtube = youtubeAusente;
  }

  const servidor = await ligarServidor(pecas);
  escrever(`\n  🐦 Freddy ${VERSAO} ligado em http://${config.host}:${servidor.porta}`);
  escrever(`     guardando as coisas em ${config.pasta}`);
  escrever("     abra o painel (app ou npm run dev); Ctrl+C desliga.\n");

  const desligar = () => {
    void servidor.fechar().finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref(); // não fica preso se algo não fechar
  };
  process.once("SIGINT", desligar);
  process.once("SIGTERM", desligar);
}

/** Este arquivo é o programa que foi chamado (e não um módulo importado por outro)? */
function chamadoDireto(): boolean {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (chamadoDireto()) {
  principal().catch((e) => {
    log.erro(`O Freddy não ligou: ${textoDoErro(e)}`);
    if ((e as NodeJS.ErrnoException).code === "EADDRINUSE") log.erro("A porta já está em uso: tem outro Freddy ligado?");
    process.exit(1);
  });
}
