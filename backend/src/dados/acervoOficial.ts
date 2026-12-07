/**
 * O acervo oficial (acervo/musicas.json, versionado no git): ler, formatar e
 * acrescentar faixas. É o que as ferramentas de manutenção
 * (backend/ferramentas/acervo.ts) usam. O que o mestre muda no app fica por
 * cima, na pasta dele (dados/acervo.ts).
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { slug } from "@painel/comum/texto";
import type { Faixa } from "@painel/comum/tipos";
import { videoId } from "@painel/comum/youtube";
import { categoriasDosTemas, montarVocabulario, type Vocabulario } from "@painel/navegador/busca";
import { PASTA_ACERVO } from "../config";

export const CAMINHO = join(PASTA_ACERVO, "musicas.json");
export const MAX_TEMAS_DESCOBERTA = 5;
export const ORIGEM_DESCOBERTA = { nome: "Descoberta em mesa", tipo: "outro" } as const;
const NAO_CLASSIFICADO = "não classificado";

export interface Dataset {
  _comentario: string;
  musicas: Faixa[];
}

/** A faixa já está no acervo (mesmo vídeo); `.musica` é a entrada que existe. */
export class MusicaJaNoAcervo extends Error {
  constructor(readonly musica: Faixa) {
    super(musica.nome);
  }
}

export function lerDataset(caminho: string = CAMINHO): Dataset {
  return JSON.parse(readFileSync(caminho, "utf-8")) as Dataset;
}

export function vocabularioOficial(pastaAcervo: string = PASTA_ACERVO): Vocabulario {
  return montarVocabulario(JSON.parse(readFileSync(join(pastaAcervo, "vocabulario.json"), "utf-8")));
}

/**
 * Grava uma faixa descoberta em mesa no musicas.json e devolve a entrada.
 * Sem temas, entra como "não classificado". MusicaJaNoAcervo se o vídeo já
 * estiver lá.
 */
export function adicionarDescoberta(titulo: string, link: string, temas: string[], caminho: string = CAMINHO, vocabulario: Vocabulario = vocabularioOficial()): Faixa {
  const dataset = lerDataset(caminho);
  const video = videoId(link);
  const repetida = dataset.musicas.find((m) => videoId(m.link) === video);
  if (repetida) throw new MusicaJaNoAcervo(repetida);

  const ids = new Set(dataset.musicas.map((m) => m.id));
  const base = `${slug(ORIGEM_DESCOBERTA.nome)}-${slug(titulo) || video.toLowerCase()}`;
  let id = base;
  for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;

  const comTemas = temas.length ? temas : [NAO_CLASSIFICADO];
  const entrada: Faixa = {
    id,
    nome: titulo,
    link: `https://www.youtube.com/watch?v=${video}`,
    escopo: "faixa_individual",
    origem: { ...ORIGEM_DESCOBERTA },
    temas: comTemas,
    categorias: categoriasDosTemas(comTemas, vocabulario),
    comentario_pessoal: "",
  };
  dataset.musicas.push(entrada);
  writeFileSync(caminho, formatar(dataset), "utf-8");
  return entrada;
}

// Ordem dos campos de cada faixa no arquivo, pra ficar legível no diff.
const ORDEM_DOS_CAMPOS = ["id", "nome", "link", "escopo", "origem", "temas", "categorias", "comentario_pessoal"];

/** JSON numa linha só, com espaço depois de vírgula e de dois-pontos (o jeito em que o arquivo sempre foi escrito). */
function numaLinha(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(numaLinha).join(", ")}]`;
  if (valor !== null && typeof valor === "object") {
    return `{${Object.entries(valor)
      .map(([k, v]) => `${JSON.stringify(k)}: ${numaLinha(v)}`)
      .join(", ")}}`;
  }
  return JSON.stringify(valor);
}

/** musicas.json no formato do arquivo à mão: uma faixa por bloco, um campo por linha. */
export function formatar(dataset: Dataset): string {
  const faixas = dataset.musicas.map((m) => {
    const campos = m as unknown as Record<string, unknown>;
    const chaves = [...ORDEM_DOS_CAMPOS.filter((k) => k in campos), ...Object.keys(campos).filter((k) => !ORDEM_DOS_CAMPOS.includes(k))];
    return `    {\n${chaves.map((k) => `      ${JSON.stringify(k)}: ${numaLinha(campos[k])}`).join(",\n")}\n    }`;
  });
  return `{\n  "_comentario": ${JSON.stringify(dataset._comentario)},\n  "musicas": [\n${faixas.join(",\n")}\n  ]\n}\n`;
}
