/**
 * O bot do Freddy no Discord: conecta, lista servidores e canais, entra na call.
 *
 * O jeito de conectar vem do Kenku FM (src/main/broadcast/DiscordBroadcast.ts,
 * © Owlbear Rodeo, GPL-3.0), com discord.js:
 * - intents mínimos (servidores e estados de voz; mais mensagens de servidor,
 *   pro "@Freddy toca"). Mensagem que menciona o bot chega com o texto mesmo
 *   sem o intent privilegiado de conteúdo, então não precisa ligar nada no portal;
 * - ao conectar, lista os servidores do bot e os canais de voz de cada um, na
 *   ordem do Discord, pro painel escolher;
 * - toca quando tem som e para quando acaba, igual ao PlaybackManager.ts do
 *   Kenku (play com uma saída nova / stop); erros viram aviso no painel.
 *
 * Diferenças do Kenku: um bot compartilhado (token só no backend), o chat do
 * Discord manda na mesma fila do painel, e ele sai sozinho da call vazia.
 */

import { dirname, join } from "node:path";
import { interpretarPedido } from "@painel/navegador/pedido";
import type { Client, Guild, Message, TextBasedChannel } from "discord.js";
import { ErroDoBot, type Bot } from "../../api/bot";
import type { Mesa } from "../../audio/mesa";
import { SaidaDiscord } from "../../audio/saidas/discord";
import { Conversa, falaDoEvento } from "../../conversa/cerebro";
import { gravarJson, lerJson } from "../../dados/arquivos";
import type { Segredos } from "../../dados/segredos";
import { registro, textoDoErro } from "../../registro";
import type { EventoMotor, Motor } from "../../salas/motor";
import { NaoEntrou, VozDoDiscord, type CanalDeVoz, type Voz } from "./voz";

export { ErroDoBot };

const log = registro("freddy.bot");

// Ver canais, Enviar mensagens, Ler histórico, Conectar e Falar.
export const PERMISSOES_DO_CONVITE = 1024 | 2048 | 65536 | 1048576 | 2097152;
export const SEGUNDOS_SOZINHO = 300; // sozinho na call esse tempo → sai
const LIMITE_DE_MENSAGEM = 1900;
const PRAZO_PRA_CONECTAR_MS = 30_000;
const MENCAO_RE = /<@!?\d+>|<@&\d+>/g;
const TOCAR_PLAYLIST_RE = /^(?:toca|toque|tocar|p[õo]e|bota|coloca|play|carrega|abre|adiciona|add)\s+(?:a\s+)?playlist(?![\p{L}\p{N}_])/iu;

type Situacao = "desligado" | "conectando" | "conectado" | "erro";

export function linkDeConvite(aplicativoId: string): string {
  return `https://discord.com/oauth2/authorize?client_id=${aplicativoId}&scope=bot&permissions=${PERMISSOES_DO_CONVITE}`;
}

/** Só pedido de tocar faz o bot entrar na call de quem pediu. */
export function querTocar(texto: string): boolean {
  if (TOCAR_PLAYLIST_RE.test(texto)) return true;
  const pedido = interpretarPedido(texto);
  return pedido !== null && pedido.acao === "tocar" && Boolean(pedido.link || pedido.busca);
}

const cortar = (texto: string) => (texto.length <= LIMITE_DE_MENSAGEM ? texto : `${texto.slice(0, LIMITE_DE_MENSAGEM - 1)}…`);

export class BotDoFreddy implements Bot {
  private cliente: Client | null = null;
  private lib: typeof import("discord.js") | null = null;
  situacao: Situacao = "desligado";
  erro: string | null = null;
  voz: Voz | null = null;
  saida: SaidaDiscord | null = null;
  private canalDeTexto: TextBasedChannel | null = null;
  private sozinho: ReturnType<typeof setTimeout> | null = null;
  private saindo = false;
  aoMudar: () => void = () => {};
  private readonly arquivoPreferencias: string;

  constructor(
    private readonly motor: Motor,
    private readonly reprodutor: object,
    private readonly conversa: Conversa,
    private readonly segredos: Segredos,
  ) {
    motor.aoEvento((e) => this.evento(e));
    motor.inscrever(() => this.atualizarPlayer());
    // "Ouvir aqui" (ou só na call) fica guardado entre uma vez e outra.
    this.arquivoPreferencias = join(dirname(segredos.arquivo), "preferencias.json");
    if (this.mesa) this.mesa.ouvirAqui = this.preferencias().ouvirAqui !== false;
  }

