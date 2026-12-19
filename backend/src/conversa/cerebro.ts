/**
 * O chat do Discord: "@Freddy toca triste e bloodborne" → comando no Motor → resposta.
 *
 * O mesmo Motor do painel: uma fila só pros dois. As regras de entender o
 * pedido são as do painel (navegador/pedido.ts: um código só). Playlists
 * salvas valem aqui igual ao chat do painel (playlistsChat.ts). Sem nada do
 * Discord aqui: o bot só entrega o texto e manda a resposta.
 */

import type { Musica } from "@painel/comum/tipos";
import { MAX_RESULTADOS_DA_BUSCA, buscarPorTags, sortear } from "@painel/navegador/busca";
import {
  MESA_PADRAO,
  NADA_PRA_CONFIRMAR,
  cabeNaMesa,
  comandoDeModo,
  falaDoModo,
  falaDoYoutubeNaMesa,
  falaForaDaMesa,
  type ComandoDeModo,
  type EstadoDaMesa,
} from "@painel/navegador/imersao";
import { interpretarPedido, type Pedido } from "@painel/navegador/pedido";
import { NadaEncontrado, motivoEmPortugues, type YoutubeDados } from "../audio/fontes/youtube";
import type { CatalogoDoApp } from "../catalogo/servico";
import type { Acervo } from "../dados/acervo";
import type { ModoDaMesa } from "../dados/mesa";
import { acharPlaylist, mesmoNome, type Playlists } from "../dados/playlists";
import { MAX_FILA, novoUid, type EventoMotor, type Motor, type Onde } from "../salas/motor";

const MOSTRADAS_NA_FILA = 10;
const COMO_CHAMAR = "@Freddy ";

export const AJUDA = [
  "Me chama com **@Freddy** e pede do seu jeito:",
  "• **toca triste e bloodborne**: busca no acervo (`e`, `ou`, `sem`)",
  "• **toca <link do YouTube>** · **toca <nome de uma música>** (procuro no YouTube)",
  "• **pula** · **pausa** · **continua** · **para** · **repete** · **fila** · **limpa a fila**",
  "• **volume 30** · **aumenta** · **abaixa**",
  "• **playlists** · **toca a playlist sessão 12** · **põe a playlist cripta na fila** · **salva a fila como sessão 12**",
  "• **modo mesa** (só o que cabe na sessão) · **modo livre** (tudo)",
  "• **sai**: saio da call",
  "O resto (escolher canal, arrumar o acervo, montar playlist) é no painel do Freddy.",
].join("\n");

// "Não é letra nem número": o \W do Python (o do JavaScript não entende acento).
const NAO_PALAVRA = "[^\\p{L}\\p{N}_]";
const AJUDA_RE = new RegExp(`^(ajuda|help|comandos|socorro|\\?)${NAO_PALAVRA}*$`, "iu");
const SAIR_RE = new RegExp(`^(sai|sair|vaza|tchau)(?: da call| do canal)?${NAO_PALAVRA}*$`, "iu");
const LISTAR_RE = /^(?:quais (?:s[ãa]o )?(?:as )?|mostra (?:as )?|minhas |lista (?:as )?)?playlists(?: salvas)?\s*\??$/iu;
const ENFILEIRAR_RE = /^(?:p[õo]e|bota|coloca|adiciona|add)\s+(?:a\s+)?playlist\s+(.+?)\s+(?:na|no fim da)\s+fila[.!]*$/iu;
const ADICIONAR_RE = /^(?:adiciona|add)\s+(?:a\s+)?playlist\s+(.+?)[.!]*$/iu;
const TOCAR_PL_RE = /^(?:toca|toque|tocar|p[õo]e|bota|coloca|play|carrega|abre)\s+(?:a\s+)?playlist\s+(.+?)[.!]*$/iu;
const SALVAR_RE = /^salv(?:a|ar|e)\s+(?:a\s+)?(?:fila|playlist)\s+(?:como|com o nome(?: de)?)\s+(.+?)[.!]*$/iu;

