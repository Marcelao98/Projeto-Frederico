/**
 * O acervo que o painel enxerga: o dataset do repositório + o que o mestre mudou.
 *
 * Três camadas, nesta ordem:
 * - o acervo oficial (acervo/musicas.json): a curadoria, versionada no git;
 * - `ajustes.json` (pasta do mestre): correções nas faixas do dataset (nome,
 *   temas, comentário), feitas pelo chat, pelo modo Acervo ou pela planilha;
 * - `aprendidas.json` (pasta do mestre): faixas novas que a mesa ensinou.
 *
 * Quem baixou o app não tem o repositório, por isso o que o mestre muda fica
 * na pasta dele. As categorias sempre saem dos temas (vocabulario.json),
 * nunca à mão.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { slug } from "@painel/comum/texto";
import type { Faixa, VocabularioBruto } from "@painel/comum/tipos";
import { videoId } from "@painel/comum/youtube";
import { categoriasDosTemas, montarVocabulario, type Vocabulario } from "@painel/navegador/busca";
import { PASTA_ACERVO } from "../config";
import { MAX_TEMAS_DESCOBERTA, MusicaJaNoAcervo, ORIGEM_DESCOBERTA } from "./acervoOficial";
import { gravarJson, lerJson } from "./arquivos";

export const NAO_CLASSIFICADO = "não classificado";
export const CAMPOS_EDITAVEIS = ["nome", "temas", "comentario_pessoal"] as const;
export const MAX_TEMAS = 60; // as do catálogo já vêm com até 30

type CampoEditavel = (typeof CAMPOS_EDITAVEIS)[number];
/** O que dá pra mudar numa faixa. Campo ausente (ou null) fica como está. */
export type Edicao = { nome?: string | null; temas?: string[] | null; comentario_pessoal?: string | null };
type Ajuste = Partial<Pick<Faixa, CampoEditavel>>;
export type FaixaNova = [titulo: string, link: string, temas: string[]];

export class FaixaNaoEncontrada extends Error {}

