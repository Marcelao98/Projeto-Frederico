/**
 * Escolhas de encher o catálogo em blocos, sem rede.
 *
 * A ferramenta backend/ferramentas/catalogo-bloco.ts busca no MusicBrainz e no
 * YouTube e usa estas funções pra decidir: qual gravação do MusicBrainz é a
 * música da lista e qual vídeo é o upload oficial. Separadas aqui pra terem teste.
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { normalizar } from "@painel/comum/texto";
import { lerCsv } from "../dados/csv";
import { PASTA_CATALOGO, carregar } from "./compilar";
import { regex, type Linha } from "./tabelas";

/** O que o yt-dlp devolve de um vídeo na busca (só o que se usa aqui). */
export interface Video {
  id?: string;
  title?: string | null;
  channel?: string | null;
  uploader?: string | null;
  duration?: number | null;
  view_count?: number | null;
  channel_is_verified?: boolean | null;
}

/** Uma gravação do MusicBrainz (resultado de /ws/2/recording?query=...). */
export interface Gravacao {
  id?: string;
  title?: string;
  score?: number | string;
  length?: number | null;
  "first-release-date"?: string;
  "artist-credit"?: { name?: string; artist?: { name?: string } }[];
}

// Vídeo com isto no título quase nunca é o oficial da música.
const NAO_OFICIAL = regex(
  "\\b(cover|karaoke|karaokê|playback|lyrics?|letra|legendad[oa]|tradu[cç][aã]o|" +
    "remix|sped up|slowed|nightcore|8d|instrumental|reaction|react|aula|tutorial|" +
    "how to play|piano version|guitar lesson|1 hour|10 hours)\\b",
);
const AO_VIVO = regex("\\b(ao vivo|live|acustico|acústico|unplugged|mtv)\\b");
const OFICIAL = regex("\\b(oficial|official)\\b");

/** Só letras e números, sem acento: 'Zé Neto & Cristiano' -> 'zenetocristiano'. */
const simples = (texto: string) => normalizar(texto).replace(/[^a-z0-9]/g, "");
const semParenteses = (texto: string) => texto.replace(/\(.*?\)/g, "");

/** 'Zé Neto & Cristiano' é um artista; 'Elis Regina & Tom Jobim' são dois: guarda os três jeitos. */
function artistasDe(artista: string): string[] {
  let partes = [artista, ...artista.split(/\s+(?:&|e|and|x|feat\.?|part\.?)\s+|,\s*/)];
  // "MC Ryan SP" aparece nos títulos como "Ryan SP"; "DJ Fulano" como "Fulano".
  partes = [...partes, ...partes.map((p) => p.replace(/^(?:mc|dj)\s+/i, ""))];
  return [...new Set(partes.map(simples))].filter((p) => p.length >= 3);
}

// Gravadoras e produtoras que sobem o áudio/clipe oficial no próprio canal.
const GRAVADORAS = [
  "biscoitofino", "somlivre", "sonymusic", "universalmusic", "warnermusic", "deckdisc", "trama",
  "gr6", "kondzilla", "lovefunk", "furacao2000", "workshow", "radarrecords", "atracao", "emimusic",
  "midasmusic", "onerpm", "mkmusic", "todahmusic", "gravadora", "records", "discos",
]; // prettier-ignore

function tituloBate(tituloDaLista: string, tituloAchado: string): boolean {
  const base = simples(semParenteses(tituloDaLista)) || simples(tituloDaLista);
  return simples(tituloAchado).includes(base);
}

const canalDe = (v: Video) => v.channel || v.uploader || "";

/** O vídeo é dessa música, e não é cover/letra nem ao vivo (se a lista não pediu)? */
function serve(titulo: string, nome: string, aoVivo: boolean): boolean {
  if (!tituloBate(titulo, nome)) return false;
  if (NAO_OFICIAL.test(nome) && !NAO_OFICIAL.test(titulo)) return false;
  return aoVivo || !AO_VIVO.test(nome) || AO_VIVO.test(titulo);
}

export type Escolha<T> = [escolhido: T | null, motivo: string];

/**
 * Escolhe o upload oficial entre os resultados de busca do YouTube. Ordem de
 * preferência: canal "<artista> - Topic" (o áudio oficial que as gravadoras
 * sobem), canal VEVO do artista, canal do próprio artista com
 * "oficial/official" no título, canal do artista, gravadora verificada. Sem
 * nenhum desses, null: melhor deixar sem link que pôr um pirata.
 */
