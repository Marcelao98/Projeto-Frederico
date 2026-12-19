/**
 * O backend do Freddy (backend/src/), visto do painel: descobrir se está
 * ligado e as rotas REST (acervo, playlists, YouTube). O motor em si fala
 * pelo WebSocket, no MotorRemoto.
 */

import type { Faixa, Musica, VocabularioBruto } from "../comum/tipos";
import type { Lote } from "../comum/youtube";
import type { FiltroSalvo } from "../navegador/filtros";
import type { EstadoDaMesa, Modo } from "../navegador/imersao";
import { criarArmazem } from "../estado/armazem";
import type { Colecao, PlaylistSalva } from "../comum/guardados";
import pacote from "../../package.json";

export const ENDERECO_PADRAO = "127.0.0.1:47824";
const PRAZO_DA_SAUDE_MS = 800;
const TEMAS_POR_VEZ = 5_000; // o limite de POST /acervo/temas

/** A versão deste painel: o backend que vem junto no app tem que ser a mesma. */
export const VERSAO_DO_PAINEL: string = pacote.version;

export interface Saude {
  ok: boolean;
  versao: string;
  protocolo: number;
  som: string;
}

/** O que mudar numa faixa do acervo (o resto fica como está). */
export interface EdicaoDeFaixa {
  nome?: string;
  temas?: string[];
  comentario?: string;
}

/** O que a planilha enviada muda no acervo (antes e depois de aplicar). */
export interface ResumoDaPlanilha {
  mudaram: number;
  novas: number;
  ignoradas: { linha: number; motivo: string }[];
  totalIgnoradas: number;
  exemplos: { id: string; nome: string; antes: string[]; depois: string[] }[];
  aplicado: boolean;
}

/** O bot do Discord, como o Freddy conta (GET /discord e as mensagens "discord" do /ws). */
export interface EstadoDiscord {
  configurado: boolean;
  doAmbiente: boolean;
  situacao: "desligado" | "conectando" | "conectado" | "erro";
  erro: string | null;
  bot: { id: string; nome: string; avatar: string } | null;
  convite: string | null;
  servidores: { id: string; nome: string; icone: string | null; canais: { id: string; nome: string; pessoas: number }[] }[];
  canal: { id: string; nome: string; servidorId: string; servidor: string } | null;
  ouvirAqui: boolean;
  /** false no --sem-som: conecta, mas não tem som pra mandar. */
  podeTocar: boolean;
  /** O que está indo pra call agora (null fora da call). */
  transmissao?: Transmissao | null;
}

/** O medidor do som indo pra call (backend/src/audio/saidas/discord.ts). */
export interface Transmissao {
  conectado: boolean;
  tocando: boolean;
  quadros: number;
  quadrosComSom: number;
  /** O Discord pede 50 por segundo. */
  quadrosPorSegundo: number;
  comSomPorSegundo: number;
  /** 0 a 32767. */
  nivel: number;
  segundosDesdeUltimo: number | null;
}

/** O modo debug: GET /diagnostico. */
export interface Diagnostico {
  bot: EstadoDiscord["situacao"];
  canal: string | null;
  transmissao: Transmissao | null;
  mesa: {
    musica: "sem música" | "carregando" | "tocando" | "engasgou" | "pausada" | "assobiando";
    bufferSegundos: number;
    nivelLocal: number;
    mudoLocal: boolean;
  } | null;
  motor: { situacao: string; titulo: string | null };
}

export class ErroDoFreddy extends Error {
  constructor(
    mensagem: string,
    readonly status: number,
    readonly detalhe?: unknown,
  ) {
    super(mensagem);
  }
}

type Buscar = typeof fetch;

export class ApiFreddy {
  constructor(
    readonly endereco: string = ENDERECO_PADRAO,
    private readonly buscar: Buscar = (...a) => fetch(...a),
  ) {}

  get urlDoMotor() {
    return `ws://${this.endereco}/ws`;
  }