export function negrito(texto: string): string {
  return "**" + texto.replace(/([*_~`|\\])/g, "\\$1") + "**";
}

function plural(n: number, s: string, p?: string): string {
  return `${n} ${n === 1 ? s : (p ?? s + "s")}`;
}

function duracao(m: Musica): string {
  const s = m.duracaoSegundos;
  if (!s) return "";
  const inteiro = Math.trunc(s);
  return ` (${Math.floor(inteiro / 60)}:${String(inteiro % 60).padStart(2, "0")})`;
}

/** O que o Freddy avisa no canal quando a fila anda sozinha. */
export function falaDoEvento(evento: EventoMotor): string {
  if (evento.tipo === "tocando_agora") return `Tocando agora ${negrito(evento.musica.titulo)}`;
  if (evento.tipo === "fila_acabou") return "A fila acabou. Pede mais uma?";
  return `Não consegui tocar ${negrito(evento.musica.titulo)} (${evento.motivo}), pulei.`;
}

const semAspas = (t: string) => t.trim().replace(/^["'“”«»]+|["'“”«»]+$/g, "").trim();

function avisoDeLimite(entraram: number, total: number): string {
  return entraram < total ? `\nEntraram ${entraram} de ${total}: a fila encheu (cabem ${MAX_FILA} esperando).` : "";
}

export class Conversa {
  /** O CatalogoDoApp, quando o servidor liga (api/servidor.ts). */
  catalogo: CatalogoDoApp | null = null;
  /** O modo Mesa ou Livre (null = Livre). */
  mesa: ModoDaMesa | null = null;
  /** O que espera um "toca assim mesmo" (fora da mesa, ou veio do YouTube). */
  private oferta: Musica[] | null = null;

  constructor(
    readonly motor: Motor,
    readonly acervo: Acervo,
    readonly playlists: Playlists,
    readonly youtube: YoutubeDados,
  ) {}

  async responder(texto: string): Promise<string> {
    texto = texto.trim();
    if (!texto || AJUDA_RE.test(texto)) return AJUDA;

    const modo = comandoDeModo(texto);
    if (modo) return this.modo(modo);

    const playlist = this.playlist(texto);
    if (playlist !== null) return playlist;

    const pedido = interpretarPedido(texto);
    if (pedido === null) {
      return "Não entendi. Tenta **@Freddy toca calmo e hollow knight**, **@Freddy pula** ou **@Freddy ajuda**.";
    }
    return this.executar(pedido);
  }

  private get modoAtual(): EstadoDaMesa {
    return this.mesa?.estado() ?? { ...MESA_PADRAO, modo: "livre" };
  }

  private async modo(comando: ComandoDeModo): Promise<string> {
    if (comando.acao === "qual") return falaDoModo(this.modoAtual.modo, false);
    if (comando.acao === "trocar") {
      this.mesa?.mudar({ modo: comando.modo });
      return falaDoModo(this.modoAtual.modo, true);
    }
    const musicas = this.oferta;
    if (!musicas) return NADA_PRA_CONFIRMAR;
    const r = await this.por(musicas);
    if (!r.entraram) return this.filaCheia();
    this.oferta = null;
    return this.falaDoQueEntrou(musicas, r, "");
  }

  static querSair(texto: string): boolean {
    return SAIR_RE.test(texto.trim());
  }

  // --- pedidos de música -------------------------------------------------

  private async executar(pedido: Pedido): Promise<string> {
    const m = this.motor;
    switch (pedido.acao) {
      case "tocar":
        if (pedido.link) return this.tocarLink(pedido.link);
        if (pedido.busca) return this.tocarBusca(pedido.busca);
        return 'Me manda o link do YouTube, ou descreve o que quer ouvir (ex: "@Freddy toca triste e bloodborne").';
      case "pular": {
        const r = await m.executar({ tipo: "pular" });
        if (!r.pulou) return "Não tem nada tocando.";
        const aviso = r.repetiaAntes ? " (repetição desligada)" : "";
        return r.temProxima ? `Pulei${aviso}` : `Pulei. A fila acabou.${aviso}`;
      }
      case "fila":
        return this.descreverFila();
      case "limpar_fila": {
        const n = (await m.executar({ tipo: "limpar_fila" })).removidas;
        return n ? `Limpei a fila (${plural(n, "música")})` : "A fila já está vazia.";
      }
      case "pausar":
        return (await m.executar({ tipo: "pausar" })).ok ? "Pausei" : "Não tem nada tocando.";
      case "continuar":
        return (await m.executar({ tipo: "continuar" })).ok ? "Continuando" : "Não tem nada pausado.";
      case "parar":
        return (await m.executar({ tipo: "parar" })).ok ? "Parei" : "Não estou tocando nada.";
      case "repetir": {
        const tocando = m.estado().tocando;
        if (tocando === null && pedido.ligar === undefined) return "Não tem nada tocando pra repetir.";
        const r = await m.executar({ tipo: "repetir", ...(pedido.ligar !== undefined ? { ligar: pedido.ligar } : {}) });
        if (r.repetir && tocando) {
          return `Repetindo ${negrito(tocando.titulo)}: quando acabar, volta do começo. Pra parar: **@Freddy para de repetir**.`;
        }
        return "Repetição desligada. Quando essa acabar, sigo a fila.";
      }
      case "volume": {
        if (pedido.volume === undefined && pedido.delta === undefined) return `O volume está em ${m.estado().volume}%.`;
        const r = await m.executar(
          pedido.volume !== undefined ? { tipo: "volume", valor: pedido.volume } : { tipo: "volume", delta: pedido.delta },
        );
        return `Volume em ${r.volume}%`;
      }
    }
  }

  private por(musicas: Musica[], onde: Onde = "fim") {
    return this.motor.executar({ tipo: "adicionar", musicas, onde });
  }

  private async tocarLink(link: string): Promise<string> {
    let titulo = "Link do YouTube";
    let duracaoSegundos: number | null = null;
    try {
      const info = await this.youtube.info(link);
      titulo = info.titulo || titulo;
      duracaoSegundos = info.duracaoSegundos;
    } catch {
      // sem título, o reprodutor descobre depois
    }
    const r = await this.por([{ titulo, link, ...(duracaoSegundos ? { duracaoSegundos } : {}) }]);
    if (!r.entraram) return this.filaCheia();
    if (r.comecou) return `Tocando ${negrito(titulo)}`;
    return `Adicionei ${negrito(titulo)} na fila (posição ${r.posicao})`;
  }

  private async tocarBusca(busca: string): Promise<string> {
    this.oferta = null;
    const mesa = this.modoAtual;
    // 1º o catálogo novo (entende gênero, época, ocasião, gíria); se ele não entender
    // o pedido inteiro, o acervo antigo (tem o que a mesa ensinou); por fim, o YouTube.
    const doCatalogo = this.catalogo?.pronto ? this.catalogo.buscar(busca, undefined, mesa) : null;
    let musicas: Musica[];
    let total: number;
    if (doCatalogo?.fora) {
      this.oferta = doCatalogo.musicas;
      return falaForaDaMesa(busca, doCatalogo.musicas.map((m) => m.titulo), negrito, COMO_CHAMAR);
    }
    if (doCatalogo?.musicas.length) {
      ({ musicas, total } = doCatalogo);
    } else {
      const faixas = this.acervo.faixas().filter((f) => cabeNaMesa(f.id, this.catalogo?.ficha(f.id), mesa));
      const achadas = buscarPorTags(busca, faixas, this.acervo.vocabularioDaBusca());
      if (!achadas.length) return this.buscaLivre(busca);
      total = achadas.length;
      musicas = sortear(achadas, MAX_RESULTADOS_DA_BUSCA).map((f) => ({
        titulo: f.nome,
        link: f.link,
        faixaId: f.id,
        origem: f.origem.nome,
      }));
    }
    const aviso = total > musicas.length ? ` (achei ${total}, sorteei ${musicas.length})` : "";
    const r = await this.por(musicas);
    if (!r.entraram) return this.filaCheia();
    return this.falaDoQueEntrou(musicas, r, aviso);
  }

  private falaDoQueEntrou(musicas: Musica[], r: { entraram: number; comecou: boolean }, aviso: string): string {
    if (r.comecou) {
      const resto = r.entraram - 1;
      return `Tocando ${negrito(musicas[0].titulo)}${resto ? `, mais ${resto} na fila` : ""}${aviso}`;
    }
    return `Adicionei ${plural(r.entraram, "música")} na fila${aviso}`;
  }

  private async buscaLivre(busca: string): Promise<string> {
    let achada: Awaited<ReturnType<YoutubeDados["buscar"]>>;
    try {
      achada = await this.youtube.buscar(busca);
    } catch (e) {
      if (e instanceof NadaEncontrado) return `Não achei nada pra "${busca}", nem no acervo nem no YouTube`;
      return `Não achei "${busca}" no acervo, e o YouTube deu problema (${motivoEmPortugues(e)})`;
    }
    const musica: Musica = {
      titulo: achada.titulo,
      link: achada.link,
      ...(achada.duracaoSegundos != null ? { duracaoSegundos: achada.duracaoSegundos } : {}),
    };
    if (this.modoAtual.modo === "mesa") {
      this.oferta = [musica];
      return falaDoYoutubeNaMesa(busca, musica.titulo, negrito, COMO_CHAMAR);
    }
    const r = await this.por([musica]);
    if (!r.entraram) return this.filaCheia();
    const onde = r.comecou ? "tocando" : `na fila (posição ${r.posicao})`;
    return (
      `Não tinha "${busca}" no acervo, então procurei no YouTube: ${negrito(musica.titulo)}, ${onde}\n` +
      "Se for boa, guarda no acervo pelo painel do Freddy."
    );
  }

  private descreverFila(): string {
    const e = this.motor.estado();
    if (e.tocando === null) return "Não tem nada tocando, e a fila está vazia.";
    const linhas = [`Tocando: ${negrito(e.tocando.titulo)}${duracao(e.tocando)}${e.repetir ? " (repetindo)" : ""}`];
    if (!e.proximas.length) linhas.push("A fila está vazia.");
    else {
      linhas.push("Próximas:");
      e.proximas.slice(0, MOSTRADAS_NA_FILA).forEach((m, i) => linhas.push(`${i + 1}. ${m.titulo}${duracao(m)}`));
      if (e.proximas.length > MOSTRADAS_NA_FILA) linhas.push(`… e mais ${e.proximas.length - MOSTRADAS_NA_FILA}`);
    }
    return linhas.join("\n");
  }

  private filaCheia(): string {
    return `A fila já tem ${MAX_FILA} músicas. Espera andar um pouco ou pede **@Freddy limpa a fila**.`;
  }

  // --- playlists salvas (as mesmas regras do playlistsChat.ts do painel) ---

  /** A resposta (a caminho), se o texto é sobre playlist; senão null. */
  private playlist(texto: string): Promise<string> | null {
    if (LISTAR_RE.test(texto)) return this.listarPlaylists();
    let m = SALVAR_RE.exec(texto);
    if (m) return this.salvarFila(semAspas(m[1]));
    m = ENFILEIRAR_RE.exec(texto) ?? ADICIONAR_RE.exec(texto);
    if (m) return this.usarPlaylist(semAspas(m[1]), "fila");
    m = TOCAR_PL_RE.exec(texto);
    if (m) return this.usarPlaylist(semAspas(m[1]), "tocar");
    return null;
  }

  private async listarPlaylists(): Promise<string> {
    const lista = this.playlists.listar();
    if (!lista.length) return "Nenhuma playlist salva ainda. Monta a fila e manda **@Freddy salva a fila como sessão 12**.";
    return "Suas playlists:\n" + lista.map((p) => `• ${negrito(p.nome)} (${plural(p.musicas.length, "música")})`).join("\n");
  }

  private async salvarFila(nome: string): Promise<string> {
    const e = this.motor.estado();
    const todas = [...(e.tocando ? [e.tocando] : []), ...e.proximas];
    if (!todas.length) return "A fila está vazia: põe umas músicas antes de salvar.";
    const existente = this.playlists.listar().find((p) => mesmoNome(p.nome, nome));
    const limpa = ({ titulo, link, faixaId, origem, duracaoSegundos }: Musica): Musica => ({
      titulo,
      link,
      ...(faixaId != null ? { faixaId } : {}),
      ...(origem != null ? { origem } : {}),
      ...(duracaoSegundos != null ? { duracaoSegundos } : {}),
    });
    // As anotações e o tipo da que já existia continuam.
    this.playlists.salvar({ ...existente, id: existente?.id ?? novoUid(), nome, musicas: todas.map(limpa), atualizadaEm: Date.now() });
    return `${existente ? "Atualizei" : "Salvei"} a playlist ${negrito(nome)} com ${plural(todas.length, "música")}`;
  }

  private async usarPlaylist(nome: string, como: "tocar" | "fila"): Promise<string> {
    const lista = this.playlists.listar();
    if (!lista.length) return "Você ainda não tem playlist salva. Monta a fila e manda **@Freddy salva a fila como sessão 12**.";
    const achadas = acharPlaylist(nome, lista);
    if (achadas.length > 1) return `Tenho mais de uma com "${nome}": ` + achadas.map((p) => negrito(p.nome)).join(", ") + ". Qual delas?";
    if (!achadas.length) {
      return `Não achei a playlist "${nome}". Tenho: ` + lista.slice(0, 6).map((p) => negrito(p.nome)).join(", ") + ".";
    }
    const p = achadas[0];
    if (!p.musicas.length) return `A playlist ${negrito(p.nome)} está vazia.`;
    if (como === "tocar") {
      await this.motor.executar({ tipo: "limpar_fila" });
      const r = await this.por(p.musicas, "agora");
      return `Tocando a playlist ${negrito(p.nome)} (${plural(r.entraram, "música")})${avisoDeLimite(r.entraram, p.musicas.length)}`;
    }
    const r = await this.por(p.musicas);
    if (!r.entraram) return this.filaCheia();
    return `Pus a playlist ${negrito(p.nome)} na fila (${plural(r.entraram, "música")})${avisoDeLimite(r.entraram, p.musicas.length)}`;
  }
}
