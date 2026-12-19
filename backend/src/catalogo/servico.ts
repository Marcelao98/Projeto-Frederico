/**
 * O catálogo dentro do app: responde pedidos com músicas prontas pra fila.
 *
 * O app empacotado já traz o catalogo.db montado (`dbPronto`): é só abrir. Sem
 * ele (rodando do código, ou se o arquivo não abrir), o banco é montado dos CSV
 * (acervo/catalogo/, uns 2 s) na pasta do mestre, e refeito quando os CSV ou a
 * versão mudam. Se algo der errado, o
 * Freddy continua funcionando com o acervo antigo: `pronto` fica false.
 *
 * A música e o link são coisas separadas no catálogo (musica × fonte). Aqui é
 * onde o link é escolhido: a melhor fonte viva da música (oficial primeiro).
 * A fila recebe {titulo, link, faixaId}: o `faixaId` é o id da música no
 * catálogo, pra um dia trocar o link sem perder a música.
 */

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "./sqlite";
import type { Faixa, Ficha, Musica } from "@painel/comum/tipos";
import { sortear } from "@painel/navegador/busca";
import { fichaDasCategorias, marcasDasCategorias } from "@painel/navegador/filtro";
import { cabeNaMesa, combinaComMesa, type EstadoDaMesa } from "@painel/navegador/imersao";
import { registro, textoDoErro } from "../registro";
import { VERSAO } from "../versao";
import { compilar } from "./compilar";
import { Catalogo } from "./consulta";

const log = registro("freddy.catalogo");

export const MAX_POR_PEDIDO = 15; // igual ao acervo antigo (MAX_RESULTADOS_DA_BUSCA)
const FOLGA_DE_PONTOS = 0.35; // quem fica até isso abaixo da melhor entra no sorteio
const TAMANHO_DO_SORTEIO = 60;

// Tag do catálogo -> categoria do acervo antigo (vocabulario.json), pros filtros do painel.
export const CATEGORIA_DA_TAG: Record<string, string> = {
  triste: "triste", melancolico: "triste", calmo: "calmo", contemplativo: "calmo",
  aconchegante: "calmo", tenso: "tenso", epico: "epico", heroico: "epico",
  empolgante: "emocionante", aventureiro: "emocionante", sombrio: "sombrio",
  assustador: "terror", misterioso: "misterio", magico: "magico", sonhador: "magico",
  sagrado: "sagrado", alegre: "alegre", festivo: "alegre", esperancoso: "esperancoso",
  engracado: "engracado", dramatico: "dramatico", romantico: "romantico",
  nostalgico: "nostalgico", saudade: "nostalgico",
  "rpg-combate": "combate", "rpg-perseguicao": "combate", "rpg-chefe": "chefe",
  "rpg-terror": "terror", "rpg-misterio": "misterio", "rpg-corte": "nobreza",
  "rpg-cidade": "cidade", "rpg-taverna": "cidade", "rpg-exploracao": "exploracao",
  "rpg-viagem": "exploracao", "rpg-masmorra": "masmorra", "rpg-descanso": "descanso",
  "rpg-vilao": "vilao", "rpg-final": "final", "rpg-abertura": "abertura",
  "rpg-ritual": "sagrado", "rpg-humor": "engracado", "rpg-drama": "dramatico",
  floresta: "natureza", campo: "natureza", montanha: "natureza", mar: "natureza",
  pantano: "natureza", ceu: "natureza", neve: "natureza",
  castelo: "nobreza", caverna: "masmorra", cemiterio: "terror",
};

interface Carregado {
  cat: Catalogo;
  nomes: Map<string, string>; // música → o artista principal (ou a obra)
  fontes: Map<string, string>; // música → o melhor link vivo
  obras: Map<string, string>; // obra → nome
  rotulos: {
    tag: Map<string, string>;
    genero: Map<string, string>;
    tipoObra: Map<string, string>;
    apelidos: Map<string, string[]>;
  };
  gavetas: Map<string, string>; // tag → clima, cenario, ocasiao...
  nomesDosFiltros: Record<string, string>; // tag ou família de gênero → o nome na tela
}

