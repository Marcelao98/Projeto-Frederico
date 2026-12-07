/**
 * O yt-dlp: o programa oficial (um arquivo só), chamado por fora, que se
 * atualiza sozinho.
 *
 * O YouTube muda direto e o yt-dlp precisa de versão nova a cada poucas
 * semanas; sem isto, um dia o Freddy de todo mundo para de tocar.
 *
 * - Ao ligar (`preparar`), usa o primeiro que responder: o baixado na pasta do
 *   Freddy (yt-dlp/), o que veio com o app (FREDDY_YTDLP) ou o `yt-dlp` do
 *   sistema. Baixado que não roda é apagado.
 * - Uma vez por dia (`atualizar`), olha a última versão no GitHub oficial do
 *   yt-dlp. Se for mais nova, baixa o arquivo e a lista de SHA-256 da mesma
 *   versão e confere. Sem nenhum yt-dlp, baixa na hora e já usa.
 * - NUNCA troca o arquivo que está em uso (o Windows nem deixa, e uma música
 *   carregando quebraria): o novo espera do lado (`.novo`) e vira o oficial
 *   na próxima vez que o Freddy ligar.
 */

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { registro, textoDoErro } from "../../registro";

const log = registro("freddy.ytdlp");

export const REPOSITORIO = "https://github.com/yt-dlp/yt-dlp/releases";
export const SOMAS = "SHA2-256SUMS";
export const INTERVALO = 24 * 3600; // segundos entre uma olhada e outra
const PRAZO_MS = 60_000; // por chamada do yt-dlp
const PRAZO_DOWNLOAD_MS = 5 * 60_000;

/** O nome do arquivo deste sistema na página de downloads do yt-dlp. */
export function nomeDoArquivo(plataforma: string = process.platform, arq: string = process.arch): string {
  if (plataforma === "win32") return arq === "arm64" ? "yt-dlp_arm64.exe" : arq === "ia32" ? "yt-dlp_x86.exe" : "yt-dlp.exe";
  if (plataforma === "darwin") return "yt-dlp_macos";
  return arq === "arm64" ? "yt-dlp_linux_aarch64" : "yt-dlp_linux";
}