  private async pedir<T>(caminho: string, init?: RequestInit & { prazoMs?: number }): Promise<T> {
    const controle = new AbortController();
    const prazo = setTimeout(() => controle.abort(), init?.prazoMs ?? 20_000);
    try {
      const resposta = await this.buscar(`http://${this.endereco}${caminho}`, {
        ...init,
        headers: init?.headers ?? (init?.body ? { "Content-Type": "application/json" } : undefined),
        signal: controle.signal,
      });
      if (resposta.status === 204) return undefined as T;
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        const detalhe = (corpo as { detail?: unknown } | null)?.detail;
        const texto = typeof detalhe === "string" ? detalhe : ((detalhe as { erro?: string })?.erro ?? `erro ${resposta.status}`);
        throw new ErroDoFreddy(texto, resposta.status, detalhe);
      }
      return corpo as T;
    } finally {
      clearTimeout(prazo);
    }
  }

  /** null se o Freddy não respondeu (desligado). */
  async saude(prazoMs = PRAZO_DA_SAUDE_MS): Promise<Saude | null> {
    try {
      const s = await this.pedir<Saude>("/saude", { prazoMs });
      return s?.ok ? s : null;
    } catch {
      return null;
    }
  }

  acervo() {
    return this.pedir<{ musicas: Faixa[]; vocabulario: VocabularioBruto; grupos: Record<string, string>; mesa: EstadoDaMesa; filtros: FiltroSalvo[] }>("/acervo");
  }

  /** Põe e tira temas de várias músicas. */
  async mudarTemas(ids: string[], por: string[], tirar: string[]) {
    let mudaram = 0;
    for (let i = 0; i < ids.length; i += TEMAS_POR_VEZ) {
      const corpo = JSON.stringify({ ids: ids.slice(i, i + TEMAS_POR_VEZ), por, tirar });
      mudaram += (await this.pedir<{ mudaram: number }>("/acervo/temas", { method: "POST", body: corpo })).mudaram;
    }
    return { mudaram };
  }

  salvarFiltro(f: FiltroSalvo) {
    return this.pedir<FiltroSalvo>(`/filtros/${encodeURIComponent(f.id)}`, { method: "PUT", body: JSON.stringify(f) });
  }

  excluirFiltro(id: string) {
    return this.pedir<void>(`/filtros/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  /** Troca o modo (Mesa ou Livre) ou a regra do que cabe na Mesa. */
  mudarMesa(mudanca: { modo?: Modo; regra?: string }) {
    return this.pedir<EstadoDaMesa>("/mesa", { method: "PUT", body: JSON.stringify(mudanca) });
  }

  /** O mestre diz se a música cabe na mesa; null volta pra regra. */
  corrigirNaMesa(id: string, cabe: boolean | null) {
    return this.pedir<EstadoDaMesa>(`/mesa/musicas/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ cabe }) });
  }

  /** "Era essa?": ensina a faixa. ErroDoFreddy 409 se já está no acervo. */
  aprender(faixa: { titulo: string; link: string; temas: string[] }) {
    return this.pedir<Faixa>("/acervo/faixas", { method: "POST", body: JSON.stringify(faixa) });
  }

  /** Corrige nome/temas/comentário de uma faixa; devolve como ficou (categorias recalculadas). */
  editarFaixa(id: string, edicao: EdicaoDeFaixa) {
    return this.pedir<Faixa>(`/acervo/faixas/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(edicao) });
  }

  /** Salva o acervo em CSV na pasta Downloads; devolve onde. */
  salvarPlanilha() {
    return this.pedir<{ caminho: string }>("/acervo/planilha/salvar", { method: "POST" });
  }

  /** Manda a planilha editada: sem `aplicar`, só o resumo do que mudaria. */
  enviarPlanilha(texto: string, aplicar: boolean) {
    return this.pedir<ResumoDaPlanilha>(`/acervo/planilha?aplicar=${aplicar}`, {
      method: "POST",
      body: texto,
      headers: { "Content-Type": "text/csv; charset=utf-8" },
      prazoMs: 60_000,
    });
  }

  /**
   * Abre um link no navegador do sistema. O app (Tauri) não abre link sozinho,
   * então quem abre é o backend. Só aceita Discord e o GitHub do Freddy.
   */
  abrir(url: string) {
    return this.pedir<{ ok: boolean }>("/abrir", { method: "POST", body: JSON.stringify({ url }) });
  }

  // --- Discord --------------------------------------------------------------

  discord() {
    return this.pedir<EstadoDiscord>("/discord");
  }

  /** Guarda o token (na pasta do Freddy, nunca no git) e conecta o bot. */
  guardarTokenDoDiscord(token: string) {
    return this.pedir<EstadoDiscord>("/discord/token", { method: "PUT", body: JSON.stringify({ token }), prazoMs: 45_000 });
  }

  /** Conecta de novo com o token já guardado (depois de cair, por exemplo). */
  religarDiscord() {
    return this.pedir<EstadoDiscord>("/discord/religar", { method: "POST", prazoMs: 45_000 });
  }

  esquecerTokenDoDiscord() {
    return this.pedir<EstadoDiscord>("/discord/token", { method: "DELETE" });
  }

  entrarNaCall(canalId: string) {
    return this.pedir<EstadoDiscord>("/discord/entrar", { method: "POST", body: JSON.stringify({ canalId }), prazoMs: 30_000 });
  }

  sairDaCall() {
    return this.pedir<EstadoDiscord>("/discord/sair", { method: "POST" });
  }

  ouvirAqui(ligado: boolean) {
    return this.pedir<EstadoDiscord>("/discord/ouvir-aqui", { method: "PUT", body: JSON.stringify({ ligado }) });
  }

  /** O teste da call: o Frederico assobia só pelo Discord (o PC fica mudo). Volta quando acaba. */
  assobiar() {
    return this.pedir<EstadoDiscord>("/discord/assobio", { method: "POST", prazoMs: 15_000 });
  }

  diagnostico() {
    return this.pedir<Diagnostico>("/diagnostico", { prazoMs: 3_000 });
  }

  playlists() {
    return this.pedir<PlaylistSalva[]>("/playlists");
  }

  salvarPlaylist(p: PlaylistSalva) {
    return this.pedir<PlaylistSalva>(`/playlists/${encodeURIComponent(p.id)}`, { method: "PUT", body: JSON.stringify(p) });
  }

  excluirPlaylist(id: string) {
    return this.pedir<void>(`/playlists/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  colecoes() {
    return this.pedir<Colecao[]>("/colecoes");
  }

  salvarColecao(c: Colecao) {
    return this.pedir<Colecao>(`/colecoes/${encodeURIComponent(c.id)}`, { method: "PUT", body: JSON.stringify(c) });
  }

  excluirColecao(id: string) {
    return this.pedir<void>(`/colecoes/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async tituloDoLink(link: string): Promise<string | null> {
    try {
      return (await this.pedir<Musica>(`/youtube/info?link=${encodeURIComponent(link)}`, { prazoMs: 15_000 })).titulo;
    } catch {
      return null;
    }
  }

  /** Lê vários links colados (ou playlists do YouTube) sem pôr nada na fila. */
  lerLinks(texto: string) {
    return this.pedir<Lote>("/youtube/lote", { method: "POST", body: JSON.stringify({ texto }), prazoMs: 180_000 });
  }

  /** O catálogo novo: as músicas do pedido, ou null se ele não entendeu (ou ainda não está pronto). */
  async buscarNoCatalogo(texto: string): Promise<{ musicas: Musica[]; total: number; fora?: boolean } | null> {
    try {
      const r = await this.pedir<{ musicas: Musica[]; total: number; fora?: boolean }>("/catalogo/buscar", {
        method: "POST",
        body: JSON.stringify({ texto }),
      });
      return r.musicas.length ? r : null;
    } catch (e) {
      if (e instanceof ErroDoFreddy && (e.status === 503 || e.status === 404)) return null;
      throw e;
    }
  }

  /** Busca livre: o melhor resultado, ou null se o YouTube não achou nada. */
  async buscarNoYoutube(texto: string): Promise<Musica | null> {
    try {
      return await this.pedir<Musica>("/youtube/buscar", { method: "POST", body: JSON.stringify({ texto }), prazoMs: 30_000 });
    } catch (e) {
      if (e instanceof ErroDoFreddy && e.status === 404) return null;
      throw e;
    }
  }
}

/** O Freddy em uso (null só enquanto o painel abre). */
export const freddy = criarArmazem<ApiFreddy | null>(null);

/** O bot do Discord (null = ainda não sabe). */
export const discord = criarArmazem<EstadoDiscord | null>(null);

/** O app acabou de ligar o backend: pergunta de pouquinho em pouquinho, pra abrir assim que ele responder. */
const TENTATIVAS = 600;
const ESPERA_ENTRE_TENTATIVAS_MS = 50;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Espera o Freddy responder (até uns 30 s: o app pode ter acabado de ligar
 * o backend). Não existe painel sem o Freddy: sem ele, a tela mostra o erro.
 */
export async function esperarFreddy(
  api: ApiFreddy,
  tentativas = TENTATIVAS,
  esperaMs = ESPERA_ENTRE_TENTATIVAS_MS,
): Promise<Saude | null> {
  for (let i = 0; i < tentativas; i++) {
    const saude = await api.saude();
    if (saude) return saude;
    if (i < tentativas - 1) await espera(esperaMs);
  }
  return null;
}

/** O painel e o backend são da mesma versão? (Senão, a tela avisa.) */
export function versoesBatem(saude: Pick<Saude, "versao">, painel = VERSAO_DO_PAINEL): boolean {
  return saude.versao === painel;
}