// Catálogo já carregado neste processo (mesmos CSV, mesma versão): não recompila.
const JA_CARREGADO = new Map<string, Carregado>();

export interface ResultadoDaBusca {
  musicas: Musica[];
  total: number;
  entendeu: boolean;
  /** Alguma parte do pedido só foi atendida pela metade. */
  aproximado?: boolean;
  /** No modo Mesa: o que atende o pedido está fora da mesa (é oferta, não pra tocar direto). */
  fora?: boolean;
}

export class CatalogoDoApp {
  private dentro: Carregado | null = null;
  private faixas: Faixa[] | null = null;
  private readonly fichas = new Map<string, Ficha>();
  erro: string | null = null;
  private avisarTentado!: () => void;
  /** Resolve quando a primeira carga termina, dando certo (`pronto`) ou não (`erro`). */
  readonly tentado = new Promise<void>((resolver) => (this.avisarTentado = resolver));

  constructor(
    readonly pastaCsv: string,
    readonly arquivoDb: string,
    /** O banco já montado que vem no app (null ou arquivo que não existe = monta dos CSV). */
    readonly dbPronto: string | null = null,
  ) {}

  get cat(): Catalogo | null {
    return this.dentro?.cat ?? null;
  }

  get pronto(): boolean {
    return this.dentro !== null;
  }

  get quantas(): number {
    return this.dentro?.fontes.size ?? 0;
  }

  private carimbo(): string {
    const partes = [VERSAO];
    for (const nome of readdirSync(this.pastaCsv).filter((n) => n.endsWith(".csv")).sort()) {
      const s = statSync(join(this.pastaCsv, nome));
      partes.push(`${nome}:${s.size}:${Math.trunc(s.mtimeMs / 1000)}`);
    }
    return partes.join("|");
  }

  /** Compila (se precisar) e carrega, tudo aqui mesmo. Nunca lança erro: guarda em `erro`. */
  preparar(): void {
    if (this.abrirPronto()) return;
    try {
      const passo = this.comecar();
      if (passo.precisaCompilar) this.conferirErros(compilar(this.pastaCsv, this.arquivoDb).erros);
      this.terminar(passo);
    } catch (e) {
      this.falhou(e);
    }
  }

  /**
   * O mesmo, com a compilação (uns 2 s) feita por fora: o servidor liga o
   * compilador em outro processo pra não ficar surdo enquanto isso.
   * `compilarFora` devolve os erros dos CSV.
   */
  async prepararFora(compilarFora: (pastaCsv: string, arquivoDb: string) => Promise<string[]>): Promise<void> {
    if (this.abrirPronto()) return;
    try {
      const passo = this.comecar();
      if (passo.precisaCompilar) this.conferirErros(await compilarFora(this.pastaCsv, this.arquivoDb));
      this.terminar(passo);
    } catch (e) {
      this.falhou(e);
    }
  }

  /** Abre o banco que veio montado no app. Se não der, devolve false e o dos CSV assume. */
  private abrirPronto(): boolean {
    if (!this.dbPronto || !existsSync(this.dbPronto)) return false;
    try {
      this.usar(this.dbPronto, this.dbPronto);
      return true;
    } catch (e) {
      log.aviso(`o catálogo que veio no app não abriu (${textoDoErro(e)}); vou montar dos CSV`);
      return false;
    }
  }

  private comecar() {
    if (!existsSync(this.pastaCsv) || !statSync(this.pastaCsv).isDirectory()) throw new Error(`não achei ${this.pastaCsv}`);
    const carimbo = this.carimbo();
    const memoria = `${this.pastaCsv}\n${carimbo}`;
    const marca = this.arquivoDb.replace(/\.[^./\\]*$/, "") + ".carimbo";
    const velho = existsSync(marca) ? readFileSync(marca, "utf-8") : "";
    const precisaCompilar = !JA_CARREGADO.has(memoria) && (velho !== carimbo || !existsSync(this.arquivoDb));
    return { carimbo, memoria, marca, precisaCompilar };
  }

