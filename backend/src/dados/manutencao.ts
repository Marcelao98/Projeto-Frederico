/**
 * A manutenção do acervo oficial (acervo/musicas.json): pôr uma franquia nova
 * (extrair a playlist → taguear à mão → mesclar), recalcular as categorias e
 * levar pro acervo o que o mestre mudou no app (promover).
 *
 * Aqui fica a lógica (testada); quem chama é backend/ferramentas/acervo.ts.
 * O passo a passo está em .claude/skills/chips/SKILL.md.
 */

import { writeFileSync } from "node:fs";
import { normalizar, slug } from "@painel/comum/texto";
import type { Faixa } from "@painel/comum/tipos";
import { videoId } from "@painel/comum/youtube";
import { categoriasDosTemas, type Vocabulario } from "@painel/navegador/busca";
import type { Acervo } from "./acervo";
import { MusicaJaNoAcervo, adicionarDescoberta, formatar, lerDataset, vocabularioOficial, type Dataset } from "./acervoOficial";
import { gravarJson } from "./arquivos";

const NAO_CLASSIFICADO = "não classificado";
const TITULOS_INDISPONIVEIS = new Set(["[deleted video]", "[private video]"]);

// --- extrair ---------------------------------------------------------------

/** Tira do título do YouTube o que não é nome da faixa. */
export function limparTitulo(titulo: string): string {
  let t = titulo.replace(/【[^】]*】/g, "");
  // "(NieR:Automata Original Soundtrack)", às vezes sem o ")" de fechar.
  t = t.replace(/\([^()]*Original Soundtrack[^()]*(\)|$)/gi, "");
  t = t.replace(/^.*?\bOST\s*-\s*/, "");
  t = t.trim().replace(/^\d{1,3}\s+/, "");
  return t.replace(/\s{2,}/g, " ").replace(/^[ -]+|[ -]+$/g, "");
}

export type Video = [titulo: string, videoId: string];

/** Os vídeos disponíveis de uma playlist (o que o yt-dlp listou), em ordem. */
export function videosDisponiveis(entradas: { id?: string | null; title?: string | null }[]): Video[] {
  return entradas.filter((e) => e.id && !TITULOS_INDISPONIVEIS.has((e.title ?? "").toLowerCase())).map((e) => [e.title ?? "", e.id!]);
}

export function montarFaixas(videos: Video[], origemNome: string, origemTipo: string): Faixa[] {
  const ids = new Set<string>();
  return videos.map(([titulo, video]) => {
    const nome = limparTitulo(titulo) || titulo;
    // "White Defender (Hollow Knight: Hidden Dreams)" não repete a origem no id.
    const base = `${slug(origemNome)}-${slug(nome).replaceAll(`${slug(origemNome)}-`, "")}`;
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`; // mesma faixa em dois arranjos/álbuns
    ids.add(id);
    return {
      id,
      nome,
      link: `https://www.youtube.com/watch?v=${video}`,
      escopo: "faixa_individual",
      origem: { nome: origemNome, tipo: origemTipo },
      temas: [NAO_CLASSIFICADO],
      comentario_pessoal: "",
    } as Faixa;
  });
}

export function staging(faixas: Faixa[], origemNome: string): string {
  const comentario = `Staging do acervo: ${origemNome}. Troque 'não classificado' por 2-5 temas por faixa e rode: npm run acervo -- mesclar <arquivo>.`;
  return `${JSON.stringify({ _comentario: comentario, musicas: faixas }, null, 2)}\n`;
}

// --- mesclar ---------------------------------------------------------------

const CAMPOS_OBRIGATORIOS = ["id", "nome", "link", "escopo", "origem", "temas"];
const chaveDoNome = (m: Faixa) => `${normalizar(m.origem.nome)}\u0000${normalizar(m.nome)}`;

export class StagingInvalido extends Error {}

export interface Mescla {
  entram: Faixa[];
  puladas: Faixa[];
  semTema: Faixa[];
}

/**
 * Junta as faixas novas no dataset (sem gravar). Pula faixa que já existe:
 * mesmo vídeo do YouTube, mesmo id, ou mesmo nome dentro da mesma origem (a
 * faixa pode estar lá com outro upload). As categorias saem dos temas.
 */
