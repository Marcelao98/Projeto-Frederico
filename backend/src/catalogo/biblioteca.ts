/**
 * Todas as músicas num lugar só: o acervo antigo, o que a mesa ensinou e o
 * catálogo, com as correções do mestre, o dicionário de temas e o modo Mesa em
 * cima. O chat, o Discord e o painel buscam por aqui.
 */

import { musicaDaFaixa, type Faixa } from "@painel/comum/tipos";
import { sortear } from "@painel/navegador/busca";
import { ler, type No } from "@painel/navegador/expressao";
import { filtroComNome, type FiltroSalvo } from "@painel/navegador/filtros";
import { testeDaMesa } from "@painel/navegador/imersao";
import { Dicionario, chaveDoTema } from "@painel/navegador/temas";
import { NAO_CLASSIFICADO, type Acervo, type Edicao } from "../dados/acervo";
import type { Guardados } from "../dados/guardados";
import type { ModoDaMesa } from "../dados/mesa";
import { MAX_POR_PEDIDO, type CatalogoDoApp, type ResultadoDaBusca } from "./servico";

interface Montada {
  de: unknown[];
  faixas: Faixa[];
  antigas: Faixa[];
  porId: Map<string, Faixa>;
  meus: Set<string>;
  grupos: Record<string, string>;
  dicionario?: Dicionario;
}

export class Biblioteca {
  private montada: Montada | null = null;
  private regra: { de: unknown[]; cabe: (f: Faixa) => boolean } | null = null;
  private doCatalogo: { de: Faixa[]; porId: Map<string, Faixa> } | null = null;

  constructor(
    readonly acervo: Acervo,
    readonly catalogo: CatalogoDoApp,
    readonly mesa: ModoDaMesa,
    readonly filtros: Pick<Guardados<FiltroSalvo>, "listar">,
  ) {
    acervo.doCatalogo = (id) => {
      const de = catalogo.faixasOriginais();
      if (this.doCatalogo?.de !== de) this.doCatalogo = { de, porId: new Map(de.map((f) => [f.id, f])) };
      return this.doCatalogo.porId.get(id);
    };
  }

  /** Monta de novo só quando o acervo ou o catálogo mudam. */
  private tudo(): Montada {
    const doCatalogo = this.catalogo.faixasOriginais();
    const de = [this.acervo.versao, doCatalogo];
    if (this.montada?.de.every((x, n) => x === de[n])) return this.montada;
    const ajustes = this.acervo.ajustes();
    const antigas = this.acervo.faixas().map((f) => this.catalogo.comFicha(f, Boolean(ajustes[f.id]?.temas)));
    const ja = new Set(antigas.map((f) => f.id));
    const faixas = [...antigas, ...doCatalogo.filter((f) => !ja.has(f.id)).map((f) => this.acervo.corrigida(f, ajustes[f.id]))];
    // Tema do mestre: o que ele pôs e ninguém mais usava.
    const doFreddy = new Set(Object.keys(this.catalogo.gruposDosTemas));
    for (const f of [...this.acervo.base(), ...doCatalogo]) for (const t of f.temas) doFreddy.add(chaveDoTema(t));
    const postos = [...Object.values(ajustes).flatMap((a) => a.temas ?? []), ...this.acervo.aprendidas().flatMap((f) => f.temas)];
    const meus = new Set(postos.map(chaveDoTema).filter((t) => !doFreddy.has(t) && t !== chaveDoTema(NAO_CLASSIFICADO)));
    const grupos = { ...this.catalogo.gruposDosTemas, ...Object.fromEntries([...meus].map((t) => [t, "meus"])) };
    return (this.montada = { de, faixas, antigas, porId: new Map(faixas.map((f) => [f.id, f])), meus, grupos });
  }

  faixas = (): Faixa[] => this.tudo().faixas;
  grupos = (): Record<string, string> => this.tudo().grupos;

  private dicionario(): Dicionario {
    const t = this.tudo();
    return (t.dicionario ??= new Dicionario(t.faixas, this.acervo.vocabularioDaBusca(), t.grupos));
  }