  private conferirErros(erros: string[]): void {
    if (erros.length) throw new Error(`${erros.length} erros nos CSV, o primeiro: ${erros[0]}`);
  }

  private terminar(passo: { carimbo: string; memoria: string; marca: string; precisaCompilar: boolean }): void {
    if (passo.precisaCompilar) writeFileSync(passo.marca, passo.carimbo, "utf-8");
    this.usar(passo.memoria, this.arquivoDb);
  }

  private usar(memoria: string, arquivoDb: string): void {
    let dentro = JA_CARREGADO.get(memoria);
    if (!dentro) JA_CARREGADO.set(memoria, (dentro = this.carregar(arquivoDb)));
    this.faixas = null;
    this.fichas.clear();
    this.dentro = dentro;
    this.erro = null;
    this.avisarTentado();
    log.info(`catálogo pronto: ${this.quantas} músicas`);
  }

  /** Sem catálogo o Freddy segue com o acervo antigo. */
  private falhou(e: unknown): void {
    this.dentro = null;
    this.erro = textoDoErro(e);
    this.avisarTentado();
    log.aviso(`catálogo fora do ar (${this.erro}); sigo com o acervo antigo`);
  }

  private carregar(arquivoDb: string): Carregado {
    const cat = new Catalogo(arquivoDb);
    const con = new DatabaseSync(arquivoDb, { readOnly: true });
    try {
      const linhas = <T>(sql: string) => con.prepare(sql).all() as T[];
      const pares = (sql: string, minusculo = false) =>
        new Map(linhas<{ k: string; v: string }>(sql).map((r) => [r.k, minusculo ? r.v.toLowerCase() : r.v]));
      const artista = pares("SELECT id AS k, nome AS v FROM artista");
      const obras = pares("SELECT id AS k, nome AS v FROM obra");
      const apelidos = new Map<string, string[]>();
      for (const r of linhas<{ palavra: string; alvo: string }>("SELECT palavra, alvo FROM palavra WHERE tipo = 'obra'")) {
        const lista = apelidos.get(r.alvo);
        if (lista) lista.push(r.palavra);
        else apelidos.set(r.alvo, [r.palavra]);
      }
      const principal = new Map<string, string>();
      for (const r of linhas<{ musica: string; artista: string }>(
        "SELECT musica, artista FROM musica_artista ORDER BY papel = 'principal' DESC",
      )) {
        if (!principal.has(r.musica)) principal.set(r.musica, artista.get(r.artista) ?? "");
      }
      const fontes = new Map<string, string>();
      for (const r of linhas<{ musica: string; endereco: string }>(
        "SELECT musica, endereco FROM fonte WHERE viva = 1 AND tipo LIKE 'youtube%' ORDER BY oficial DESC",
      )) {
        if (!fontes.has(r.musica)) fontes.set(r.musica, r.endereco);
      }
      const nomes = new Map<string, string>();
      for (const [mid, m] of cat.musicas) nomes.set(mid, principal.get(mid) || (obras.get(m.obra ?? "") ?? ""));
      return {
        cat,
        nomes,
        fontes,
        obras,
        rotulos: {
          tag: pares("SELECT id AS k, nome AS v FROM tag", true),
          genero: pares("SELECT id AS k, nome AS v FROM genero", true),
          tipoObra: pares("SELECT id AS k, tipo AS v FROM obra"),
          apelidos,
        },
        gavetas: pares("SELECT id AS k, gaveta AS v FROM tag"),
        nomesDosFiltros: Object.fromEntries([
          ...pares("SELECT id AS k, nome AS v FROM tag WHERE gaveta IN ('clima', 'cenario', 'ocasiao')"),
          ...pares("SELECT id AS k, nome AS v FROM genero WHERE pai IS NULL OR pai = ''"),
        ]),
      };
    } finally {
      con.close();
    }
  }

