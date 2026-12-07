/**
 * O caminho do som de verdade (FFmpeg → Mesa → saída), com um arquivo gerado na hora.
 *
 * Sem internet e sem caixa de som: o "link" é um .wav de tom puro, e a
 * SaidaMuda puxa os quadros 20x mais rápido que o normal.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { calar } from "../registro";
import { quadrosDoAssobio } from "./fontes/assobio";
import { comandoFfmpeg } from "./fontes/ffmpeg";
import { motivoEmPortugues, type FonteInfo } from "./fontes/youtube";
import { Mesa, aplicarGanho, pico } from "./mesa";
import { BYTES_POR_QUADRO, SILENCIO } from "./pcm";
import { ReprodutorMesa } from "./reprodutorMesa";
import { SaidaMuda } from "./saidas/muda";

calar();

const TEM_FFMPEG = spawnSync("ffmpeg", ["-version"]).status === 0;
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

function quadroDe(valor: number): Buffer {
  const q = Buffer.alloc(BYTES_POR_QUADRO);
  for (let i = 0; i < q.length; i += 2) q.writeInt16LE(valor, i);
  return q;
}

/** Uma fonte de mentira: entrega os quadros que tem e acaba. */
function fonteDe(quadros: Buffer[]) {
  const fila = [...quadros];
  return {
    fechada: false,
    lerQuadro: () => fila.shift() ?? null,
    get esgotada() {
      return fila.length === 0;
    },
    get segundosNoBuffer() {
      return fila.length / 50;
    },
    fechar() {
      this.fechada = true;
    },
  };
}

describe("Mesa", () => {
  it("sem fonte é silêncio", () => {
    expect(new Mesa().ler().equals(SILENCIO)).toBe(true);
  });

  it("lê sempre o tamanho pedido", () => {
    expect(new Mesa().ler(1000)).toHaveLength(1000);
    const mesa = new Mesa();
    mesa.ganho = 1;
    mesa.trocar(fonteDe([quadroDe(7), quadroDe(9)]));
    const pedaco = mesa.ler(BYTES_POR_QUADRO + 100);
    expect(pedaco).toHaveLength(BYTES_POR_QUADRO + 100);
    expect(pedaco.readInt16LE(BYTES_POR_QUADRO)).toBe(9);
    expect(mesa.ler(BYTES_POR_QUADRO - 100).readInt16LE(0)).toBe(9); // a sobra não se perde
  });

  it("ganho", () => {
    const quadro = quadroDe(10000);
    expect(aplicarGanho(quadro, 0.5).readInt16LE(0)).toBe(5000);
    expect(aplicarGanho(quadro, 1.0)).toBe(quadro);
    expect(aplicarGanho(quadro, 0.0).equals(SILENCIO)).toBe(true);
    expect(pico(quadro)).toBe(10000);
    expect(pico(quadroDe(-32768))).toBe(32767);
  });

  it("avisa o primeiro quadro e o fim, com a etiqueta da fonte", () => {
    const mesa = new Mesa();
    const avisos: unknown[] = [];
    mesa.aoPrimeiroQuadro = (e) => avisos.push(["primeiro", e]);
    mesa.aoEsgotar = (e, _f, quadros) => avisos.push(["fim", e, quadros]);
    mesa.trocar(fonteDe([quadroDe(1), quadroDe(1)]), 7);
    mesa.ler();
    mesa.ler();
    expect(avisos).toEqual([["primeiro", 7]]);
    expect(mesa.ler().equals(SILENCIO)).toBe(true);
    expect(avisos).toEqual([["primeiro", 7], ["fim", 7, 2]]);
    expect(mesa.diagnostico().musica).toBe("sem música");
  });

  it("pausada não anda e trocar fecha a fonte antiga", () => {
    const mesa = new Mesa();
    const fonte = fonteDe([quadroDe(1)]);
    mesa.trocar(fonte);
    mesa.pausada = true;
    expect(mesa.ler().equals(SILENCIO)).toBe(true);
    expect(mesa.quadrosTocados).toBe(0);
    expect(mesa.diagnostico().musica).toBe("pausada");
    mesa.trocar(null);
    expect(fonte.fechada).toBe(true);
  });

  it("com o Discord puxando, a caixa de som toca a cópia (um relógio só)", () => {
    const mesa = new Mesa();
    mesa.ganho = 1;
    mesa.trocar(fonteDe([quadroDe(100), quadroDe(200), quadroDe(300)]));
    mesa.entrarNoDiscord();
    expect(mesa.lerParaLocal().equals(SILENCIO)).toBe(true); // o Discord ainda não puxou
    expect(mesa.quadrosTocados).toBe(0); // e a caixa não fez a música andar
    expect(mesa.lerParaDiscord().readInt16LE(0)).toBe(100);
    expect(mesa.lerParaLocal().readInt16LE(0)).toBe(100);
    expect(mesa.diagnostico().nivelLocal).toBe(100);
    mesa.ouvirAqui = false;
    expect(mesa.lerParaDiscord().readInt16LE(0)).toBe(200);
    expect(mesa.lerParaLocal().equals(SILENCIO)).toBe(true);
    expect(mesa.diagnostico().mudoLocal).toBe(true);
    mesa.sairDoDiscord();
    expect(mesa.lerParaLocal().readInt16LE(0)).toBe(300);
  });

  it("o assobio toca no lugar da música", () => {
    const mesa = new Mesa();
    mesa.trocar(fonteDe([quadroDe(1)]));
    const segundos = mesa.assobiar();
    expect(segundos).toBeGreaterThan(2);
    expect(segundos).toBeLessThan(4);
    expect(mesa.diagnostico().musica).toBe("assobiando");
    let maior = 0;
    while (mesa.assobiando) maior = Math.max(maior, pico(mesa.ler()));
    expect(maior).toBeGreaterThan(8000);
    expect(maior).toBeLessThan(12000); // VOLUME 0,35
    expect(mesa.quadrosTocados).toBe(0); // a música esperou
    expect(quadrosDoAssobio().every((q) => q.length === BYTES_POR_QUADRO)).toBe(true);
  });
});