export function mesclar(dataset: Dataset, novas: Faixa[], vocabulario: Vocabulario): Mescla {
  const videos = new Set(dataset.musicas.map((m) => videoId(m.link)));
  const ids = new Set(dataset.musicas.map((m) => m.id));
  const nomes = new Set(dataset.musicas.map(chaveDoNome));
  const entram: Faixa[] = [];
  const puladas: Faixa[] = [];
  for (const m of novas) {
    const faltando = CAMPOS_OBRIGATORIOS.filter((c) => !(c in m)).sort();
    if (faltando.length) throw new StagingInvalido(`Faixa ${m.id ?? "?"} sem os campos ${faltando.join(", ")}.`);
    const video = videoId(m.link);
    if (videos.has(video) || ids.has(m.id) || nomes.has(chaveDoNome(m))) {
      puladas.push(m);
      continue;
    }
    const nova: Faixa = { ...m, categorias: categoriasDosTemas(m.temas, vocabulario), comentario_pessoal: m.comentario_pessoal ?? "" };
    videos.add(video);
    ids.add(m.id);
    nomes.add(chaveDoNome(m));
    entram.push(nova);
  }
  dataset.musicas.push(...entram);
  return { entram, puladas, semTema: entram.filter((m) => m.temas.length === 1 && m.temas[0] === NAO_CLASSIFICADO) };
}

// --- categorizar -----------------------------------------------------------

/**
 * Preenche as categorias de cada faixa a partir dos temas. As que já estão na
 * faixa são mantidas (dá pra acrescentar à mão); pra tirar uma, apaga à mão.
 * Devolve os nomes das faixas que ficaram sem nenhuma.
 */
export function categorizar(dataset: Dataset, vocabulario: Vocabulario): string[] {
  const semCategoria: string[] = [];
  for (const m of dataset.musicas) {
    m.categorias = [...new Set([...(m.categorias ?? []), ...categoriasDosTemas(m.temas, vocabulario)])].sort();
    if (!m.categorias.length) semCategoria.push(m.nome);
  }
  return semCategoria;
}

// --- promover --------------------------------------------------------------

export interface Promocao {
  linhas: string[];
  ajustes: number;
  novas: number;
}

/**
 * Leva o que o mestre mudou no Freddy (ajustes.json e aprendidas.json, na
 * pasta dele) pro acervo oficial e esvazia os arquivos do mestre. Com
 * `soMostrar`, só lista.
 */
export function promover(acervo: Acervo, caminho: string, soMostrar: boolean, vocabulario: Vocabulario = vocabularioOficial(acervo.pastaAcervo)): Promocao {
  const linhas: string[] = [];
  const ajustes = acervo.ajustes();
  const ficam: typeof ajustes = {};
  if (Object.keys(ajustes).length) {
    const dataset = lerDataset(caminho);
    const porId = new Map(dataset.musicas.map((m) => [m.id, m]));
    for (const [id, campos] of Object.entries(ajustes)) {
      const faixa = porId.get(id) as (Faixa & Record<string, unknown>) | undefined;
      if (!faixa) {
        linhas.push(`? ${id} não é do acervo oficial (é do catálogo): a correção continua na sua pasta`);
        ficam[id] = campos;
        continue;
      }
      const mudou = Object.entries(campos)
        .map(([k, v]) => `${k}: ${JSON.stringify(faixa[k])} → ${JSON.stringify(v)}`)
        .join(", ");
      linhas.push(`~ ${faixa.nome}  (${mudou})`);
      if (soMostrar) continue;
      Object.assign(faixa, campos);
      if ("temas" in campos) faixa.categorias = categoriasDosTemas(faixa.temas, vocabulario);
    }
    if (!soMostrar) {
      writeFileSync(caminho, formatar(dataset), "utf-8");
      gravarJson(acervo.arquivoAjustes, { faixas: ficam });
    }
  }
  const aprendidas = acervo.aprendidas();
  for (const faixa of aprendidas) {
    if (soMostrar) {
      linhas.push(`+ ${faixa.nome}  (${faixa.temas.join(", ")})  ${faixa.link}`);
      continue;
    }
    try {
      const entrada = adicionarDescoberta(faixa.nome, faixa.link, faixa.temas.filter((t) => t !== NAO_CLASSIFICADO), caminho, vocabulario);
      linhas.push(`+ ${entrada.nome}  → ${entrada.id}`);
    } catch (e) {
      if (!(e instanceof MusicaJaNoAcervo)) throw e;
      linhas.push(`= ${faixa.nome} já estava no acervo como ${e.musica.id}`);
    }
  }
  // Todas entraram (ou já estavam lá).
  if (aprendidas.length && !soMostrar) gravarJson(acervo.arquivoAprendidas, { musicas: [] });
  return { linhas, ajustes: Object.keys(ajustes).length, novas: aprendidas.length };
}