  /**
   * As músicas do catálogo no formato de faixa do acervo (o que os modos Acervo e
   * Playlist do painel mostram). Fora: as do RPG antigo (já estão no acervo) e as sem
   * link vivo. Temas = os nomes das tags, gêneros e a década; as categorias vêm das
   * tags (mesmos nomes do vocabulário do acervo).
   */
  faixasParaAcervo(jaTem: Set<string> = new Set()): Faixa[] {
    if (!this.dentro) return [];
    this.faixas ??= this.montarFaixas(this.dentro);
    return this.faixas.filter((f) => !jaTem.has(f.id));
  }

  private montarFaixas({ cat, rotulos }: Carregado): Faixa[] {
    const faixas: Faixa[] = [];
    for (const [mid, m] of cat.musicas) {
      if (m.lote === "rpg-legado") continue;
      const naFila = this.musica(mid);
      if (!naFila) continue;
      const tags = [...m.tags.keys()];
      const temas = [
        ...tags.map((t) => rotulos.tag.get(t) ?? t),
        ...[...m.generos.keys()].map((g) => rotulos.genero.get(g) ?? g),
      ];
      if (m.ano) temas.push(m.ano < 2000 ? `anos ${String(m.ano)[2]}0` : `anos ${Math.floor(m.ano / 10) * 10}`);
      temas.push(...(rotulos.apelidos.get(m.obra ?? "") ?? []));
      if (m.tem_voz === 0) temas.push("instrumental");
      const categorias = [...new Set(tags.map((t) => CATEGORIA_DA_TAG[t]).filter(Boolean))].sort();
      faixas.push({
        id: mid,
        nome: naFila.titulo,
        link: naFila.link,
        escopo: "faixa_individual",
        origem: { nome: naFila.origem ?? "", tipo: m.obra ? (rotulos.tipoObra.get(m.obra) ?? "jogo") : "artista" },
        temas: [...new Set(temas)],
        categorias,
        ficha: this.ficha(mid),
      });
    }
    return faixas;
  }

  /** As marcas da música, pros filtros e pro modo Mesa; undefined se o catálogo não conhece. */
  ficha(mid: string): Ficha | undefined {
    const m = this.dentro?.cat.musicas.get(mid);
    if (!this.dentro || !m) return undefined;
    const { gavetas, cat } = this.dentro;
    const tags = [...m.tags.keys()];
    const da = (gaveta: string) => tags.filter((t) => gavetas.get(t) === gaveta);
    const ocasioes = da("ocasiao");
    const cenas = ocasioes.filter((t) => t.startsWith("rpg-"));
    const generos = new Set(m.generos.keys());
    return {
      cenas,
      climas: da("clima"),
      lugares: da("cenario"),
      ocasioes: ocasioes.filter((t) => !t.startsWith("rpg-")),
      generos: [...generos].filter((g) => !cat.pai.get(g)),
      energia: m.energia,
      canto: Boolean(m.tem_voz) && !m.tags.has("coral"),
      mesa: combinaComMesa({ generos, temCena: cenas.length > 0, temVoz: Boolean(m.tem_voz) }),
    };
  }

  /**
   * A faixa do acervo antigo com a ficha do catálogo. Se o mestre mudou os
   * temas, as cenas e os climas saem dos temas dele. Faixa que a mesa ensinou
   * só tem as categorias, e sempre cabe na mesa.
   */
  comFicha(faixa: Faixa, temasDoMestre = false): Faixa {
    const ficha = this.ficha(faixa.id);
    const categorias = faixa.categorias ?? [];
    if (!ficha) return { ...faixa, ficha: fichaDasCategorias(categorias) };
    return { ...faixa, ficha: temasDoMestre ? { ...ficha, ...marcasDasCategorias(categorias) } : ficha };
  }