  /** A Mesa do reprodutor de verdade (o que finge tocar não tem). */
  get mesa(): Mesa | null {
    return (this.reprodutor as { mesa?: Mesa }).mesa ?? null;
  }

  // --- o que o painel vê ---------------------------------------------------

  estado() {
    const c = this.cliente;
    const eu = c?.isReady() ? c.user : null;
    const servidores = eu
      ? [...c!.guilds.cache.values()]
          .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
          .map((g) => ({ id: g.id, nome: g.name, icone: g.iconURL(), canais: this.canaisDeVoz(g) }))
      : [];
    const mesa = this.mesa;
    return {
      configurado: this.segredos.token() !== null,
      doAmbiente: this.segredos.doAmbiente,
      situacao: this.situacao,
      erro: this.erro,
      // Ids do Discord vão como texto: passam do maior inteiro que o JavaScript guarda.
      bot: eu ? { id: eu.id, nome: eu.username, avatar: eu.displayAvatarURL() } : null,
      convite: eu ? linkDeConvite(c!.application?.id ?? eu.id) : null,
      servidores,
      canal: this.canalDaCall(),
      ouvirAqui: mesa ? mesa.ouvirAqui : true,
      podeTocar: mesa !== null,
      transmissao: this.transmissao(),
    };
  }

  private canaisDeVoz(servidor: Guild) {
    const tipo = this.lib!.ChannelType.GuildVoice;
    return [...servidor.channels.cache.values()]
      .filter((ch): ch is CanalDeVoz => ch.type === tipo)
      .sort((a, b) => a.rawPosition - b.rawPosition)
      .map((ch) => ({ id: ch.id, nome: ch.name, pessoas: ch.members.filter((m) => !m.user.bot).size }));
  }

  private canalDaCall() {
    if (!this.voz?.conectada()) return null;
    const ch = this.cliente?.channels.cache.get(this.voz.canalId) as CanalDeVoz | undefined;
    return ch ? { id: ch.id, nome: ch.name, servidorId: ch.guild.id, servidor: ch.guild.name } : null;
  }

  /** O que de fato está indo pra call (pra testar sem ouvir). */
  private transmissao() {
    const { voz, saida } = this;
    if (!voz || !saida) return null;
    return { conectado: voz.conectada(), tocando: voz.tocando(), dave: voz.dave(), ...saida.medidor() };
  }

  private notificar(): void {
    try {
      this.aoMudar();
    } catch (e) {
      // Avisar o painel nunca derruba o bot.
      log.erro(`Falha ao avisar o painel: ${textoDoErro(e)}`);
    }
  }

  private mudar(situacao: Situacao, erro: string | null = null): void {
    this.situacao = situacao;
    this.erro = erro;
    this.notificar();
  }

  // --- conectar ------------------------------------------------------------

  async ligar(): Promise<void> {
    const token = this.segredos.token();
    if (token) await this.conectar(token);
  }