/** Tira espaço, vazio e repetido (sem diferenciar maiúscula); mantém a ordem. */
export function limparTemas(temas: unknown[]): string[] {
  const vistos = new Set<string>();
  const limpos: string[] = [];
  for (const bruto of temas) {
    const t = String(bruto).split(/\s+/).filter(Boolean).join(" ").toLowerCase();
    if (t && !vistos.has(t)) {
      vistos.add(t);
      limpos.push(t);
    }
  }
  return limpos.slice(0, MAX_TEMAS);
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class Acervo {
  readonly arquivoAjustes: string;
  /** Muda a cada gravação: quem guarda contas sabe que tem que refazer. */
  versao = 0;
  /** As músicas do catálogo, como ele as dá (o servidor liga): também aceitam correção. */
  doCatalogo: (id: string) => Faixa | undefined = () => undefined;
  private vocabularioMontado: Vocabulario | null = null;

  constructor(
    readonly arquivoAprendidas: string,
    readonly pastaAcervo: string = PASTA_ACERVO,
    arquivoAjustes?: string,
  ) {
    this.arquivoAjustes = arquivoAjustes ?? join(dirname(arquivoAprendidas), "ajustes.json");
  }

  // --- leitura -----------------------------------------------------------

  base(): Faixa[] {
    return (JSON.parse(readFileSync(join(this.pastaAcervo, "musicas.json"), "utf-8")) as { musicas: Faixa[] }).musicas;
  }

  aprendidas(): Faixa[] {
    return lerJson<{ musicas: Faixa[] }>(this.arquivoAprendidas, { musicas: [] }).musicas;
  }

  ajustes(): Record<string, Ajuste> {
    return lerJson<{ faixas: Record<string, Ajuste> }>(this.arquivoAjustes, { faixas: {} }).faixas;
  }

  vocabulario(): VocabularioBruto {
    return JSON.parse(readFileSync(join(this.pastaAcervo, "vocabulario.json"), "utf-8")) as VocabularioBruto;
  }

  /** O vocabulário pronto pra busca (montado uma vez). */
  vocabularioDaBusca(): Vocabulario {
    return (this.vocabularioMontado ??= montarVocabulario(this.vocabulario()));
  }

  comCategorias<T extends { temas?: string[] }>(faixa: T): T & { temas: string[]; categorias: string[] } {
    const temas = faixa.temas?.length ? faixa.temas : [NAO_CLASSIFICADO];
    return { ...faixa, temas, categorias: categoriasDosTemas(temas, this.vocabularioDaBusca()) };
  }

  faixas(): Faixa[] {
    const ajustes = this.ajustes();
    const faixas = this.base().map((f) => (f.id in ajustes ? this.comCategorias({ ...f, ...ajustes[f.id] }) : f));
    return [...faixas, ...this.aprendidas()];
  }

  /** A faixa do catálogo com a correção do mestre. */
  corrigida(f: Faixa, ajuste: Ajuste | undefined): Faixa {
    return ajuste ? this.comCategorias({ ...f, ...ajuste }) : f;
  }

  faixa(id: string): Faixa {
    const achada = this.faixas().find((f) => f.id === id);
    if (!achada) throw new FaixaNaoEncontrada(id);
    return achada;
  }

  // --- escrita -----------------------------------------------------------

  /** Muda nome/temas/comentário de uma faixa. Devolve a faixa como ficou. */
  editar(id: string, campos: Edicao): Faixa {
    return this.editarVarias({ [id]: campos })[0];
  }

  /** Várias edições numa gravação só (a planilha manda centenas). */
  editarVarias(mudancas: Record<string, Edicao>): Faixa[] {
    const base = new Map(this.base().map((f) => [f.id, f]));
    const aprendidas = this.aprendidas();
    const aprendidaPorId = new Map(aprendidas.map((f) => [f.id, f]));
    const ajustes = this.ajustes();
    let mexeuAjustes = false;
    let mexeuAprendidas = false;
    const resultado: Faixa[] = [];

    for (const [id, pedidos] of Object.entries(mudancas)) {
      const campos: Ajuste = {};
      if (pedidos.temas != null) {
        const temas = limparTemas(pedidos.temas);
        campos.temas = temas.length ? temas : [NAO_CLASSIFICADO];
      }
      if (pedidos.nome != null && String(pedidos.nome).trim()) campos.nome = String(pedidos.nome).trim();
      if (pedidos.comentario_pessoal != null) campos.comentario_pessoal = pedidos.comentario_pessoal;

      const aprendida = aprendidaPorId.get(id);
      const original = base.get(id) ?? this.doCatalogo(id);
      if (aprendida) {
        const faixa = this.comCategorias({ ...aprendida, ...campos });
        Object.assign(aprendida, faixa);
        mexeuAprendidas = true;
        resultado.push(faixa);
      } else if (original) {
        // Só guarda o que difere do dataset: voltar ao original apaga o ajuste.
        const ajuste = Object.fromEntries(
          Object.entries({ ...ajustes[id], ...campos }).filter(([k, v]) => !igual(original[k as CampoEditavel], v)),
        ) as Ajuste;
        const temAjuste = Object.keys(ajuste).length > 0;
        if (temAjuste) ajustes[id] = ajuste;
        else delete ajustes[id];
        mexeuAjustes = true;
        resultado.push(temAjuste ? this.comCategorias({ ...original, ...ajuste }) : original);
      } else {
        throw new FaixaNaoEncontrada(id);
      }
    }

    this.versao++;
    if (mexeuAjustes) gravarJson(this.arquivoAjustes, { faixas: ajustes });
    if (mexeuAprendidas) gravarJson(this.arquivoAprendidas, { musicas: aprendidas });
    return resultado;
  }

  /** Grava a faixa nas aprendidas. MusicaJaNoAcervo se o vídeo já está no acervo. */
  aprender(titulo: string, link: string, temas: string[]): Faixa {
    return this.aprenderVarias([[titulo, link, temas]])[0];
  }

  aprenderVarias(novas: FaixaNova[]): Faixa[] {
    const faixas = this.faixas();
    const videos = new Map(faixas.map((f) => [videoId(f.link), f]));
    const ids = new Set(faixas.map((f) => f.id));
    const entradas: Faixa[] = [];
    for (const [titulo, link, temasBrutos] of novas) {
      const video = videoId(link);
      const existente = videos.get(video);
      if (existente) throw new MusicaJaNoAcervo(existente);
      const base = `${slug(ORIGEM_DESCOBERTA.nome)}-${slug(titulo) || video.toLowerCase()}`;
      let id = base;
      for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
      const temas = limparTemas(temasBrutos).slice(0, MAX_TEMAS_DESCOBERTA);
      const entrada: Faixa = this.comCategorias({
        id,
        nome: titulo,
        link: `https://www.youtube.com/watch?v=${video}`,
        escopo: "faixa_individual",
        origem: { ...ORIGEM_DESCOBERTA },
        temas,
        comentario_pessoal: "",
      });
      ids.add(id);
      videos.set(video, entrada);
      entradas.push(entrada);
    }
    this.versao++;
    gravarJson(this.arquivoAprendidas, { musicas: [...this.aprendidas(), ...entradas] });
    return entradas;
  }
}