  /** Os nomes das opções dos filtros (tag ou família de gênero → nome). */
  get nomesDosFiltros(): Record<string, string> {
    return this.dentro?.nomesDosFiltros ?? {};
  }

  /** A música no formato da fila ({titulo, link, faixaId, origem}); null se não tem como tocar. */
  musica(mid: string): Musica | null {
    const d = this.dentro;
    const m = d?.cat.musicas.get(mid);
    const link = d?.fontes.get(mid);
    if (!d || !m || !link) return null;
    const obra = d.obras.get(m.obra ?? "");
    // Trilha: "Greenpath (Hollow Knight)", a origem é a obra. Música de artista: "Artista - Título".
    const de = obra || (d.nomes.get(mid) ?? "");
    const titulo = obra ? `${m.titulo} (${obra})` : de ? `${de} - ${m.titulo}` : m.titulo;
    const saida: Musica = { titulo, link, faixaId: mid };
    if (de) saida.origem = de;
    if (m.duracao) saida.duracaoSegundos = m.duracao;
    return saida;
  }

  /**
   * Vazio = não é com o catálogo. 'entendeu' false quando sobrou palavra que o
   * catálogo não reconheceu ("toca aquela do shrek"): melhor deixar pro acervo
   * antigo e pro YouTube do que tocar outra coisa.
   */
  buscar(pedido: string, quantas = MAX_POR_PEDIDO, mesa?: EstadoDaMesa): ResultadoDaBusca {
    if (!mesa || mesa.modo === "livre") return this.escolher(pedido, quantas);
    const dentro = this.escolher(pedido, quantas, (mid) => cabeNaMesa(mid, this.fichaGuardada(mid), mesa));
    if (dentro.entendeu && !dentro.aproximado) return dentro;
    // "triste e pagode": o triste da mesa não é o que pediram; o certo existe, mas está fora.
    const tudo = this.escolher(pedido, quantas);
    if (dentro.entendeu && tudo.aproximado) return dentro;
    return tudo.entendeu ? { ...tudo, fora: true } : tudo;
  }

  private fichaGuardada(mid: string): Ficha | undefined {
    let ficha = this.fichas.get(mid);
    if (!ficha && (ficha = this.ficha(mid))) this.fichas.set(mid, ficha);
    return ficha;
  }

  private escolher(pedido: string, quantas: number, aceita?: (mid: string) => boolean): ResultadoDaBusca {
    const vazio: ResultadoDaBusca = { musicas: [], total: 0, entendeu: false };
    const d = this.dentro;
    if (!d) return vazio;
    const partes = d.cat.buscar(pedido, TAMANHO_DO_SORTEIO, aceita);
    const respostas = partes.filter((r) => r.achados.length);
    if (!respostas.length || respostas.some((r) => r.ignorado.length)) return vazio;
    const porParte = Math.max(1, Math.floor(quantas / respostas.length));
    const musicas: Musica[] = [];
    let total = 0;
    for (const r of respostas) {
      const tocaveis = r.achados.filter((a) => d.fontes.has(a.musica));
      total += tocaveis.length;
      const peloNome = r.parte.ramos.some((ramo) => ramo.livre.length);
      let escolhidas = tocaveis.slice(0, porParte); // pediu pelo nome: a ordem importa, a mais certa primeiro
      if (!peloNome) {
        // Pediu um clima/gênero: sorteia entre as melhores, pra não tocar sempre as mesmas.
        const topo = tocaveis[0]?.pontos ?? 0;
        escolhidas = sortear(tocaveis.filter((a) => a.pontos >= topo - FOLGA_DE_PONTOS), porParte);
      }
      for (const a of escolhidas) {
        const m = this.musica(a.musica);
        if (m) musicas.push(m);
      }
    }
    const aproximado = respostas.length < partes.length || respostas.some((r) => r.aproximado);
    return { musicas, total, entendeu: musicas.length > 0, ...(aproximado ? { aproximado } : {}) };
  }
}
