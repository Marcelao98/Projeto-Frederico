/** O bot sem o Discord de verdade: o som da call, o player e o que o painel vê. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ErroDoBot } from "../../api/bot";
import { quadrosDoAssobio } from "../../audio/fontes/assobio";
import { Mesa } from "../../audio/mesa";
import { BYTES_POR_QUADRO, SILENCIO } from "../../audio/pcm";
import { ReprodutorFalso } from "../../audio/reprodutorFalso";
import { SaidaDiscord } from "../../audio/saidas/discord";
import type { Conversa } from "../../conversa/cerebro";
import { Segredos } from "../../dados/segredos";
import { calar } from "../../registro";
import { Motor } from "../../salas/motor";
import { BotDoFreddy, PERMISSOES_DO_CONVITE, linkDeConvite, querTocar } from "./bot";
import type { Voz } from "./voz";

calar();

const m = (n: number) => ({ titulo: `Música ${n}`, link: `https://www.youtube.com/watch?v=v${n}` });
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

function tom(valor: number): Buffer {
  const q = Buffer.alloc(BYTES_POR_QUADRO);
  for (let i = 0; i < q.length; i += 2) q.writeInt16LE(valor, i);
  return q;
}

function fonteDe(quadros: Buffer[], segundosNoBuffer = 1) {
  return { esgotada: false, segundosNoBuffer, lerQuadro: () => quadros.shift() ?? null, fechar() {} };
}

class ComMesa extends ReprodutorFalso {
  mesa = new Mesa();
}

class VozFalsa implements Voz {
  canalId = "111";
  servidorId = "222";
  saida: SaidaDiscord | null = null;
  saiu = false;
  conectada = () => !this.saiu;
  tocando = () => this.saida !== null;
  tocar(saida: SaidaDiscord) {
    this.saida = saida;
  }
  parar() {
    this.saida = null;
  }
  async sair() {
    this.saiu = true;
    this.saida = null;
  }
  dave = () => null;
}

let pasta: string;
beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), "freddy-bot-"));
});
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

const semConversa = null as unknown as Conversa;
function novoBot(reprodutor: ReprodutorFalso = new ComMesa()) {
  const motor = new Motor(reprodutor);
  return { motor, reprodutor, bot: new BotDoFreddy(motor, reprodutor, semConversa, new Segredos(join(pasta, "d.json"))) };
}

describe("quem pede pra tocar", () => {
  it("só pedido de tocar entra na call", () => {
    expect(querTocar("toca triste")).toBe(true);
    expect(querTocar("toca https://youtu.be/x")).toBe(true);
    expect(querTocar("toca a playlist sessão 12")).toBe(true);
    expect(querTocar("fila")).toBe(false);
    expect(querTocar("pula")).toBe(false);
    expect(querTocar("toca")).toBe(false);
  });

  it("convite com as permissões", () => {
    const url = linkDeConvite("123");
    expect(url).toContain("client_id=123");
    expect(url).toContain(`permissions=${PERMISSOES_DO_CONVITE}`);
    expect(PERMISSOES_DO_CONVITE).toBe(3214336);
  });
});

describe("o som da call", () => {
  it("o Discord puxa e a caixa toca a cópia", () => {
    const mesa = new Mesa();
    mesa.ganho = 1;
    mesa.trocar(fonteDe([tom(100), tom(200)]));
    const saida = new SaidaDiscord(mesa);
    mesa.entrarNoDiscord();
    expect(saida.ler().equals(tom(100))).toBe(true);
    expect(mesa.lerParaLocal().equals(tom(100))).toBe(true); // a cópia, não o próximo quadro
    expect(saida.ler().equals(tom(200))).toBe(true);
    expect(mesa.lerParaLocal().equals(tom(200))).toBe(true);
    expect(mesa.lerParaLocal().equals(SILENCIO)).toBe(true); // o Discord ainda não puxou
  });

  it("sem ouvir aqui a caixa fica muda", () => {
    const mesa = new Mesa();
    mesa.entrarNoDiscord();
    mesa.ouvirAqui = false;
    new SaidaDiscord(mesa).ler();
    expect(mesa.lerParaLocal().equals(SILENCIO)).toBe(true);
  });

  it("player parado não tira a Mesa do Discord", () => {
    const mesa = new Mesa();
    mesa.entrarNoDiscord();
    new SaidaDiscord(mesa).fechar(); // o bot parou o player (a música parou)
    expect(mesa.noDiscord).toBe(true);
    mesa.sairDoDiscord(); // saiu da call
    expect(mesa.noDiscord).toBe(false);
  });

  it("quadro sempre do tamanho do Discord", () => {
    expect(new SaidaDiscord(new Mesa()).ler()).toHaveLength(3840);
  });

  it("medidor conta o que foi pra call", () => {
    const mesa = new Mesa();
    mesa.ganho = 1;
    mesa.assobiar();
    const saida = new SaidaDiscord(mesa);
    for (let i = 0; i < 10; i++) saida.ler();
    const med = saida.medidor();
    expect([med.quadros, med.quadrosPorSegundo]).toEqual([10, 10]);
    expect(med.comSomPorSegundo).toBeGreaterThan(0);
    expect(med.nivel).toBeGreaterThan(1000);
  });

  it("o assobio toca no lugar da música e depois ela volta", () => {
    const mesa = new Mesa();
    mesa.ganho = 1;
    mesa.trocar(fonteDe([tom(100), tom(100), tom(100)]));
    expect(mesa.assobiar()).toBeGreaterThan(1);
    expect(mesa.diagnostico().musica).toBe("assobiando");
    for (const quadro of quadrosDoAssobio()) expect(mesa.ler().equals(quadro)).toBe(true);
    expect(mesa.ler().equals(tom(100))).toBe(true); // a música segue de onde estava
    expect(mesa.diagnostico().musica).toBe("tocando");
  });

  it("diagnóstico avisa engasgo", () => {
    const mesa = new Mesa();
    mesa.trocar(fonteDe([], 0));
    expect(mesa.diagnostico().musica).toBe("carregando");
    mesa.quadrosTocados = 10;
    expect(mesa.diagnostico().musica).toBe("engasgou");
    mesa.entrarNoDiscord();
    mesa.ouvirAqui = false;
    expect(mesa.diagnostico().mudoLocal).toBe(true);
  });

  it("vira Opus de verdade: pacote pequeno, e silêncio menor ainda", () => {
    const mesa = new Mesa();
    mesa.ganho = 1;
    mesa.assobiar();
    const saida = new SaidaDiscord(mesa);
    const pacotes = Array.from({ length: 30 }, () => saida.lerOpus());
    expect(Math.max(...pacotes.map((p) => p.length))).toBeLessThan(1300); // um quadro cru tem 3840
    expect(Math.max(...pacotes.map((p) => p.length))).toBeGreaterThan(40);
    const calada = new SaidaDiscord(new Mesa());
    expect(calada.lerOpus().length).toBeLessThan(20);
    saida.fechar();
    calada.fechar();
  });

  it("o player do Discord puxa 50 quadros por segundo, e parar fecha o fluxo", async () => {
    const lib = await import("@discordjs/voice");
    const mesa = new Mesa();
    mesa.ganho = 1;
    mesa.entrarNoDiscord();
    mesa.assobiar();
    const saida = new SaidaDiscord(mesa);
    const player = lib.createAudioPlayer({ behaviors: { noSubscriber: lib.NoSubscriberBehavior.Play } });
    player.play(lib.createAudioResource(saida.fluxoOpus(), { inputType: lib.StreamType.Opus }));
    await dormir(1000);
    expect(player.state.status).toBe(lib.AudioPlayerStatus.Playing);
    const med = saida.medidor();
    expect(med.quadrosPorSegundo).toBeGreaterThanOrEqual(45);
    expect(med.quadrosPorSegundo).toBeLessThanOrEqual(55);
    expect(med.comSomPorSegundo).toBeGreaterThan(10);
    player.stop(true);
    const parou = saida.quadros;
    await dormir(200);
    expect(saida.quadros - parou).toBeLessThanOrEqual(2); // ninguém mais puxa a Mesa
    expect(player.state.status).toBe(lib.AudioPlayerStatus.Idle);
  });
});

describe("o bot sem conectar", () => {
  it("estado desligado", () => {
    const e = novoBot(new ReprodutorFalso()).bot.estado();
    expect([e.situacao, e.configurado, e.servidores, e.podeTocar, e.canal, e.transmissao]).toEqual(["desligado", false, [], false, null, null]);
  });

  it("entrar sem conectar", async () => {
    await expect(novoBot().bot.entrar("1")).rejects.toThrow(ErroDoBot);
    await expect(novoBot().bot.entrar("1")).rejects.toThrow("não está conectado");
  });

  it("'só na call' fica guardado", () => {
    const { bot } = novoBot();
    expect(bot.mesa!.ouvirAqui).toBe(true);
    let avisou = 0;
    bot.aoMudar = () => void avisou++;
    bot.definirOuvirAqui(false);
    expect(avisou).toBe(1);
    const deNovo = novoBot().bot;
    expect(deNovo.mesa!.ouvirAqui).toBe(false);
    expect(deNovo.estado().ouvirAqui).toBe(false);
  });

  it("assobio pede call e o diagnóstico responde", async () => {
    const { bot } = novoBot();
    await expect(bot.assobiar()).rejects.toThrow("nenhuma call");
    const d = bot.diagnostico();
    expect([d.bot, d.canal, d.transmissao]).toEqual(["desligado", null, null]);
    expect(d.mesa!.musica).toBe("sem música");
    expect(d.motor).toEqual({ situacao: "parado", titulo: null });
    await expect(novoBot(new ReprodutorFalso()).bot.assobiar()).rejects.toThrow("--sem-som");
  });

  it("toca na call só quando tem som, como o Kenku", async () => {
    const { bot, motor } = novoBot();
    const voz = new VozFalsa();
    bot.voz = voz;
    bot.atualizarPlayer();
    expect(voz.tocando()).toBe(false); // parado: nada de silêncio na call
    await motor.executar({ tipo: "adicionar", musicas: [m(1)] });
    expect(voz.saida).toBeInstanceOf(SaidaDiscord);
    const primeira = voz.saida;
    expect(bot.estado().transmissao).toMatchObject({ conectado: true, tocando: true, dave: null, quadros: 0 });
    await motor.executar({ tipo: "parar" });
    expect(voz.tocando()).toBe(false);
    await motor.executar({ tipo: "adicionar", musicas: [m(2)] });
    expect(voz.saida).not.toBe(primeira); // recurso novo a cada play
    await motor.executar({ tipo: "parar" });
  });

  it("assobia pela call com o PC mudo, e depois volta como estava", async () => {
    const { bot } = novoBot();
    const voz = new VozFalsa();
    bot.voz = voz;
    const mesa = bot.mesa!;
    mesa.entrarNoDiscord();
    const assobiando = bot.assobiar();
    expect(mesa.ouvirAqui).toBe(false);
    expect(voz.tocando()).toBe(true);
    while (mesa.assobiando) voz.saida!.ler(); // o Discord puxa o assobio todo
    await assobiando;
    expect(mesa.ouvirAqui).toBe(true);
    expect(voz.tocando()).toBe(false); // sem música: o player para
  }, 10_000);

  it("sair da call devolve a Mesa pra caixa de som", async () => {
    const { bot } = novoBot();
    const voz = new VozFalsa();
    bot.voz = voz;
    bot.mesa!.entrarNoDiscord();
    await bot.sair();
    expect(voz.saiu).toBe(true);
    expect(bot.mesa!.noDiscord).toBe(false);
    expect(bot.voz).toBeNull();
  });
});
