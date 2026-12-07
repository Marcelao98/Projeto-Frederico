/**
 * A call: a conexão de voz do Discord e o player, atrás de uma interface
 * pequena (os testes usam uma voz de mentira).
 *
 * A biblioteca de voz (@discordjs/voice) só é carregada quando o bot entra
 * numa call: ela traz peças compiladas (a criptografia DAVE) e, se alguma não
 * carregar neste computador, o resto do Freddy continua funcionando.
 */

import type { AudioPlayer, VoiceConnection } from "@discordjs/voice";
import type { StageChannel, VoiceChannel } from "discord.js";
import type { SaidaDiscord } from "../../audio/saidas/discord";
import { registro, textoDoErro } from "../../registro";

const log = registro("freddy.bot");

export interface Dave {
  versao: number | null;
  pronta: boolean;
  criptografando: boolean;
  modo: string | null;
}

export interface Voz {
  readonly canalId: string;
  readonly servidorId: string;
  conectada(): boolean;
  tocando(): boolean;
  /** Dá play com uma saída nova (Kenku: audioPlayer.play(recurso novo)). */
  tocar(saida: SaidaDiscord): void;
  parar(): void;
  sair(): Promise<void>;
  /** A criptografia de ponta a ponta da call: se o som sai cifrado do jeito que o Discord espera. */
  dave(): Dave | null;
}

export type CanalDeVoz = VoiceChannel | StageChannel;

/** O Discord não deixou entrar (a mensagem vai pro painel). */
export class NaoEntrou extends Error {}

const PRAZO_PRA_ENTRAR_MS = 20_000;
const PRAZO_PRA_VOLTAR_MS = 5_000;

export class VozDoDiscord implements Voz {
  private fechada = false;

  private constructor(
    private readonly lib: typeof import("@discordjs/voice"),
    private readonly conexao: VoiceConnection,
    private readonly player: AudioPlayer,
    readonly canalId: string,
    readonly servidorId: string,
  ) {}

  /**
   * Entra no canal (ou muda de canal, se já está numa call do mesmo servidor).
   * `aoCair`: tiraram o bot da call, ou a conexão caiu sem volta.
   */
  static async entrar(canal: CanalDeVoz, aoCair: (voz: Voz) => void): Promise<VozDoDiscord> {
    const lib = await import("@discordjs/voice");
    const conexao = lib.joinVoiceChannel({
      channelId: canal.id,
      guildId: canal.guild.id,
      adapterCreator: canal.guild.voiceAdapterCreator,
      selfDeaf: true,
    });
    try {
      await lib.entersState(conexao, lib.VoiceConnectionStatus.Ready, PRAZO_PRA_ENTRAR_MS);
    } catch (e) {
      conexao.destroy();
      throw new NaoEntrou(/abort/i.test(textoDoErro(e)) ? "o Discord não deixou entrar na call (demorou demais)" : `não consegui entrar na call (${textoDoErro(e)})`);
    }
    // Sem ninguém inscrito o player continuaria "tocando" pro nada: aqui sempre tem a conexão.
    const player = lib.createAudioPlayer({ behaviors: { noSubscriber: lib.NoSubscriberBehavior.Play } });
    player.on("error", (e) => log.erro(`O player do Discord parou: ${textoDoErro(e)}`));
    conexao.subscribe(player);
    const voz = new VozDoDiscord(lib, conexao, player, canal.id, canal.guild.id);
    conexao.on("error", (e) => log.aviso(`Erro na conexão de voz: ${textoDoErro(e)}`));
    conexao.on(lib.VoiceConnectionStatus.Disconnected, () => {
      // Pode ser só o Discord trocando de servidor de voz: espera um pouco antes de desistir.
      const voltando = [lib.VoiceConnectionStatus.Signalling, lib.VoiceConnectionStatus.Connecting].map((s) => lib.entersState(conexao, s, PRAZO_PRA_VOLTAR_MS));
      Promise.race(voltando).catch(() => {
        if (voz.fechada) return;
        aoCair(voz);
        void voz.sair();
      });
    });
    return voz;
  }

  conectada(): boolean {
    return !this.fechada && this.conexao.state.status === this.lib.VoiceConnectionStatus.Ready;
  }

  tocando(): boolean {
    return this.player.state.status !== this.lib.AudioPlayerStatus.Idle;
  }

  tocar(saida: SaidaDiscord): void {
    this.player.play(this.lib.createAudioResource(saida.fluxoOpus(), { inputType: this.lib.StreamType.Opus }));
  }

  parar(): void {
    this.player.stop(true);
  }

  async sair(): Promise<void> {
    if (this.fechada) return;
    this.fechada = true;
    this.player.stop(true);
    if (this.conexao.state.status !== this.lib.VoiceConnectionStatus.Destroyed) this.conexao.destroy();
  }

  dave(): Dave | null {
    // Por dentro da biblioteca: se mudar de lugar numa versão nova, só some do diagnóstico.
    const estado = this.conexao.state as { networking?: { state?: { dave?: { protocolVersion?: number; session?: { ready?: boolean } }; connectionData?: { encryptionMode?: string } } } };
    const rede = estado.networking?.state;
    if (!rede) return null;
    const pronta = Boolean(rede.dave?.session?.ready);
    return {
      versao: rede.dave?.protocolVersion ?? null,
      pronta,
      criptografando: pronta && (rede.dave?.protocolVersion ?? 0) > 0,
      modo: rede.connectionData?.encryptionMode ?? null,
    };
  }
}
