/**
 * O dicionário de temas: tudo que dá pra filtrar, tirado das próprias músicas.
 * Nada aqui é uma lista fixa: tema novo do mestre ou do catálogo aparece
 * sozinho, com a conta e o grupo dele. E a conta de cada filtro (expressao.ts)
 * é feita em cima destas marcas.
 */

import { normalizar, normalizarGuardando } from "../comum/texto";
import type { Faixa } from "../comum/tipos";
import type { Vocabulario } from "./busca";
import { escrever, ler, type No, type Termo } from "./expressao";

export const GRUPOS_DE_TEMAS = [
  ["meus", "Meus temas"], ["cena", "Cena"], ["clima", "Clima"], ["cenario", "Lugar"], ["energia", "Energia"],
  ["genero", "Gênero"], ["instrumento", "Instrumento e voz"], ["tema", "Assunto"], ["ocasiao", "Ocasião"], ["epoca", "Época"],
  ["tipo", "Tipo de obra"], ["de", "De onde"], ["outros", "Outros"],
] as const;
export type GrupoDeTema = (typeof GRUPOS_DE_TEMAS)[number][0];

export interface Tema {
  chave: string;
  nome: string;
  grupo: GrupoDeTema;
  quantas: number;
}

export const LETRA_CANTADA = "letra cantada";
const SEM_TEMA = "nao classificado";
const nomeDoTema = (tema: string) => tema.replace(/^rpg: ?/i, "");
export const chaveDoTema = (tema: string) => normalizarGuardando(tema).replace(/^rpg: ?/, "");
const nomesDaEnergia = (n: number) => [`energia ${n}`, n <= 2 ? "energia baixa" : n === 3 ? "energia média" : "energia alta"];

/** O texto contém essas palavras inteiras ("zelda" em "The Legend of Zelda", mas não "ar" em "Mar"). */
function temPalavra(texto: string, alvo: string): boolean {
  for (let i = texto.indexOf(alvo); i >= 0; i = texto.indexOf(alvo, i + 1)) {
    const letra = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
    if (!letra(texto[i - 1]) && !letra(texto[i + alvo.length])) return true;
  }
  return false;
}

export type ComoBusca = "tema" | "sinonimo" | "texto";

export class Dicionario {
  readonly temas = new Map<string, Tema>();
  private readonly marcas = new Map<Faixa, Set<string>>();

  /** `grupos`: o que o catálogo diz de cada tema (chave → grupo). */
  constructor(
    readonly faixas: Faixa[],
    private readonly vocabulario: Vocabulario,
    grupos: Record<string, string> = {},
  ) {
    for (const f of faixas) {
      const desta = new Set<string>();
      const por = (tema: string, grupo: GrupoDeTema | null) => {
        const c = chaveDoTema(tema);
        if (!c || desta.has(c)) return;
        desta.add(c);
        const ja = this.temas.get(c);
        if (ja) ja.quantas++;
        else {
          const doCatalogo = Object.hasOwn(grupos, c) ? (grupos[c] as GrupoDeTema) : null;
          const novo = doCatalogo ?? grupo ?? (tema.startsWith("rpg:") ? "cena" : /^anos \d/.test(c) ? "epoca" : "outros");
          this.temas.set(c, { chave: c, nome: nomeDoTema(tema), grupo: novo, quantas: 1 });
        }
      };
      for (const t of f.temas) por(t, null);
      for (const t of f.ficha?.marcas ?? []) por(t, null);
      for (const t of f.categorias ?? []) por(t, null);
      if (f.ficha?.canto) por(LETRA_CANTADA, "instrumento");
      if (f.ficha?.energia) for (const t of nomesDaEnergia(f.ficha.energia)) por(t, "energia");
      if (f.origem.nome) por(f.origem.nome, "de");
      if (f.origem.tipo) por(f.origem.tipo, "tipo");
      this.marcas.set(f, desta);
    }
  }