  async conectar(token: string): Promise<void> {
    await this.desconectar();
    this.mudar("conectando");
    let cliente: Client;
    try {
      const lib = (this.lib ??= await import("discord.js"));
      const { Guilds, GuildVoiceStates, GuildMessages } = lib.GatewayIntentBits;
      cliente = new lib.Client({ intents: [Guilds, GuildVoiceStates, GuildMessages] });
    } catch (e) {
      log.erro(`A biblioteca do Discord não carregou: ${textoDoErro(e)}`);
      return this.mudar("erro", `a parte do Discord não carregou neste computador (${textoDoErro(e)})`);
    }
    this.registrar(cliente);
    let relogio: ReturnType<typeof setTimeout> | undefined;
    try {
      const pronto = new Promise<void>((resolver) => cliente.once(this.lib!.Events.ClientReady, () => resolver()));
      const prazo = new Promise<never>((_, rejeitar) => {
        relogio = setTimeout(() => rejeitar(new Error("PRAZO")), PRAZO_PRA_CONECTAR_MS);
      });
      await Promise.race([cliente.login(token).then(() => pronto), prazo]);
    } catch (e) {
      log.aviso(`Não conectei no Discord: ${textoDoErro(e)}`);
      const codigo = String((e as { code?: unknown }).code ?? "");
      let motivo: string;
      if (codigo === "TokenInvalid" || /invalid token|401/i.test(textoDoErro(e))) motivo = "token inválido (confere se copiou o token do bot inteiro, em Bot → Reset Token)";
      else if (textoDoErro(e) === "PRAZO") motivo = "o Discord não respondeu (sem internet?)";
      else if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|network/i.test(`${codigo} ${textoDoErro(e)}`)) motivo = "não alcancei o Discord (sem internet, ou algo bloqueando)";
      else if (/disallowed intents/i.test(textoDoErro(e))) motivo = "o Discord recusou as permissões do bot (intents)";
      else motivo = `não consegui conectar (${textoDoErro(e)})`;
      await cliente.destroy().catch(() => {});
      return this.mudar("erro", motivo);
    } finally {
      clearTimeout(relogio);
    }
    this.cliente = cliente;
    log.info(`Bot conectado como ${cliente.user?.tag}`);
    this.mudar("conectado");
  }

  async desconectar(): Promise<void> {
    await this.sair();
    const cliente = this.cliente;
    this.cliente = null;
    if (cliente) {
      this.saindo = true;
      try {
        await cliente.destroy();
      } catch (e) {
        log.aviso(`Erro ao desconectar do Discord: ${textoDoErro(e)}`);
      } finally {
        this.saindo = false;
      }
    }
    if (this.situacao !== "desligado") this.mudar("desligado");
  }

  /** A conexão com o Discord caiu de um jeito que a biblioteca não refaz sozinha. */
  private caiu(cliente: Client, motivo: string): void {
    if (this.saindo || cliente !== this.cliente) return;
    this.cliente = null;
    void this.voz?.sair();
    this.voz = null;
    this.saida = null;
    this.mesa?.sairDoDiscord();
    void cliente.destroy().catch(() => {});
    this.mudar("erro", `a conexão com o Discord caiu (${motivo})`);
  }

  // --- call ----------------------------------------------------------------

  async entrar(canalId: string): Promise<void> {
    const cliente = this.cliente;
    if (!cliente?.isReady() || !this.lib) throw new ErroDoBot("o bot não está conectado");
    const mesa = this.mesa;
    if (!mesa) throw new ErroDoBot("no modo --sem-som não tem som pra mandar pro Discord");
    const { ChannelType, PermissionFlagsBits } = this.lib;
    const canal = cliente.channels.cache.get(canalId);
    if (!canal || (canal.type !== ChannelType.GuildVoice && canal.type !== ChannelType.GuildStageVoice)) throw new ErroDoBot("não achei esse canal de voz");
    const eu = canal.guild.members.me;
    const permissoes = eu ? canal.permissionsFor(eu) : null;
    if (!permissoes?.has(PermissionFlagsBits.Connect) || !permissoes.has(PermissionFlagsBits.Speak)) {
      throw new ErroDoBot(`o bot não tem permissão de entrar e falar em #${canal.name}`);
    }
    if (canal.userLimit && canal.members.size >= canal.userLimit && !permissoes.has(PermissionFlagsBits.MoveMembers)) throw new ErroDoBot(`#${canal.name} está cheio`);

    if (this.voz?.conectada() && this.voz.canalId === canalId) return;
    // Já está em outra call: sai dela e entra nesta (a música espera um instante).
    const anterior = this.voz;
    if (anterior) {
      this.voz = null;
      this.saida = null;
      await anterior.sair().catch((e) => log.aviso(`Erro ao sair da call anterior: ${textoDoErro(e)}`));
    }
    let voz: Voz;
    try {
      voz = await this.abrirVoz(canal, (caida) => void this.tiraramDaCall(caida));
    } catch (e) {
      if (anterior) await this.sair();
      if (e instanceof NaoEntrou) throw new ErroDoBot(e.message);
      log.erro(`Não consegui entrar na call: ${textoDoErro(e)}`);
      throw new ErroDoBot(`não consegui entrar na call (${textoDoErro(e)})`);
    }
    if (!mesa.noDiscord) mesa.entrarNoDiscord();
    this.voz = voz;
    this.atualizarPlayer();
    log.info(`Entrei em #${canal.name} (${canal.guild.name})`);
    this.notificar();
    this.conferirSozinho();
  }

  /** Separado pra os testes trocarem por uma call de mentira. */
  protected abrirVoz(canal: CanalDeVoz, aoCair: (voz: Voz) => void): Promise<Voz> {
    return VozDoDiscord.entrar(canal, aoCair);
  }

  async sair(): Promise<void> {
    this.cancelarSozinho();
    const voz = this.voz;
    this.voz = null;
    this.saida = null;
    if (voz) {
      try {
        await voz.sair();
      } catch (e) {
        log.erro(`Erro ao sair da call: ${textoDoErro(e)}`);
      }
    }
    this.mesa?.sairDoDiscord();
    this.canalDeTexto = null;
    this.notificar();
  }

  /** Tiraram o bot da call (ou caiu sem volta). */
  private async tiraramDaCall(voz: Voz): Promise<void> {
    if (this.voz !== voz) return; // já era outra call (ou saímos por conta própria)
    const canal = this.canalDeTexto;
    await this.sair();
    if (canal) await this.enviar(canal, "Me tiraram da call. Pra voltar, escolhe o canal no painel.");
  }

  definirOuvirAqui(ligado: boolean): void {
    if (this.mesa) this.mesa.ouvirAqui = ligado;
    try {
      gravarJson(this.arquivoPreferencias, { ...this.preferencias(), ouvirAqui: ligado });
    } catch {
      log.aviso("Não consegui guardar a preferência ouvirAqui");
    }
    this.notificar();
  }

  private preferencias(): { ouvirAqui?: boolean } {
    try {
      return (lerJson(this.arquivoPreferencias, {}) as { ouvirAqui?: boolean });
    } catch {
      return {};
    }
  }

  // --- teste e diagnóstico -------------------------------------------------

  /** O teste da call: o PC fica mudo e o Frederico assobia só pelo Discord. */
  async assobiar(): Promise<void> {
    const mesa = this.mesa;
    if (!mesa) throw new ErroDoBot("no modo --sem-som não tem som pra mandar pro Discord");
    if (!this.voz?.conectada()) throw new ErroDoBot("o bot não está em nenhuma call: entra num canal primeiro");
    if (mesa.assobiando) return;
    const ouvia = mesa.ouvirAqui;
    mesa.ouvirAqui = false; // sem tocar no arquivo: é só durante o assobio
    this.notificar();
    try {
      const segundos = mesa.assobiar();
      this.atualizarPlayer();
      await new Promise((r) => setTimeout(r, (segundos + 0.6) * 1000)); // + a folga da cópia
    } finally {
      mesa.ouvirAqui = ouvia;
      this.atualizarPlayer();
      this.notificar();
    }
  }

  /** Tudo que ajuda a saber por onde o som está saindo (modo debug do painel). */
  diagnostico() {
    const estado = this.motor.estado();
    return {
      bot: this.situacao,
      canal: this.canalDaCall()?.nome ?? null,
      transmissao: this.transmissao(),
      mesa: this.mesa?.diagnostico() ?? null,
      motor: { situacao: estado.situacao, titulo: estado.tocando?.titulo ?? null },
    };
  }

  // --- o player da call, do jeito do Kenku ---------------------------------
  // Kenku (PlaybackManager.ts): som começou → audioPlayer.play(recurso novo);
  // som acabou → audioPlayer.stop(). Aqui: motor tocando/carregando (ou o
  // assobio) → voz.tocar(SaidaDiscord nova); parou → voz.parar().

  private deveTocar(): boolean {
    if (this.mesa?.assobiando) return true;
    const { situacao } = this.motor.estado();
    return situacao === "tocando" || situacao === "carregando";
  }

  atualizarPlayer(): void {
    const { voz, mesa } = this;
    if (!voz || !mesa || !voz.conectada()) return;
    if (this.deveTocar()) {
      if (voz.tocando()) return;
      const saida = new SaidaDiscord(mesa);
      try {
        voz.tocar(saida);
      } catch (e) {
        log.erro(`Não consegui tocar na call: ${textoDoErro(e)}`);
        return this.mudar(this.situacao, `não consegui tocar na call (${textoDoErro(e)})`);
      }
      this.saida = saida;
      log.info("Tocando na call");
    } else if (voz.tocando()) {
      voz.parar();
      log.info("Parei de tocar na call");
    }
  }

  // --- sozinho na call -----------------------------------------------------

  private conferirSozinho(): void {
    const canal = this.voz ? (this.cliente?.channels.cache.get(this.voz.canalId) as CanalDeVoz | undefined) : undefined;
    if (!canal) return this.cancelarSozinho();
    if (canal.members.some((m) => !m.user.bot)) this.cancelarSozinho();
    else this.sozinho ??= setTimeout(() => void this.sairSeContinuarSozinho(), SEGUNDOS_SOZINHO * 1000);
  }

  private cancelarSozinho(): void {
    if (this.sozinho !== null) clearTimeout(this.sozinho);
    this.sozinho = null;
  }

  private async sairSeContinuarSozinho(): Promise<void> {
    this.sozinho = null;
    const canal = this.canalDeTexto;
    await this.sair();
    if (canal) await this.enviar(canal, "Saí da call porque fiquei sozinho 🦜");
  }

  // --- eventos do Discord --------------------------------------------------

  private registrar(cliente: Client): void {
    const { Events } = this.lib!;
    const avisar = () => this.notificar();
    for (const evento of [Events.ClientReady, Events.GuildCreate, Events.GuildDelete, Events.GuildUpdate, Events.ChannelCreate, Events.ChannelDelete, Events.ChannelUpdate] as const) {
      cliente.on(evento, avisar);
    }
    cliente.on(Events.Error, (e) => log.aviso(`Erro do Discord: ${textoDoErro(e)}`));
    // Sessão anulada pelo Discord (token trocado no portal, por exemplo): a biblioteca não volta sozinha.
    cliente.on(Events.Invalidated, () => this.caiu(cliente, "o Discord encerrou a sessão; confere o token"));

    cliente.on(Events.VoiceStateUpdate, () => {
      if (cliente !== this.cliente) return;
      // Tirarem o bot da call quem percebe é a conexão de voz (voz.ts).
      this.conferirSozinho();
      this.notificar();
    });

    cliente.on(Events.MessageCreate, (mensagem) => {
      void this.mensagem(cliente, mensagem).catch((e) => log.erro(`Erro tratando mensagem do Discord: ${textoDoErro(e)}`));
    });
  }

  private async mensagem(cliente: Client, mensagem: Message): Promise<void> {
    if (mensagem.author.bot || !mensagem.inGuild() || !cliente.user) return;
    const papel = mensagem.guild.members.me?.roles.botRole;
    if (!mensagem.mentions.users.has(cliente.user.id) && !(papel && mensagem.mentions.roles.has(papel.id))) return;
    const texto = mensagem.content.replace(MENCAO_RE, " ").trim();
    this.canalDeTexto = mensagem.channel;

    if (Conversa.querSair(texto)) {
      if (!this.voz) return this.responder(mensagem, "Não estou em call nenhuma.");
      await this.sair();
      this.canalDeTexto = mensagem.channel;
      return this.responder(mensagem, "Saí da call 👋");
    }

    if (querTocar(texto)) {
      const erro = await this.garantirCall(mensagem);
      if (erro) return this.responder(mensagem, erro);
    }

    let resposta: string;
    try {
      resposta = await this.conversa.responder(texto);
    } catch (e) {
      log.erro(`Erro respondendo no Discord: ${textoDoErro(e)}`);
      resposta = `Deu ruim aqui 😕 (${textoDoErro(e)})`;
    }
    await this.responder(mensagem, resposta);
  }

  /** Pedido de tocar: entra na call de quem pediu, se o bot não está em nenhuma. */
  private async garantirCall(mensagem: Message<true>): Promise<string | null> {
    if (this.voz?.conectada()) {
      if (this.voz.servidorId !== mensagem.guildId) {
        const la = this.cliente?.guilds.cache.get(this.voz.servidorId)?.name ?? "outro servidor";
        return `Agora estou tocando em **${la}**. Por enquanto é uma mesa por vez: me tira de lá pelo painel (ou \`@Freddy sai\` lá) e me chama de novo.`;
      }
      return null;
    }
    // O estado de voz de quem pediu (o membro pode não ter vindo junto com a mensagem).
    const canalId = mensagem.member?.voice.channelId ?? mensagem.guild.voiceStates.cache.get(mensagem.author.id)?.channelId;
    if (!canalId) return "Entra num canal de voz primeiro, aí eu vou junto e toco.";
    const canalDeTexto = this.canalDeTexto;
    try {
      await this.entrar(canalId);
    } catch (e) {
      if (e instanceof ErroDoBot) return `Não consegui entrar na call: ${e.message}.`;
      throw e;
    }
    this.canalDeTexto = canalDeTexto;
    return null;
  }

  private async responder(mensagem: Message, texto: string): Promise<void> {
    try {
      await mensagem.reply({ content: cortar(texto), allowedMentions: { repliedUser: false, parse: [] } });
    } catch (e) {
      log.erro(`Não consegui responder no Discord: ${textoDoErro(e)}`);
    }
  }

  private async enviar(canal: TextBasedChannel, texto: string): Promise<void> {
    try {
      if ("send" in canal) await canal.send({ content: cortar(texto), allowedMentions: { parse: [] } });
    } catch (e) {
      log.erro(`Não consegui avisar no Discord: ${textoDoErro(e)}`);
    }
  }

  /** A fila andou sozinha: avisa no canal do último pedido feito pelo Discord. */
  private evento(evento: EventoMotor): void {
    if (!this.canalDeTexto || !this.voz) return;
    void this.enviar(this.canalDeTexto, falaDoEvento(evento));
  }
}
