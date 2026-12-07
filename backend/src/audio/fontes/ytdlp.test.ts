/**
 * O yt-dlp que se atualiza sozinho: escolher o baixado, conferir o SHA-256,
 * não mexer no que está em uso, voltar se quebrar.
 *
 * Sem internet: o "yt-dlp" é um script que só responde a versão, e o GitHub é de mentira.
 */

import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { calar } from "../../registro";
import { YoutubeDoYtdlp, NadaEncontrado, resolverYoutube } from "./youtube";
import { REPOSITORIO, SOMAS, Ytdlp, YtdlpAusente, nomeDoArquivo, type Buscar } from "./ytdlp";

calar();

const NOME = "yt-dlp_linux";
const NO_WINDOWS = process.platform === "win32"; // lá não dá pra fingir um .exe com um script

/** Um "yt-dlp" de mentira: responde a versão; com outros argumentos, o que `resto` mandar. */
const falso = (versao: string, resto = "exit 0") => Buffer.from(`#!/bin/sh\nif [ "$1" = "--version" ]; then echo ${versao}; exit 0; fi\n${resto}\n`);

class GithubFalso {
  pedidos: string[] = [];
  soma: string;

  constructor(
    readonly ultima: string,
    readonly conteudo: Buffer,
    soma?: string,
  ) {
    this.soma = soma ?? createHash("sha256").update(conteudo).digest("hex");
  }

  buscar: Buscar = async (url) => {
    this.pedidos.push(url);
    const resposta = (corpo: Buffer, final = url) => ({ ok: true, status: 200, url: final, arrayBuffer: async () => new Uint8Array(corpo).buffer });
    if (url.endsWith("/latest")) return resposta(Buffer.alloc(0), `${REPOSITORIO}/tag/${this.ultima}`);
    if (url.endsWith(`/${SOMAS}`)) return resposta(Buffer.from(`abc123  yt-dlp\n${this.soma}  ${NOME}\nabc456  ${NOME}.zip\n`));
    if (url.endsWith(`/${NOME}`)) return resposta(this.conteudo, "https://release-assets.githubusercontent.com/algum/arquivo");
    throw new Error(`não esperava ${url}`);
  };
}

let pasta: string;
let doApp: string;

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), "freddy-ytdlp-"));
  doApp = join(pasta, "do-app");
  writeFileSync(doApp, falso("2025.01.01"), { mode: 0o755 });
});
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

const novo = (outros = [doApp]) => new Ytdlp(pasta, outros, NOME);
const baixado = () => join(pasta, "yt-dlp", NOME);

describe("nome do arquivo", () => {
  it("um por sistema", () => {
    expect(nomeDoArquivo("win32", "x64")).toBe("yt-dlp.exe");
    expect(nomeDoArquivo("linux", "x64")).toBe("yt-dlp_linux");
    expect(nomeDoArquivo("linux", "arm64")).toBe("yt-dlp_linux_aarch64");
    expect(nomeDoArquivo("darwin", "arm64")).toBe("yt-dlp_macos");
  });
});

describe.skipIf(NO_WINDOWS)("preparar", () => {
  it("sem nada baixado usa o que veio", async () => {
    const y = novo();
    expect(await y.preparar()).toBe("2025.01.01");
    expect(y.executavel).toBe(doApp);
  });

  it("usa o baixado", async () => {
    mkdirSync(join(pasta, "yt-dlp"));
    writeFileSync(baixado(), falso("2099.01.01")); // sem permissão de rodar: o Freddy dá
    const y = novo();
    expect(await y.preparar()).toBe("2099.01.01");
    expect(y.executavel).toBe(baixado());
  });

  it("baixado quebrado volta pro que veio e apaga", async () => {
    mkdirSync(join(pasta, "yt-dlp"));
    writeFileSync(baixado(), "isso nao e um programa");
    expect(await novo().preparar()).toBe("2025.01.01");
    expect(existsSync(baixado())).toBe(false);
  });

  it("sem nenhum, fica sem (e diz isso a quem pedir música)", async () => {
    const y = novo([join(pasta, "nao-existe")]);
    expect(await y.preparar()).toBeNull();
    await expect(y.rodar(["x"])).rejects.toBeInstanceOf(YtdlpAusente);
  });
});