  conhece = (chave: string) => this.temas.has(chave);
  ler = (texto: string) => ler(texto, this.conhece);
  marcasDe = (f: Faixa): ReadonlySet<string> => this.marcas.get(f) ?? new Set();

  /** Como um termo procura: num tema, num sinônimo ("porrada" → combate) ou no nome da música. */
  comoBusca(t: Termo): ComoBusca {
    const c = chaveDoTema(t.texto);
    if (t.campo === "nome" || t.campo === "de") return "texto";
    if (this.temas.has(c)) return "tema";
    return !t.campo && this.vocabulario.sinonimos.has(c) ? "sinonimo" : "texto";
  }

  /** O teste pronto pra rodar em milhares de músicas. */
  compilar(no: No | null): (f: Faixa) => boolean {
    if (!no) return () => true;
    if (no.op === "sem") {
      const dentro = this.compilar(no.filho);
      return (f) => !dentro(f);
    }
    if (no.op !== "termo") {
      const testes = no.filhos.map((f) => this.compilar(f));
      return no.op === "e" ? (f) => testes.every((t) => t(f)) : (f) => testes.some((t) => t(f));
    }
    const c = chaveDoTema(no.texto);
    const cru = normalizar(no.texto);
    const naOrigem = (f: Faixa) => temPalavra(normalizar(f.origem.nome), cru);
    if (no.campo === "nome") return (f) => normalizar(f.nome).includes(cru);
    if (no.campo === "de") return naOrigem;
    const como = this.comoBusca(no);
    if (como === "tema") {
      // "zelda" é apelido de uma obra e pedaço do nome de outras: vale pras duas.
      const obra = this.temas.get(c)!.grupo === "de" && !no.campo;
      return (f) => this.marcasDe(f).has(c) || (obra && naOrigem(f));
    }
    if (como === "sinonimo") {
      const categorias = [...this.vocabulario.sinonimos.get(c)!].map(chaveDoTema);
      return (f) => categorias.some((x) => this.marcasDe(f).has(x));
    }
    if (no.campo === "tema") return (f) => [...this.marcasDe(f)].some((m) => m.includes(c));
    return (f) => normalizar(f.nome).includes(cru) || naOrigem(f);
  }

  /** Quantas destas músicas têm cada tema (o que sobra se juntar com "e"). */
  contar(faixas: Faixa[]): Map<string, number> {
    const contas = new Map<string, number>();
    for (const f of faixas) for (const m of this.marcasDe(f)) contas.set(m, (contas.get(m) ?? 0) + 1);
    return contas;
  }

  /** Os temas que combinam com o que foi digitado: primeiro o igual, depois o que começa, o resto pela conta. */
  procurar(texto: string, { grupo, contas, maximo = Infinity }: { grupo?: GrupoDeTema; contas?: Map<string, number>; maximo?: number } = {}): Tema[] {
    const alvo = chaveDoTema(texto);
    const achados: [nota: number, tema: Tema][] = [];
    for (const t of this.temas.values()) {
      if ((grupo && t.grupo !== grupo) || t.chave === SEM_TEMA) continue;
      const i = t.chave.indexOf(alvo);
      if (i < 0) continue;
      const nota = !alvo ? 0 : t.chave === alvo ? 3 : i === 0 ? 2 : t.chave[i - 1] === " " ? 1 : 0;
      achados.push([nota, contas ? { ...t, quantas: contas.get(t.chave) ?? 0 } : t]);
    }
    achados.sort((a, b) => b[0] - a[0] || b[1].quantas - a[1].quantas || a[1].nome.localeCompare(b[1].nome));
    return achados.slice(0, maximo).map(([, t]) => t);
  }
}

/** O texto que a tela guarda: reescrito com aspas, pra valer igual mesmo se um tema sumir. */
export const arrumarTexto = (texto: string, dicionario: Dicionario) => escrever(dicionario.ler(texto));