export function escolherVideo(artista: string, titulo: string, videos: Video[], aoVivo = false): Escolha<Video> {
  const artistas = artistasDe(artista);
  const candidatos: [ordem: number, motivo: string, video: Video][] = [];
  for (const v of videos) {
    const nome = v.title || "";
    const canal = canalDe(v);
    if (!serve(titulo, nome, aoVivo)) continue;
    const canalS = simples(canal);
    const doArtista = artistas.some((a) => canalS.includes(a));
    if (canal.endsWith(" - Topic") && doArtista) candidatos.push([0, "canal Topic (áudio oficial)", v]);
    else if (canalS.includes("vevo") && doArtista) candidatos.push([1, "canal VEVO", v]);
    else if (doArtista && OFICIAL.test(nome)) candidatos.push([2, "canal do artista, vídeo oficial", v]);
    else if (doArtista) candidatos.push([3, "canal do artista", v]);
    else if (v.channel_is_verified && GRAVADORAS.some((g) => canalS.includes(g)) && artistas.some((a) => simples(nome).includes(a))) {
      candidatos.push([4, "canal verificado de gravadora", v]);
    }
  }
  if (!candidatos.length) return [null, "nenhum upload oficial nos resultados"];
  candidatos.sort((a, b) => a[0] - b[0]);
  return [candidatos[0][2], candidatos[0][1]];
}

/**
 * Quando não há upload oficial: o vídeo mais visto que é mesmo essa gravação.
 * Tem que ter o título e o artista (no nome do vídeo ou do canal), não ser
 * cover/karaokê/letra, não ser ao vivo (a não ser que a lista peça) e ter
 * tamanho de música (1 a 12 min: fora álbum inteiro). Entra no catálogo como
 * fonte NÃO oficial (oficial=0): toca, e troca-se quando aparecer a oficial.
 */
export function escolherVideoReserva(artista: string, titulo: string, videos: Video[], aoVivo = false): Escolha<Video> {
  const artistas = artistasDe(artista);
  const bons = videos.filter((v) => {
    const nome = v.title || "";
    if (!serve(titulo, nome, aoVivo)) return false;
    if (!artistas.some((a) => simples(`${nome} ${canalDe(v)}`).includes(a))) return false;
    return !v.duration || (v.duration >= 60 && v.duration <= 720);
  });
  if (!bons.length) return [null, "nenhum vídeo dessa gravação nos resultados"];
  bons.sort((a, b) => (b.view_count || 0) - (a.view_count || 0));
  return [bons[0], "não oficial: o mais visto dessa gravação"];
}

/**
 * Último recurso: o 1º resultado da busca (que já levou o artista) com esse
 * título. Serve pra quando o nome do artista não aparece escrito igual ("Pink"
 * × canal "P!NK"). Entra como NÃO oficial e a música fica marcada pra revisar.
 */
export function escolherVideoIncerto(titulo: string, videos: Video[], aoVivo = false): Escolha<Video> {
  const v = videos.find((x) => serve(titulo, x.title || "", aoVivo) && (!x.duration || (x.duration >= 60 && x.duration <= 900)));
  return v ? [v, "não confirmado: 1º resultado com esse título (revisar)"] : [null, "nenhum vídeo dessa gravação nos resultados"];
}

/**
 * Escolhe a gravação do MusicBrainz. Fica com as de nota >= 85 cujo título e
 * artista batem e, entre elas, a de lançamento mais antigo (o ano da música é
 * o do primeiro lançamento, não o da coletânea).
 */
export function escolherGravacao(artista: string, titulo: string, gravacoes: Gravacao[]): Escolha<Gravacao> {
  const artistas = artistasDe(artista);
  const boas: [ano: string, gravacao: Gravacao][] = [];
  for (const g of gravacoes) {
    if (Math.trunc(Number(g.score ?? 0)) < 85 || !tituloBate(titulo, g.title ?? "")) continue;
    const creditos = simples((g["artist-credit"] ?? []).map((c) => (c.name ?? "") + (c.artist?.name ?? "")).join(" "));
    if (!artistas.some((a) => creditos.includes(a))) continue;
    const data = g["first-release-date"] || "";
    boas.push([/^\d{4}/.test(data) ? data.slice(0, 4) : "9999", g]);
  }
  if (!boas.length) return [null, "não achei no MusicBrainz"];
  boas.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return [boas[0][1], `${boas.length} gravações batem, a mais antiga`];
}

// ---------- a lista de um bloco (o que a IA gera) ----------