describe.skipIf(NO_WINDOWS)("atualizar", () => {
  it("baixa, confere e guarda; vale no próximo ligar", async () => {
    const github = new GithubFalso("2099.01.01", falso("2099.01.01"));
    const y = novo();
    await y.preparar();
    expect(await y.atualizar(github.buscar, 1000)).toBe("2099.01.01");
    expect(github.pedidos.every((u) => u.startsWith(REPOSITORIO))).toBe(true);
    expect(y.versao).toBe("2025.01.01"); // este Freddy segue com o que estava usando
    const depois = novo();
    expect(await depois.preparar()).toBe("2099.01.01");
    expect(depois.executavel).toBe(baixado());
  });

  it("não mexe no que está em uso", async () => {
    // O bug de 06/12/2026: trocar o yt-dlp com o Freddy ligado parava a música.
    mkdirSync(join(pasta, "yt-dlp"));
    writeFileSync(baixado(), falso("2026.01.01"));
    const y = novo();
    await y.preparar();
    await y.atualizar(new GithubFalso("2099.01.01", falso("2099.01.01")).buscar, 1000);
    expect(readFileSync(baixado()).equals(falso("2026.01.01"))).toBe(true);
    expect(existsSync(y.novo)).toBe(true);
    expect(await novo().preparar()).toBe("2099.01.01"); // ao ligar de novo, o novo entra
    expect(existsSync(y.novo)).toBe(false);
  });

  it("sem nenhum yt-dlp, baixa e já usa (mesmo tendo olhado hoje)", async () => {
    const y = novo([]);
    await y.preparar();
    mkdirSync(join(pasta, "yt-dlp"), { recursive: true });
    writeFileSync(join(pasta, "yt-dlp", "controle.json"), JSON.stringify({ olhado_em: 999 }));
    expect(await y.atualizar(new GithubFalso("2099.01.01", falso("2099.01.01")).buscar, 1000)).toBe("2099.01.01");
    expect(y.versao).toBe("2099.01.01");
    expect(y.executavel).toBe(baixado());
  });

  it("SHA errado não troca", async () => {
    const y = novo();
    await y.preparar();
    expect(await y.atualizar(new GithubFalso("2099.01.01", falso("2099.01.01"), "0".repeat(64)).buscar, 1000)).toBeNull();
    expect(existsSync(baixado())).toBe(false);
    expect(existsSync(y.novo)).toBe(false);
  });

  it("download que não veio do GitHub não vale", async () => {
    const github = new GithubFalso("2099.01.01", falso("2099.01.01"));
    const y = novo();
    await y.preparar();
    const desviado: Buscar = async (url, o) => ({ ...(await github.buscar(url, o)), ...(url.endsWith(`/${NOME}`) ? { url: "https://github.com.site-estranho.example/x" } : {}) });
    expect(await y.atualizar(desviado, 1000)).toBeNull();
    expect(existsSync(baixado())).toBe(false);
  });

  it("mesma versão não baixa", async () => {
    const github = new GithubFalso("2025.01.01", Buffer.alloc(0));
    const y = novo();
    await y.preparar();
    expect(await y.atualizar(github.buscar, 1000)).toBeNull();
    expect(github.pedidos).toHaveLength(1);
  });

  it("uma olhada por dia", async () => {
    const github = new GithubFalso("2025.01.01", Buffer.alloc(0));
    const y = novo();
    await y.preparar();
    await y.atualizar(github.buscar, 1000);
    await y.atualizar(github.buscar, 1000 + 3600);
    expect(github.pedidos).toHaveLength(1);
    await y.atualizar(github.buscar, 1000 + 25 * 3600);
    expect(github.pedidos).toHaveLength(2);
  });

  it("sem internet não quebra", async () => {
    const y = novo();
    await y.preparar();
    const semInternet: Buscar = async () => {
      throw new Error("sem rede");
    };
    expect(await y.atualizar(semInternet, 1000)).toBeNull();
    expect(JSON.parse(readFileSync(join(pasta, "yt-dlp", "controle.json"), "utf-8")).olhado_em).toBe(1000);
  });
});

describe.skipIf(NO_WINDOWS)("o YouTube pelo yt-dlp", () => {
  const com = async (resto: string) => {
    writeFileSync(doApp, falso("2025.01.01", resto));
    chmodSync(doApp, 0o755);
    const y = novo();
    await y.preparar();
    return y;
  };
  const VIDEO = `{"id": "abc12345678", "title": "Greenpath", "duration": 217, "url": "https://audio.example/a", "http_headers": {"User-Agent": "x"}}`;

  it("link vira o áudio pra tocar", async () => {
    const y = await com(`echo '${VIDEO}'`);
    expect(await resolverYoutube(y, "https://youtu.be/abc12345678")).toEqual({ titulo: "Greenpath", url: "https://audio.example/a", duracao: 217, cabecalhos: { "User-Agent": "x" } });
    expect(await new YoutubeDoYtdlp(y).info("https://youtu.be/abc12345678")).toEqual({ titulo: "Greenpath", link: "https://youtu.be/abc12345678", duracaoSegundos: 217 });
  });

  it("busca devolve o link que não expira; o texto vai como um argumento só", async () => {
    const y = await com(`for a; do ultimo="$a"; done\n[ "$ultimo" = "ytsearch1:hollow knight; rm -rf /" ] && echo '${VIDEO}'`);
    expect(await new YoutubeDoYtdlp(y).buscar("hollow knight; rm -rf /")).toEqual({ titulo: "Greenpath", link: "https://www.youtube.com/watch?v=abc12345678", duracaoSegundos: 217 });
  });

  it("busca sem resultado", async () => {
    await expect(new YoutubeDoYtdlp(await com("exit 0")).buscar("zzz")).rejects.toBeInstanceOf(NadaEncontrado);
  });

  it("o erro do yt-dlp chega com a mensagem dele", async () => {
    const y = await com(`echo "ERROR: [youtube] x: Private video" >&2; exit 1`);
    await expect(resolverYoutube(y, "https://youtu.be/x")).rejects.toThrow("Private video");
  });

  it("yt-dlp antigo, que não conhece --js-runtimes, funciona do mesmo jeito", async () => {
    const y = await com(`if [ "$1" = "--js-runtimes" ]; then echo "yt-dlp: error: no such option: --js-runtimes" >&2; exit 2; fi\necho '${VIDEO}'`);
    expect((await resolverYoutube(y, "https://youtu.be/x")).titulo).toBe("Greenpath");
  });

  it("vídeo com anúncio traz a hora em que o áudio libera", async () => {
    const y = await com(`echo '${VIDEO.replace("}}", '}, "available_at": 1796644538}')}'`);
    expect((await resolverYoutube(y, "https://youtu.be/x")).liberaEm).toBe(1796644538);
  });
});
