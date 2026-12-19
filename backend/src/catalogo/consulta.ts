/**
 * Consulta no catálogo: entende o pedido em português e acha as músicas.
 *
 * "toca um modão de 2024 pra um churrasco e depois um pagode" vira duas
 * partes; cada parte é uma lista de grupos (um por expressão reconhecida:
 * "modão" → sertanejo raiz/romântico/sofrido, "2024" → época, "churrasco" →
 * ocasião). Uma música entra se satisfaz todo grupo forte (AND); dentro do
 * grupo, qualquer alvo serve (OR). "sem"/"nada de"/"não" negam o grupo
 * seguinte; "ou" separa ramos alternativos. Palavra que não é gíria nem nome
 * de gênero/obra/artista vira texto livre, buscado no título/obra/artista.
 *
 * Ocasião bate de dois jeitos: a música marcada com ela, ou o perfil da
 * ocasião (gênero que combina, energia na faixa, nenhum clima a evitar).
 *
 * Lógica pura, sem rede nem som (plano: docs/etapas/banco-fredify.md).
 */

import { DatabaseSync } from "./sqlite";
import { comecoDePalavra, normalizar, palavra } from "@painel/comum/texto";
import { chave } from "./compilar";

const MAX_PALAVRAS_NA_EXPRESSAO = 6;
export const PESO_FORTE = 0.6; // grupo com algum alvo de peso >= isso filtra; abaixo, só pontua

const SEPARA_PARTES = palavra("e depois|depois disso|depois|e em seguida|em seguida|e entao|e ai", "gu");
const OU_RE = palavra("ou", "gu");
const ANO_RE = /^(19|20)\d{2}$/;
const NEGACAO = new Set(["sem", "nao", "menos", "nada"]);
const ENCHIMENTO = new Set([
  "toca", "toque", "tocar", "coloca", "coloque", "colocar", "bota", "bote", "poe", "ponha", "manda",
  "solta", "quero", "queria", "ouvir", "escutar", "me", "ai", "por", "favor", "pf", "pfv", "agora",
  "musica", "musicas", "som", "sons", "faixa", "faixas", "cancao", "trilha", "algo", "alguma",
  "algum", "umas", "uns", "uma", "um", "de", "do", "da", "dos", "das", "a", "o", "as", "os", "e",
  "para", "pra", "pro", "pros", "pras", "com", "no", "na", "nos", "nas", "em", "tipo", "bem",
  "muito", "mais", "clima", "cena", "hora", "estilo", "vibe", "que", "seja", "so", "aquele",
  "aquela", "aqueles", "aquelas", "esse", "essa", "isso", "lista", "playlist", "seleção", "selecao",
  "sessao", "mesa", "momento", "parte", "galera", "jogadores", "players", "gente",
]);
// Gêneros (famílias) que contam como "brasileira" quando a música não diz o idioma.
const FAMILIAS_BR = [
  "mpb", "samba", "sertanejo", "forro", "axe", "brega", "regional-br", "funk-br",
  "rap-nacional", "trap-nacional", "rock-nacional", "pop-nacional", "reggae-nacional",
  "soul-brasileiro", "trilha-de-novela", "musica-catolica",
];

export interface Alvo {
  tipo: string;
  alvo: string;
  peso: number;
}

export interface Grupo {
  texto: string;
  alvos: Alvo[];
  negado: boolean;
}

const forte = (g: Grupo) => g.negado || Math.max(...g.alvos.map((a) => a.peso)) >= PESO_FORTE;

export interface Ramo {
  grupos: Grupo[];
  livre: string[];
}

export interface Parte {
  texto: string;
  ramos: Ramo[];
}

/** 'tipo:alvo' (com '!' na frente se negado) de todos os ramos: pra teste e depuração. */
export function alvosDaParte(parte: Parte): Set<string> {
  const saida = new Set<string>();
  for (const r of parte.ramos) for (const g of r.grupos) for (const a of g.alvos) saida.add(`${g.negado ? "!" : ""}${a.tipo}:${a.alvo}`);
  return saida;
}

export interface Achado {
  musica: string;
  pontos: number;
}

export interface Resposta {
  parte: Parte;
  achados: Achado[];
  aproximado: boolean; // nenhuma música satisfez tudo: devolveu as que chegaram mais perto
  ignorado: string[]; // palavras que não ajudaram em nada
}