  /** Cabe no modo de agora? */
  private cabe(): (f: Faixa) => boolean {
    const mesa = this.mesa.estado();
    if (mesa.modo === "livre") return () => true;
    const dicionario = this.dicionario();
    const de = [mesa, dicionario];
    if (!this.regra?.de.every((x, n) => x === de[n])) this.regra = { de, cabe: testeDaMesa(mesa, dicionario) };
    return this.regra!.cabe;
  }

  /** O acervo antigo e o que a mesa ensinou, no modo de agora (a busca que aceita qualquer palavra). */
  antigasDoModo = (): Faixa[] => this.tudo().antigas.filter(this.cabe());

  /** O pedido do chat: um filtro salvo, uma expressão com tema do mestre ou parênteses, e o catálogo. */
  buscar(frase: string): ResultadoDaBusca {
    const expressao = this.expressaoDoMestre(frase);
    if (expressao) {
      const achadas = this.faixas().filter(this.dicionario().compilar(expressao));
      const dentro = achadas.filter(this.cabe());
      const escolhidas = dentro.length ? dentro : achadas;
      if (escolhidas.length) {
        return {
          musicas: sortear(escolhidas, MAX_POR_PEDIDO).map(musicaDaFaixa),
          total: escolhidas.length,
          entendeu: true,
          ...(dentro.length ? {} : { fora: true }),
        };
      }
    }
    if (!this.catalogo.pronto) return { musicas: [], total: 0, entendeu: false };
    if (this.mesa.estado().modo === "livre") return this.catalogo.buscar(frase);
    const { porId } = this.tudo();
    const cabe = this.cabe();
    return this.catalogo.buscar(frase, undefined, (mid) => {
      const f = porId.get(mid);
      return f ? cabe(f) : false;
    });
  }

  /** Só o que o catálogo não faria igual ou melhor: "toca combate" continua com ele. */
  private expressaoDoMestre(frase: string): No | null {
    const salvo = filtroComNome(this.filtros.listar(), frase);
    const { meus } = this.tudo();
    if (salvo) {
      const arvore = ler(salvo.expressao);
      const oMesmoNome = arvore?.op === "termo" && !arvore.campo && chaveDoTema(arvore.texto) === chaveDoTema(salvo.nome);
      return oMesmoNome && !meus.has(chaveDoTema(salvo.nome)) ? null : this.dicionario().ler(salvo.expressao);
    }
    if (!meus.size && !/[("]/.test(frase)) return null;
    const dicionario = this.dicionario();
    const arvore = dicionario.ler(frase);
    const termos = arvore ? termosDe(arvore) : [];
    // Uma palavra que ninguém conhece ("(do shrek)"): o catálogo e o YouTube entendem melhor.
    if (!termos.length || termos.some((t) => !t.campo && dicionario.comoBusca(t) === "texto")) return null;
    return /[("]/.test(frase) || termos.some((t) => meus.has(chaveDoTema(t.texto))) ? arvore : null;
  }

  /** Põe e tira temas de várias; devolve quantas mudaram. */
  mudarTemas(ids: string[], por: string[], tirar: string[]): number {
    const { porId } = this.tudo();
    const fora = new Set([...tirar, NAO_CLASSIFICADO].map(chaveDoTema));
    const mudancas: Record<string, Edicao> = {};
    for (const id of new Set(ids)) {
      const f = porId.get(id);
      if (!f) continue;
      const ja = new Set(f.temas.map(chaveDoTema));
      const novos = por.filter((t) => t.trim() && !ja.has(chaveDoTema(t)));
      const ficam = f.temas.filter((t) => !fora.has(chaveDoTema(t)));
      if (!novos.length && !f.temas.some((t) => fora.has(chaveDoTema(t)) && t !== NAO_CLASSIFICADO)) continue;
      mudancas[id] = { temas: [...ficam, ...novos] };
    }
    const quantas = Object.keys(mudancas).length;
    if (quantas) this.acervo.editarVarias(mudancas);
    return quantas;
  }
}

function termosDe(no: No): Extract<No, { op: "termo" }>[] {
  if (no.op === "termo") return [no];
  return no.op === "sem" ? termosDe(no.filho) : no.filhos.flatMap(termosDe);
}