describe("comando do FFmpeg", () => {
  it("link da internet leva reconexão e os cabeçalhos; arquivo não", () => {
    const cmd = comandoFfmpeg("https://x/audio", { "User-Agent": "Freddy", Accept: "*/*" }, 12.5);
    expect(cmd.slice(0, 5)).toEqual(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error"]);
    expect(cmd).toContain("-reconnect");
    expect(cmd[cmd.indexOf("-headers") + 1]).toBe("User-Agent: Freddy\r\nAccept: */*\r\n");
    expect(cmd[cmd.indexOf("-ss") + 1]).toBe("12.50");
    expect(cmd.slice(-8)).toEqual(["-vn", "-f", "s16le", "-ar", "48000", "-ac", "2", "pipe:1"]);
    const local = comandoFfmpeg("/tmp/a.wav");
    expect(local).not.toContain("-reconnect");
    expect(local).not.toContain("-ss");
  });
});

describe("motivos", () => {
  it("erros do YouTube em português", () => {
    expect(motivoEmPortugues("ERROR: [youtube] abc: Private video. Sign in")).toBe("o vídeo é privado");
    expect(motivoEmPortugues(new Error("Sign in to confirm your age"))).toContain("idade");
    expect(motivoEmPortugues("ERROR: [youtube] x: This video is unavailable")).toBe("o vídeo não existe mais (ou foi removido)");
    expect(motivoEmPortugues("qualquer coisa")).toBe("não consegui abrir o vídeo");
  });
});

type Aviso = [nome: string, ...resto: unknown[]];

class Ouvinte {
  avisos: Aviso[] = [];
  tocando = () => void this.avisos.push(["tocando"]);
  pausado = () => void this.avisos.push(["pausado"]);
  fim = () => void this.avisos.push(["fim"]);
  erro = (motivo: string) => void this.avisos.push(["erro", motivo]);
  titulo = (titulo: string) => void this.avisos.push(["titulo", titulo]);

  async esperar(nome: string, prazo = 10_000): Promise<Aviso> {
    const limite = Date.now() + prazo;
    while (Date.now() < limite) {
      const a = this.avisos.find((x) => x[0] === nome);
      if (a) return a;
      await dormir(10);
    }
    throw new Error(`não chegou '${nome}': ${JSON.stringify(this.avisos)}`);
  }

  nomes = () => this.avisos.map((a) => a[0]);
}

describe.skipIf(!TEM_FFMPEG)("ReprodutorMesa", () => {
  let pasta: string;
  let ouvinte: Ouvinte;
  const abertos: ReprodutorMesa[] = [];

  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), "freddy-som-"));
    ouvinte = new Ouvinte();
  });
  afterEach(async () => {
    for (const r of abertos.splice(0)) await r.fechar();
    rmSync(pasta, { recursive: true, force: true });
  });

  function gerarTom(segundos: number): string {
    const arquivo = join(pasta, `tom-${segundos}.wav`);
    execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=440:duration=${segundos}`, arquivo]);
    return arquivo;
  }

  function novo(duracaoDeclarada = 0, ffmpeg?: string, liberaEm?: number): ReprodutorMesa {
    const r = new ReprodutorMesa({
      abrirSaida: async (mesa) => {
        const saida = new SaidaMuda(mesa, 20);
        await saida.comecar();
        return saida;
      },
      resolver: async (link): Promise<FonteInfo> => {
        if (link === "quebrado") throw new Error("ERROR: Video unavailable");
        return { titulo: `Tom ${basename(link, ".wav")}`, url: link, duracao: duracaoDeclarada, cabecalhos: {}, ...(liberaEm ? { liberaEm } : {}) };
      },
      agendar: (f) => void setImmediate(f),
      ...(ffmpeg ? { ffmpeg } : {}),
    });
    r.ouvir(ouvinte);
    abertos.push(r);
    return r;
  }

  it("toca até o fim", async () => {
    const r = novo();
    r.carregar(gerarTom(2));
    expect(await ouvinte.esperar("titulo")).toEqual(["titulo", "Tom tom-2"]);
    await ouvinte.esperar("tocando");
    await ouvinte.esperar("fim");
    expect(ouvinte.nomes()).not.toContain("erro");
    expect(Math.abs(r.posicao() - 2)).toBeLessThanOrEqual(0.1);
  });

  it("o som que sai é o tom, no volume pedido", async () => {
    const r = novo();
    r.definirVolume(100);
    let maior = 0;
    const ler = r.mesa.lerParaLocal.bind(r.mesa);
    r.mesa.lerParaLocal = (n) => {
      const q = ler(n);
      maior = Math.max(maior, pico(q));
      return q;
    };
    r.carregar(gerarTom(1));
    await ouvinte.esperar("fim");
    expect(maior).toBeGreaterThan(2500); // o tom do FFmpeg sai a 1/8 do máximo (menos um pouco ao virar estéreo)
    expect(maior).toBeLessThan(4200);
  });

  it("link quebrado vira erro em português", async () => {
    novo().carregar("quebrado");
    expect(await ouvinte.esperar("erro")).toEqual(["erro", "o vídeo não existe mais (ou foi removido)"]);
  });

  it("acabar cedo demais é falha", async () => {
    // O YouTube disse 3 minutos e só veio 1 segundo: o áudio foi recusado.
    novo(180).carregar(gerarTom(1));
    expect(await ouvinte.esperar("erro")).toEqual(["erro", "o YouTube recusou o áudio"]);
  });

  it("sem o FFmpeg, avisa que falta instalar", async () => {
    novo(0, join(pasta, "ffmpeg-que-nao-existe")).carregar(gerarTom(1));
    expect(await ouvinte.esperar("erro")).toEqual(["erro", "o FFmpeg não está instalado"]);
  });

  it("vídeo com anúncio: espera o YouTube liberar o áudio antes de abrir", async () => {
    // Antes da hora o YouTube responde 403 e a música "falhava" à toa.
    const r = novo(0, undefined, Date.now() / 1000 + 0.6);
    const pediu = Date.now();
    r.carregar(gerarTom(1));
    await ouvinte.esperar("titulo"); // o nome aparece já
    await dormir(300);
    expect(r.mesa.diagnostico().musica).toBe("sem música"); // o FFmpeg ainda nem abriu
    await ouvinte.esperar("tocando");
    expect(Date.now() - pediu).toBeGreaterThanOrEqual(850);
    await ouvinte.esperar("fim");
  });

  it("pular durante essa espera não toca a música pulada", async () => {
    const r = novo(0, undefined, Date.now() / 1000 + 0.5);
    r.carregar(gerarTom(1));
    await ouvinte.esperar("titulo");
    r.parar();
    await dormir(1200);
    expect(ouvinte.nomes()).toEqual(["titulo"]);
    expect(r.mesa.diagnostico().musica).toBe("sem música");
  });

  it("pausa segura o relógio", async () => {
    const r = novo();
    r.carregar(gerarTom(30));
    await ouvinte.esperar("tocando");
    r.pausar();
    await dormir(100);
    const antes = r.posicao();
    await dormir(300);
    expect(r.posicao()).toBe(antes);
    r.tocar();
    await dormir(300);
    expect(r.posicao()).toBeGreaterThan(antes);
  });

  it("buscar pula pro ponto", async () => {
    const r = novo(30);
    r.carregar(gerarTom(30));
    await ouvinte.esperar("tocando");
    r.buscar(20);
    expect(r.posicao()).toBeGreaterThanOrEqual(20);
    await ouvinte.esperar("fim", 15_000);
    expect(ouvinte.nomes()).not.toContain("erro");
    expect(ouvinte.nomes().filter((n) => n === "tocando")).toHaveLength(1); // é a mesma música
  });

  it("parar cala e ignora avisos velhos", async () => {
    const r = novo();
    r.carregar(gerarTom(1));
    r.parar();
    await dormir(1000);
    expect(ouvinte.nomes().filter((n) => n === "fim" || n === "tocando")).toEqual([]);
    expect(r.mesa.ler().equals(SILENCIO)).toBe(true);
  });

  it("pular enquanto carrega toca só a última", async () => {
    const r = novo();
    r.carregar(gerarTom(30));
    r.carregar(gerarTom(1));
    await ouvinte.esperar("fim");
    expect(ouvinte.avisos.filter((a) => a[0] === "titulo")).toEqual([["titulo", "Tom tom-1"]]);
  });
});