/** Uma música do catálogo na memória (as colunas da tabela `musica` + o que é dela). */
export interface MusicaDoCatalogo {
  id: string;
  titulo: string;
  ano: number | null;
  duracao: number | null;
  idioma: string | null;
  obra: string | null;
  energia: number | null;
  animacao: number | null;
  tem_voz: number;
  canta_junto: number;
  ao_vivo: number;
  explicita: number;
  popularidade: number;
  essencial: number;
  lote: string;
  revisar: number;
  estavel: number | null;
  generos: Map<string, number>; // com os pais: a música de 'piseiro' também é 'forro'
  tags: Map<string, number>;
  artistas: Set<string>;
}

interface Perfil {
  generos: string;
  energia_min: number;
  energia_max: number;
  voz: string;
  climas_combinam: string;
  climas_evitar: string;
  estavel: string;
}

const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** O catalogo.db carregado na memória (10 mil músicas cabem folgado). */
export class Catalogo {
  palavras = new Map<string, Alvo[]>();
  pai = new Map<string, string | null>();
  perfis = new Map<string, Perfil>();
  musicas = new Map<string, MusicaDoCatalogo>();
  texto = new Map<string, string>();

  constructor(caminho: string) {
    const con = new DatabaseSync(caminho, { readOnly: true });
    try {
      this.carregar(con);
    } finally {
      con.close();
    }
  }

  private carregar(con: DatabaseSync): void {
    const linhas = <T>(sql: string) => con.prepare(sql).all() as T[];
    for (const r of linhas<Alvo & { palavra: string }>("SELECT palavra, tipo, alvo, peso FROM palavra")) {
      const alvo = { tipo: r.tipo, alvo: r.alvo, peso: r.peso };
      const lista = this.palavras.get(r.palavra);
      if (lista) lista.push(alvo);
      else this.palavras.set(r.palavra, [alvo]);
    }
    for (const r of linhas<{ id: string; pai: string | null }>("SELECT id, pai FROM genero")) this.pai.set(r.id, r.pai);
    for (const r of linhas<Perfil & { ocasiao: string }>("SELECT * FROM ocasiao_perfil")) this.perfis.set(r.ocasiao, { ...r });
    for (const r of linhas<MusicaDoCatalogo>("SELECT * FROM musica")) {
      this.musicas.set(r.id, { ...r, generos: new Map(), tags: new Map(), artistas: new Set() });
    }
    for (const r of linhas<{ musica: string; genero: string; peso: number }>("SELECT * FROM musica_genero")) {
      const generos = this.musicas.get(r.musica)!.generos;
      for (const g of this.linhagem(r.genero)) generos.set(g, Math.max(generos.get(g) ?? 0, r.peso));
    }
    for (const r of linhas<{ musica: string; tag: string; peso: number }>("SELECT * FROM musica_tag")) {
      this.musicas.get(r.musica)!.tags.set(r.tag, r.peso);
    }
    for (const r of linhas<{ musica: string; artista: string }>("SELECT * FROM musica_artista")) {
      this.musicas.get(r.musica)!.artistas.add(r.artista);
    }
    for (const r of linhas<Record<string, string>>("SELECT * FROM busca")) {
      this.texto.set(r.musica, normalizar([r.titulo, r.artista, r.obra].join(" ")));
    }
  }

  linhagem(genero: string | null | undefined): string[] {
    const saida: string[] = [];
    while (genero) {
      saida.push(genero);
      genero = this.pai.get(genero);
    }
    return saida;
  }

  // ---------- entender ----------

  interpretar(pedido: string): Parte[] {
    const partes: Parte[] = [];
    for (const pedaco of normalizar(pedido).split(SEPARA_PARTES)) {
      const ramos = pedaco.split(OU_RE).map((r) => this.ramo(r)).filter((r) => r.grupos.length || r.livre.length);
      if (ramos.length) partes.push({ texto: pedaco.trim(), ramos });
    }
    return partes;
  }