export const COLUNAS = [
  "artista", "titulo", "ano", "genero", "genero2", "feat", "idioma", "tem_voz", "energia",
  "animacao", "climas", "ocasioes", "temas", "instrumentos", "popularidade", "essencial",
  "canta_junto", "explicita", "ao_vivo", "nota",
]; // prettier-ignore
const IDIOMAS = new Set(["pt", "en", "es", "it", "fr", "de", "ja", "ko", "la", "outro", ""]);

/** Pra achar repetida entre blocos: 'Chitãozinho & Xororó' + 'Evidências' -> 'chitaozinhoxororo|evidencias'. */
export function chaveMusica(artista: string, titulo: string): string {
  return `${simples(artista)}|${simples(semParenteses(titulo) || titulo)}`;
}

/** Uma lista de bloco como está no arquivo: as linhas, e quais vieram com colunas a mais ou a menos. */
export interface Lista {
  colunas: string[];
  linhas: Linha[];
  tortas: Set<Linha>;
}

export function lerLista(caminho: string): Lista {
  const [colunas = [], ...resto] = existsSync(caminho) ? lerCsv(readFileSync(caminho, "utf-8"), ";") : [];
  const tortas = new Set<Linha>();
  const linhas = resto.map((campos) => {
    const linha: Linha = {};
    colunas.forEach((c, i) => (linha[c] = campos[i] ?? ""));
    if (campos.length !== colunas.length) tortas.add(linha);
    return linha;
  });
  return { colunas, linhas, tortas };
}

const mesmasColunas = (colunas: string[]) => colunas.length === COLUNAS.length && COLUNAS.every((c) => colunas.includes(c));

/** Erros de uma lista de bloco (vazio = boa). tags: id -> gaveta. */
export function conferirLista(lista: Lista | Linha[], generos: Set<string>, tags: Map<string, string>): string[] {
  const { linhas, tortas, colunas } = Array.isArray(lista) ? { linhas: lista, tortas: new Set<Linha>(), colunas: COLUNAS } : lista;
  const erros: string[] = [];
  const aspas = (v: string) => `'${v}'`;
  const vistas = new Set<string>();
  linhas.forEach((l, i) => {
    const onde = `linha ${i + 2} (${l.artista} - ${l.titulo})`;
    const gaveta = (itens: string, nome: string, minimo = 0) => {
      const ids = itens.split("|").filter(Boolean);
      if (ids.length < minimo) erros.push(`${onde}: precisa de pelo menos ${minimo} em ${nome}`);
      for (const x of ids) if (tags.get(x) !== nome) erros.push(`${onde}: ${nome} ${aspas(x)} não existe`);
    };
    if (tortas.has(l) || !mesmasColunas(Array.isArray(lista) ? Object.keys(l) : colunas)) {
      erros.push(`${onde}: colunas erradas (tem ';' sobrando ou faltando?)`);
      return;
    }
    if (!l.artista.trim() || !l.titulo.trim()) erros.push(`${onde}: sem artista ou título`);
    const k = chaveMusica(l.artista, l.titulo);
    if (vistas.has(k)) erros.push(`${onde}: repetida`);
    vistas.add(k);
    if (!/^\d{4}$/.test(l.ano) || Number(l.ano) < 1600 || Number(l.ano) > 2026) erros.push(`${onde}: ano ${aspas(l.ano)}`);
    for (const col of ["genero", "genero2"]) {
      if ((l[col] || col === "genero") && !generos.has(l[col])) erros.push(`${onde}: ${col} ${aspas(l[col])} não existe`);
    }
    if (!IDIOMAS.has(l.idioma)) erros.push(`${onde}: idioma ${aspas(l.idioma)}`);
    for (const [col, min, max] of [["energia", 1, 5], ["animacao", 1, 5], ["popularidade", 0, 100]] as const) {
      if (!/^\d{1,3}$/.test(l[col]) || Number(l[col]) < min || Number(l[col]) > max) erros.push(`${onde}: ${col} ${aspas(l[col])} (de ${min} a ${max})`);
    }
    for (const col of ["tem_voz", "essencial", "canta_junto", "explicita", "ao_vivo"]) {
      if (l[col] !== "0" && l[col] !== "1") erros.push(`${onde}: ${col} tem que ser 0 ou 1`);
    }
    gaveta(l.climas, "clima", 2);
    gaveta(l.ocasioes, "ocasiao");
    gaveta(l.temas, "tema");
    gaveta(l.instrumentos, "instrumento");
  });
  return erros;
}