/** O pedaço do `fetch` que o atualizador usa (os testes passam um GitHub de mentira). */
export type Buscar = (url: string, opcoes?: { method?: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; url: string; arrayBuffer(): Promise<ArrayBuffer> }>;

export class YtdlpAusente extends Error {
  constructor() {
    super("o yt-dlp ainda não está pronto (baixando, ou sem internet pra baixar)");
  }
}

export class Ytdlp {
  readonly pasta: string;
  readonly arquivo: string; // o baixado
  readonly novo: string; // o baixado que espera o próximo ligar
  private readonly controle: string;
  /** O que está em uso (null: nenhum respondeu). */
  executavel: string | null = null;
  versao: string | null = null;
  private semRuntimes = false; // yt-dlp antigo: não conhece --js-runtimes

  constructor(
    pastaDoFreddy: string,
    private readonly outros: string[] = [process.env.FREDDY_YTDLP ?? "", "yt-dlp"].filter(Boolean),
    private readonly nome: string = nomeDoArquivo(),
  ) {
    this.pasta = join(pastaDoFreddy, "yt-dlp");
    this.arquivo = join(this.pasta, nome);
    this.novo = `${this.arquivo}.novo`;
    this.controle = join(this.pasta, "controle.json");
  }

  /** Escolhe qual yt-dlp usar. Devolve a versão (null se não tem nenhum). */
  async preparar(): Promise<string | null> {
    if (existsSync(this.novo)) {
      // Baixado da outra vez: agora que ninguém está usando, troca.
      try {
        renameSync(this.novo, this.arquivo);
      } catch (e) {
        log.aviso(`Não consegui trocar o yt-dlp pelo novo (${textoDoErro(e)}).`);
      }
    }
    for (const candidato of [this.arquivo, ...this.outros]) {
      const baixado = candidato === this.arquivo;
      if (baixado && !existsSync(candidato)) continue;
      try {
        if (baixado && process.platform !== "win32") chmodSync(candidato, 0o755);
        const versao = (await executar(candidato, ["--version"])).trim().split("\n").pop() ?? "";
        if (!/^\d{4}\.\d{2}\.\d{2}/.test(versao)) throw new Error("não respondeu a versão");
        this.executavel = candidato;
        this.versao = versao;
        log.info(`yt-dlp ${versao}${baixado ? " (atualizado)" : ""}`);
        return versao;
      } catch (e) {
        if (!baixado) continue;
        log.aviso(`O yt-dlp baixado não rodou (${textoDoErro(e)}); uso o que veio no app.`);
        rmSync(candidato, { force: true });
      }
    }
    log.aviso("Não achei nenhum yt-dlp: vou baixar o oficial.");
    return null;
  }

  /** Baixa o yt-dlp novo se tiver. Devolve a versão baixada, ou null se não baixou nada. */
  async atualizar(buscar: Buscar = fetch, agora: number = Date.now() / 1000): Promise<string | null> {
    const anterior = this.lerControle();
    const semNenhum = this.executavel === null;
    if (!semNenhum && typeof anterior.olhado_em === "number" && agora - anterior.olhado_em < INTERVALO) return null;
    try {
      const ultima = await ultimaVersao(buscar);
      if (!ultima || (!semNenhum && (ultima === this.versao || ultima === anterior.baixada))) {
        this.guardar({ ...anterior, olhado_em: agora });
        return null;
      }
      const base = `${REPOSITORIO}/download/${ultima}/`;
      const somas = (await baixar(buscar, base + SOMAS)).toString("utf-8");
      const esperado = somas
        .split("\n")
        .map((l) => l.trim().split(/\s+/))
        .find((p) => p.length === 2 && p[1] === this.nome)?.[0];
      if (!esperado) throw new Error("a lista de SHA-256 não tem o arquivo");
      const conteudo = await baixar(buscar, base + this.nome);
      if (createHash("sha256").update(conteudo).digest("hex") !== esperado.toLowerCase()) throw new Error("SHA-256 não confere");
      mkdirSync(this.pasta, { recursive: true });
      const temporario = `${this.arquivo}.${process.pid}.tmp`;
      writeFileSync(temporario, conteudo, { mode: 0o755 });
      // O que está em uso não se troca: espera do lado até o Freddy ligar de novo.
      const emUso = this.executavel === this.arquivo;
      renameSync(temporario, emUso ? this.novo : this.arquivo);
      this.guardar({ olhado_em: agora, baixada: ultima });
      if (semNenhum) {
        await this.preparar();
        if (this.executavel) log.info(`Baixei o yt-dlp ${ultima}.`);
      } else log.info(`Baixei o yt-dlp ${ultima} (vale na próxima vez que o Freddy ligar).`);
      return ultima;
    } catch (e) {
      // Sem internet, GitHub fora: tenta amanhã.
      log.info(`Não consegui atualizar o yt-dlp agora (${textoDoErro(e)}).`);
      this.guardar({ ...anterior, olhado_em: agora });
      return null;
    }
  }

  /** Ao ligar o Freddy: escolhe o yt-dlp e, em segundo plano, procura um mais novo (hoje e uma vez por dia). */
  async ligar(): Promise<void> {
    await this.preparar();
    const olhar = () => void this.atualizar().catch(() => {});
    olhar();
    setInterval(olhar, INTERVALO * 1000).unref();
  }

  /** Roda o yt-dlp e devolve o que ele escreveu. Erro dele vira Error com a mensagem dele. */
  async rodar(args: string[]): Promise<string> {
    if (!this.executavel) throw new YtdlpAusente();
    // O YouTube hoje exige rodar JavaScript pra liberar o áudio: o yt-dlp usa o
    // Node em que o Freddy já está rodando.
    const runtimes = this.semRuntimes ? [] : ["--js-runtimes", `node:${process.execPath}`];
    try {
      return await executar(this.executavel, [...runtimes, ...args]);
    } catch (e) {
      if (!runtimes.length || !/no such option: --js-runtimes/i.test(textoDoErro(e))) throw e;
      this.semRuntimes = true;
      return executar(this.executavel, args);
    }
  }

  private lerControle(): { olhado_em?: number; baixada?: string } {
    try {
      return JSON.parse(readFileSync(this.controle, "utf-8")) as { olhado_em?: number; baixada?: string };
    } catch {
      return {};
    }
  }

  private guardar(dados: object): void {
    try {
      mkdirSync(this.pasta, { recursive: true });
      writeFileSync(this.controle, JSON.stringify(dados), "utf-8");
    } catch {
      // sem conseguir anotar, só olha de novo na próxima
    }
  }
}

function executar(programa: string, args: string[]): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    execFile(programa, args, { timeout: PRAZO_MS, maxBuffer: 50_000_000, windowsHide: true, encoding: "utf-8" }, (erro, saida, erros) => {
      if (erro) rejeitar(new Error(erros.trim() || textoDoErro(erro)));
      else resolver(saida);
    });
  });
}

/** A última versão, pelo redirecionamento de /releases/latest → /releases/tag/<versão>. */
async function ultimaVersao(buscar: Buscar): Promise<string | null> {
  const r = await buscar(`${REPOSITORIO}/latest`, { method: "HEAD", signal: AbortSignal.timeout(PRAZO_MS) });
  const final = r.url.replace(/\/+$/, "");
  return final.includes("/tag/") ? final.slice(final.lastIndexOf("/tag/") + 5) : null;
}

async function baixar(buscar: Buscar, url: string): Promise<Buffer> {
  const r = await buscar(url, { signal: AbortSignal.timeout(PRAZO_DOWNLOAD_MS) });
  if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
  // Só vale o que veio do GitHub oficial (o download redireciona pro armazenamento dele).
  if (!/^https:\/\/([a-z0-9-]+\.)*(github\.com|githubusercontent\.com)\//.test(r.url)) throw new Error(`download de endereço estranho (${r.url})`);
  return Buffer.from(await r.arrayBuffer());
}