  private ramo(texto: string): Ramo {
    const tokens = chave(texto).split(" ").filter(Boolean);
    const ramo: Ramo = { grupos: [], livre: [] };
    let negar = false;
    let i = 0;
    while (i < tokens.length) {
      let achou: { expr: string; alvos: Alvo[]; n: number } | null = null;
      for (let n = Math.min(MAX_PALAVRAS_NA_EXPRESSAO, tokens.length - i); n > 0; n--) {
        const expr = tokens.slice(i, i + n).join(" ");
        const alvos = this.palavras.get(expr);
        if (alvos && !ENCHIMENTO.has(expr)) {
          achou = { expr, alvos: [...alvos], n };
          break;
        }
      }
      const tok = tokens[i];
      if (!achou && ANO_RE.test(tok)) achou = { expr: tok, alvos: [{ tipo: "epoca", alvo: `${tok}-${tok}`, peso: 1.0 }], n: 1 };
      if (achou) {
        ramo.grupos.push({ texto: achou.expr, alvos: achou.alvos, negado: negar });
        negar = false;
        i += achou.n;
        continue;
      }
      if (NEGACAO.has(tok)) negar = true;
      else if (!ENCHIMENTO.has(tok) && tok.length > 1) ramo.livre.push(tok);
      i += 1;
    }
    return ramo;
  }

  // ---------- casar ----------

  /** Quanto a música m satisfaz o alvo (0 = nada). */
  forca(m: MusicaDoCatalogo, a: Alvo): number {
    const { tipo: t, alvo } = a;
    if (t === "genero") {
      const peso = m.generos.get(alvo);
      if (peso !== undefined) return a.peso * peso;
      // Parente próximo (mesmo pai): "modão" de 2024 não existe, mas sertanejo de 2024 sim.
      // Vale no limite do "cumpre", e sempre perde pra quem é do gênero pedido.
      const pai = this.pai.get(alvo);
      return pai && m.generos.has(pai) ? a.peso * PESO_FORTE : 0;
    }
    if (t === "clima" || t === "tema" || t === "instrumento" || t === "cenario") return a.peso * (m.tags.get(alvo) ?? 0);
    if (t === "ocasiao") {
      const peso = m.tags.get(alvo);
      if (peso !== undefined) return a.peso * peso;
      return a.peso * 0.7 * this.cabeNoPerfil(m, alvo);
    }
    if (t === "obra") return m.obra === alvo ? a.peso : 0;
    if (t === "artista") return m.artistas.has(alvo) ? a.peso : 0;
    if (t === "epoca") return naEpoca(m.ano, alvo) ? a.peso : 0;
    if (t === "campo") return this.campo(m, alvo) ? a.peso : 0;
    return 0;
  }

  private cabeNoPerfil(m: MusicaDoCatalogo, ocasiao: string): number {
    const p = this.perfis.get(ocasiao);
    if (!p || m.energia === null) return 0;
    if (!p.generos.split("|").some((g) => m.generos.has(g))) return 0;
    if (!(p.energia_min <= m.energia && m.energia <= p.energia_max)) return 0;
    if ((p.voz === "sim" && !m.tem_voz) || (p.voz === "nao" && m.tem_voz)) return 0;
    if (p.estavel === "sim" && m.estavel === 0) return 0; // tem susto/pico: não serve pra fundo
    if (p.climas_evitar.split("|").some((c) => (m.tags.get(c) ?? 0) >= 0.8)) return 0;
    const combina = p.climas_combinam.split("|").reduce((soma, c) => soma + (m.tags.get(c) ?? 0), 0);
    if (!combina) return 0; // gênero e energia certos mas nenhum clima da ocasião: não basta
    return Math.min(1.0, 0.5 + 0.5 * combina);
  }

  private campo(m: MusicaDoCatalogo, campo: string): boolean {
    const brasileira = m.idioma === "pt" || (m.idioma === null && FAMILIAS_BR.some((g) => m.generos.has(g)));
    switch (campo) {
      case "popularidade-alta": return m.popularidade >= 70;
      case "essencial": return Boolean(m.essencial);
      case "canta-junto": return Boolean(m.canta_junto);
      case "ao-vivo": return Boolean(m.ao_vivo);
      case "acustico": return m.tags.has("violao") || m.tags.has("piano");
      case "sem-voz": return !m.tem_voz;
      case "com-voz": return Boolean(m.tem_voz);
      case "nao-explicita": return !m.explicita;
      case "brasileira": return brasileira;
      case "internacional": return !brasileira;
      case "estavel": return m.estavel === 1;
      default: return false;
    }
  }

  // ---------- buscar ----------

  /** `aceita` deixa de fora as músicas que não podem entrar (o modo Mesa). */
  buscar(pedido: string, limite = 15, aceita?: (musica: string) => boolean): Resposta[] {
    return this.interpretar(pedido).map((p) => this.buscarParte(p, limite, aceita));
  }