// Meta de cada bloco e o tema (docs/etapas/banco-fredify-etapa3.md).
export const METAS: Record<string, [meta: number, tema: string]> = {
  "bloco-01": [562, "essenciais de tudo (converter o formato antigo, manter as músicas)"],
  "bloco-02": [400, "MPB, bossa, tropicália, nova MPB, choro, soul BR"],
  "bloco-03": [400, "samba e pagode"],
  "bloco-04": [450, "sertanejo (caipira → agronejo, muito 2020–2025)"],
  "bloco-05": [450, "forró, piseiro, axé, brega, arrocha, regionais, marchinhas, São João"],
  "bloco-06": [450, "rock nacional, metal BR, reggae nacional, pop e teen BR"],
  "bloco-07": [500, "funk e rap/trap BR (300), gospel (130), infantil BR (70)"],
  "bloco-08": [500, "pop internacional, latina, k-pop, anime"],
  "bloco-09": [450, "rock internacional"],
  "bloco-10": [450, "soul, disco, R&B, jazz, reggae, hip hop internacional"],
  "bloco-11": [400, "eletrônica, baladas, trilhas, clássica, mundo, Natal"],
};

function vocabularioDoCatalogo(pasta: string): { generos: Set<string>; tags: Map<string, string> } {
  const d = carregar(pasta);
  return { generos: new Set(d.generos.map((g) => g.id)), tags: new Map(d.tags.map((t) => [t.id, t.gaveta])) };
}

/** O que falta em cada bloco (pra dividir entre agentes). Devolve as linhas pra mostrar. */
export function status(pastaCatalogo: string = PASTA_CATALOGO): string[] {
  const { generos, tags } = vocabularioDoCatalogo(pastaCatalogo);
  const pasta = join(pastaCatalogo, "blocos");
  const saida = [`${"bloco".padEnd(9)} ${"tem".padStart(4)} ${"meta".padStart(4)} ${"erros".padStart(5)}  situação`];
  let total = 0;
  let prontos = 0;
  for (const [bloco, [meta, tema]] of Object.entries(METAS)) {
    const lista = lerLista(join(pasta, `${bloco}.csv`));
    const vez = join(pasta, "vez", `${bloco}.txt`);
    let erros = 0;
    let situacao = "";
    if (lista.linhas.length && !mesmasColunas(lista.colunas)) situacao = "FORMATO ANTIGO (converter)";
    else erros = conferirLista(lista, generos, tags).length;
    if (!situacao) {
      if (lista.linhas.length >= meta && !erros) {
        situacao = "PRONTO";
        prontos += 1;
      } else situacao = `falta ${Math.max(0, meta - lista.linhas.length)}${erros ? " e corrigir erros" : ""}`;
    }
    if (existsSync(vez)) {
      const idade = (Date.now() - statSync(vez).mtimeMs) / 3_600_000;
      situacao += `  [vez: ${readFileSync(vez, "utf-8").trim().slice(0, 40)}, há ${idade.toFixed(0)} h]`;
    }
    if (!situacao.startsWith("FORMATO")) total += lista.linhas.length;
    saida.push(`${bloco.padEnd(9)} ${String(lista.linhas.length).padStart(4)} ${String(meta).padStart(4)} ${String(erros).padStart(5)}  ${situacao}  — ${tema}`);
  }
  const metaTotal = Object.values(METAS).reduce((s, [m]) => s + m, 0);
  saida.push("", `${prontos}/${Object.keys(METAS).length} blocos prontos; ${total} músicas no formato novo (meta ${metaTotal}).`);
  return saida;
}

/** Confere uma ou mais listas (e repetida entre elas). Devolve as linhas pra mostrar e quantos erros. */
export function conferirArquivos(arquivos: string[], pastaCatalogo: string = PASTA_CATALOGO): { linhas: string[]; erros: number } {
  const { generos, tags } = vocabularioDoCatalogo(pastaCatalogo);
  const todas = new Map<string, string>();
  const saida: string[] = [];
  let total = 0;
  for (const arq of arquivos) {
    const nome = basename(arq);
    const lista = lerLista(arq);
    const erros = conferirLista(lista, generos, tags);
    for (const l of lista.linhas) {
      const k = chaveMusica(l.artista || "", l.titulo || "");
      if (todas.has(k) && todas.get(k) !== nome) erros.push(`${l.artista} - ${l.titulo}: já está em ${todas.get(k)}`);
      if (!todas.has(k)) todas.set(k, nome);
    }
    for (const e of erros.slice(0, 80)) saida.push(`${nome}: ${e}`);
    saida.push(`${nome}: ${lista.linhas.length} músicas, ${erros.length} erros`);
    total += erros.length;
  }
  return { linhas: saida, erros: total };
}