  private buscarParte(parte: Parte, limite: number, aceita?: (musica: string) => boolean): Resposta {
    const melhor = new Map<string, number>();
    let aproximadoEmTodos = true;
    const ignorado: string[] = [];
    for (const ramo of parte.ramos) {
      let livre = this.padroes(ramo.livre);
      if (livre.length && ![...this.musicas.keys()].some((mid) => this.textoBate(mid, livre))) {
        ignorado.push(...ramo.livre);
        livre = [];
      }
      const { pontos, exato } = this.pontuar(ramo.grupos, livre, aceita);
      aproximadoEmTodos &&= !exato;
      for (const [mid, p] of pontos) melhor.set(mid, Math.max(melhor.get(mid) ?? 0, p));
    }
    const ordem = [...melhor].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, limite);
    return {
      parte,
      achados: ordem.map(([musica, p]) => ({ musica, pontos: Math.round(p * 1000) / 1000 })),
      aproximado: aproximadoEmTodos && ordem.length > 0,
      ignorado,
    };
  }

  /** Cada palavra livre como "começo de palavra" no texto da música. */
  private padroes(palavras: string[]): RegExp[] {
    return palavras.map((p) => comecoDePalavra(escapar(p), "u"));
  }

  private textoBate(mid: string, padroes: RegExp[]): boolean {
    const texto = this.texto.get(mid) ?? "";
    return padroes.every((p) => p.test(texto));
  }

  private pontuar(grupos: Grupo[], livre: RegExp[], aceita?: (musica: string) => boolean): { pontos: Map<string, number>; exato: boolean } {
    const exigidos = new Set(grupos.filter((g) => forte(g) && !g.negado));
    const negados = grupos.filter((g) => g.negado);
    const maiorForca = (m: MusicaDoCatalogo, g: Grupo) => Math.max(...g.alvos.map((a) => this.forca(m, a)));
    const candidatos: { cumpridos: number; pontos: number; mid: string }[] = [];
    for (const [mid, m] of this.musicas) {
      if (aceita && !aceita(mid)) continue;
      if (livre.length && !this.textoBate(mid, livre)) continue;
      if (negados.some((g) => maiorForca(m, g) >= 0.4)) continue;
      let pontos = 0;
      let cumpridos = 0;
      for (const g of grupos) {
        if (g.negado) continue;
        const f = maiorForca(m, g);
        if (f <= 0) continue;
        pontos += f;
        // Só "cumpre" o pedido quem bate num alvo forte do grupo: "modão" também
        // aponta de leve pra clima sofrido, e um pagode sofrido não é modão.
        if (exigidos.has(g) && f >= PESO_FORTE) {
          cumpridos += 1;
          // Gênero dito com todas as letras pesa mais que o resto na hora do
          // "não achei tudo": "lofi pra estudar" sem lofi de estudo devolve lofi.
          if (g.alvos.some((a) => a.tipo === "genero" && a.peso >= PESO_FORTE && m.generos.has(a.alvo))) cumpridos += 0.5;
        }
      }
      if (!grupos.length && !livre.length) continue;
      pontos += (0.2 * m.popularidade) / 100 + (livre.length ? 1.0 : 0);
      candidatos.push({ cumpridos, pontos, mid });
    }
    const pontos = new Map<string, number>();
    if (!candidatos.length) return { pontos, exato: false };
    if (!exigidos.size) {
      for (const c of candidatos) if (c.pontos > 0.2 || livre.length) pontos.set(c.mid, c.pontos);
      return { pontos, exato: true };
    }
    const maximo = Math.max(...candidatos.map((c) => c.cumpridos));
    if (maximo === 0) return { pontos, exato: false };
    for (const c of candidatos) if (c.cumpridos === maximo) pontos.set(c.mid, c.pontos);
    return { pontos, exato: Math.trunc(maximo) === exigidos.size };
  }
}

function naEpoca(ano: number | null, epoca: string): boolean {
  if (ano === null) return false;
  if (epoca.startsWith("ate-")) return ano <= Number(epoca.slice(4));
  if (epoca.startsWith("ultimos-")) {
    const [, n, unidade] = epoca.split("-");
    return ano >= new Date().getFullYear() - (unidade === "anos" ? Number(n) - 1 : 1);
  }
  const [ini, fim] = epoca.split("-").map(Number);
  return ini <= ano && ano <= fim;
}
