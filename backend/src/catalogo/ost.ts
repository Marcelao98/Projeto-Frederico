/**
 * Trilhas instrumentais (jogo, anime, filme, Ghibli) no catálogo: o formato e a importação.
 *
 * Lógica pura (sem rede): quem fala com o YouTube é backend/ferramentas/catalogo-ost.ts.
 * O guia completo é docs/etapas/catalogo-ost.md.
 *
 *     acervo/catalogo/ost/obras.csv        as obras (o Marcelo corta e acrescenta)
 *     acervo/catalogo/ost/faixas/<id>.csv  as faixas REAIS da playlist (a ferramenta
 *                                          extrai) + as colunas de classificação
 *                                          (a IA preenche, uma obra por vez)
 *
 * O nome e o link de cada faixa vêm da playlist do YouTube, nunca da IA: assim
 * não tem faixa inventada. A IA só classifica.
 */

import { join } from "node:path";
import { aparar, normalizar, slug } from "@painel/comum/texto";
import type { Video } from "./bloco";
import { PASTA_CATALOGO } from "./compilar";
import { colunasDe, gravar, ler, literal, regex, type Linha } from "./tabelas";

export const PASTA_OST = join(PASTA_CATALOGO, "ost");
export const PASTA_FAIXAS = join(PASTA_OST, "faixas");
export const LOTE = "ost";

export const COLUNAS_OBRA = ["id", "nome", "tipo", "ano", "compositor", "apelidos", "grupo", "meta", "playlist", "nota"];
// As 6 primeiras a ferramenta preenche; o resto é a classificação.
export const COLUNAS_FAIXA = [
  "ordem", "titulo", "link", "duracao", "canal", "oficial",
  "fora", "uso", "cenarios", "climas", "energia", "animacao", "tem_voz", "estavel",
  "instrumentos", "ocasioes", "popularidade", "essencial", "nota",
]; // prettier-ignore
const GENERO_DO_TIPO: Record<string, string> = {
  jogo: "trilha-de-jogo",
  anime: "trilha-de-anime",
  filme: "trilha-de-filme",
  série: "trilha-de-serie",
  novela: "trilha-de-novela",
  álbum: "epic-music",
  "visual novel": "trilha-de-jogo",
};
const DURACAO_MIN = 40; // menos é vinheta
const DURACAO_MAX = 900; // mais é compilação ("1 hour")

const LIXO_NO_NOME = regex(
  "\\b(cover|covers|remix|piano version|piano cover|piano solo|for piano|piano arrangement|electone|orchestral cover|guitar cover|lyrics?|letra|" +
    "1 hour|one hour|10 hours|extended|slowed|sped up|nightcore|8d audio|reaction|tutorial|" +
    "music box|lofi|lo-fi|ringtone|trailer|teaser|gameplay|walkthrough|full album|full soundtrack|" +
    "full ost|complete soundtrack|ost compilation)\\b",
);
const ROTULO = regex(
  "\\b(music|song|songs|ambien[\\p{L}\\p{N}_]*|soundtrack|ost|epic|medieval|fantasy|celtic|relaxing|" + "rpg|d&d|dnd|tabletop|instrumental|official|video|audio)\\b",
);
// Playlist que é arranjo, não a trilha: piano, lofi, cover, remix, compilação de 1 hora...
const PLAYLIST_RUIM = regex("cover|remix|piano|lofi|lo-fi|\\b1 hour|\\b10 hours|music box|reaction|" + "orchestral version|8.?bit version|acapella|a cappella");
const TRILHA_NO_NOME = regex("\\b(original|soundtrack|ost)\\b");

export type Obra = Linha & { proprios?: string[] };

export const obras = (pasta: string = PASTA_OST): Linha[] => ler(join(pasta, "obras.csv"));
export const faixasDe = (obraId: string, pasta: string = PASTA_FAIXAS): Linha[] => ler(join(pasta, `${obraId}.csv`));

// ---------- extrair (o que a ferramenta decide com o que o YouTube devolveu) ----------

const SEP = "[-–:|]";
const TRILHA = "(?:OST|O\\.S\\.T\\.|Soundtrack)";
const LIMPEZAS: [RegExp, string][] = [
  [regex("「[^」]*」|【[^】]*】|\\[[^\\]]*(?:OST|Soundtrack|HD|HQ|Audio|Official)[^\\]]*\\]", "giu"), ""],
  [regex("\\([^()]*(?:Original|Soundtrack|OST|Official|Audio|HD|HQ|From [\"“'])[^()]*(?:\\)|$)", "giu"), ""],
  [regex(`^.*?\\b${TRILHA}\\s*${SEP}\\s*`, "iu"), ""],
];
// "Souls of Fire - Dark Souls Soundtrack 01" / "Greenpath | Hollow Knight OST" / "… | Epic Medieval Music"
const RABO_DE_TRILHA = regex(`\\s*[-–|]\\s*[^-–|]*\\b${TRILHA}\\b[^-–|]*$`, "iu");
const EMOJI = /[\u{1F300}-\u{1FAFF}☀-➿]/gu;
const NUMERO_NA_FRENTE = /^\s*(?:track\s*)?\d{1,3}\s*[.\-–)]?\s+/iu;
const SO_TRILHA_NO_FIM = /\s*[-–|]\s*(?:OST|Soundtrack)\s*$/iu;

/** 'Hollow Knight OST - Greenpath' → 'Greenpath'; '01. Dirtmouth' → 'Dirtmouth'. */
export function limparTitulo(titulo: string, obraNome = ""): string {
  let t = titulo;
  for (const [re, por] of LIMPEZAS) t = t.replace(re, por);
  if (obraNome) {
    // "Elden Ring - Godrick the Grafted" / "Godrick the Grafted | Elden Ring"
    const nome = literal(obraNome);
    t = t.replace(new RegExp(`^\\s*${nome}\\s*${SEP}\\s*`, "iu"), "");
    t = t.replace(new RegExp(`\\s*[-–|]\\s*${nome}\\s*$`, "iu"), "");
  }
  t = t.replace(RABO_DE_TRILHA, "");
  const partes = t.split("|").map((x) => x.trim()).filter(Boolean);
  if (partes.length > 1) {
    // "🎵 RPG Combat Music | Paladin's Resolve": fica a parte que é nome, não rótulo
    t = partes.find((x) => !ROTULO.test(x)) ?? partes[0];
  }
  t = t.replace(EMOJI, "").replace(NUMERO_NA_FRENTE, "").replace(SO_TRILHA_NO_FIM, "");
  return aparar(t.replace(/\s{2,}/g, " "), " -–|:");
}

const soLetras = (t: string) => normalizar(t).replace(/[^a-z0-9]/g, "");
function bate(a: string, b: string): boolean {
  const curto = soLetras(a);
  return Boolean(curto) && soLetras(b).includes(curto);
}

const pedacos = (itens: string | undefined) => (itens ?? "").split("|").filter(Boolean);

/** O nome e os apelidos SÓ dessa obra ('ghibli', 'zelda', 'souls' são de várias: não servem pra achar a playlist). */
export function nomesProprios(obra: Linha, todas: Linha[]): string[] {
  const contagem = new Map<string, number>();
  for (const o of todas) for (const a of new Set(pedacos(o.apelidos))) contagem.set(a, (contagem.get(a) ?? 0) + 1);
  return [obra.nome, ...pedacos(obra.apelidos).filter((a) => contagem.get(a) === 1)];
}

/** Quanto uma playlist parece a trilha dessa obra (maior = melhor). 0 = não serve. */
export function notaDaPlaylist(obra: Obra, titulo: string, nValidas: number, canal = ""): number {
  if (!nValidas || PLAYLIST_RUIM.test(titulo)) return 0;
  const nomes = obra.proprios?.length ? obra.proprios : [obra.nome];
  const doArtista = obra.tipo === "álbum" && pedacos(obra.compositor).some((c) => bate(c, canal));
  if (!nomes.some((n) => bate(n, titulo)) && !doArtista) return 0;
  let nota = Math.min(nValidas, 120);
  if (obra.tipo !== "álbum" && TRILHA_NO_NOME.test(titulo)) nota += 15;
  return nota;
}

/** Das entradas de uma playlist: as que são faixa da trilha, limpas e sem repetir. */
export function faixasValidas(obra: Linha, videos: Video[]): Linha[] {
  const saida: Linha[] = [];
  const vistas = new Set<string>();
  const compositores = pedacos(obra.compositor);
  for (const v of videos) {
    const bruto = v.title || "";
    if (!v.id || ["[deleted video]", "[private video]"].includes(bruto.toLowerCase())) continue;
    const d = v.duration;
    if (d !== null && d !== undefined && (d < DURACAO_MIN || d > DURACAO_MAX)) continue;
    if (LIXO_NO_NOME.test(bruto)) continue;
    const titulo = limparTitulo(bruto, obra.nome) || bruto;
    const k = slug(titulo);
    if (!k || vistas.has(k)) continue;
    vistas.add(k);
    const canal = v.channel || v.uploader || "";
    const oficial = canal.endsWith(" - Topic") || compositores.some((c) => bate(c, canal));
    // Artista/estilo: só o que o próprio artista subiu (fora: música feita por IA, cópia).
    if (obra.tipo === "álbum" && !oficial) continue;
    saida.push({ titulo, link: `https://www.youtube.com/watch?v=${v.id}`, duracao: d ? String(Math.trunc(d)) : "", canal, oficial: oficial ? "1" : "0" });
  }
  saida.forEach((f, i) => (f.ordem = String(i + 1)));
  return saida;
}

// ---------- classificar (formato compacto de uma linha por faixa) ----------

export const MARCA = "ordem|uso|cenarios|climas|energia|animacao|flags|instrumentos|ocasioes|popularidade|nota";
// flags: V = tem voz (coral com letra conta), S = estável (sem susto/pico: serve de fundo),
//        E = essencial (a faixa mais famosa da obra), X = fora (não é faixa boa: vinheta, jingle, repetida)

/** Grava as marcas compactas nas faixas (pela ordem). Devolve [quantas, erros]. */
export function aplicarMarcas(faixas: Linha[], linhas: string[]): [number, string[]] {
  const porOrdem = new Map(faixas.map((f) => [f.ordem, f]));
  const erros: string[] = [];
  let n = 0;
  const lista = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean).join("|");
  for (const crua of linhas) {
    const bruta = crua.trim();
    if (!bruta || bruta.startsWith("#")) continue;
    const c = [...bruta.split("|").map((x) => x.trim()), ...Array<string>(11).fill("")];
    const f = porOrdem.get(c[0]);
    if (!f) {
      erros.push(`faixa '${c[0]}' não existe`);
      continue;
    }
    const flags = c[6].toUpperCase();
    Object.assign(f, {
      fora: flags.includes("X") ? "1" : "0", uso: lista(c[1]), cenarios: lista(c[2]),
      climas: lista(c[3]), energia: c[4], animacao: c[5],
      tem_voz: flags.includes("V") ? "1" : "0", estavel: flags.includes("S") ? "1" : "0",
      essencial: flags.includes("E") ? "1" : "0", instrumentos: lista(c[7]),
      ocasioes: lista(c[8]), popularidade: c[9], nota: c[10],
    }); // prettier-ignore
    n += 1;
  }
  return [n, erros];
}

/** Erros da classificação de uma obra (tags: id -> gaveta). */
export function conferirFaixas(faixas: Linha[], tags: Map<string, string>): string[] {
  const erros: string[] = [];
  for (const f of faixas) {
    if (f.fora === "1" || !f.climas) continue;
    const onde = `faixa ${f.ordem} (${f.titulo})`;
    for (const [col, gaveta, minimo, maximo] of [["climas", "clima", 2, 4], ["cenarios", "cenario", 0, 3], ["instrumentos", "instrumento", 0, 3]] as const) {
      const ids = pedacos(f[col]);
      if (ids.length < minimo || ids.length > maximo) erros.push(`${onde}: ${col} precisa de ${minimo} a ${maximo}`);
      for (const x of ids) if (tags.get(x) !== gaveta) erros.push(`${onde}: ${gaveta} '${x}' não existe`);
    }
    for (const col of ["uso", "ocasioes"]) {
      const ids = pedacos(f[col]);
      for (const x of ids) if (tags.get(x) !== "ocasiao") erros.push(`${onde}: ocasião '${x}' não existe`);
      if (col === "uso") for (const x of ids) if (!x.startsWith("rpg-")) erros.push(`${onde}: uso '${x}' tem que ser rpg-*`);
      if (col === "ocasioes") for (const x of ids) if (x.startsWith("rpg-")) erros.push(`${onde}: '${x}' é de RPG: vai em uso`);
    }
    for (const [col, min, max] of [["energia", 1, 5], ["animacao", 1, 5], ["popularidade", 0, 100]] as const) {
      const v = f[col] ?? "";
      if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max) erros.push(`${onde}: ${col} '${v}' (de ${min} a ${max})`);
    }
  }
  return erros;
}

export function situacao(faixas: Linha[]): string {
  if (!faixas.length) return "falta extrair";
  const marcadas = faixas.filter((f) => f.climas || f.fora === "1");
  return marcadas.length < faixas.length ? `falta classificar ${faixas.length - marcadas.length}` : "PRONTA";
}

// ---------- importar pro catálogo ----------

export interface Importacao {
  obras: number;
  entraram: number;
  fora: number;
  repetidasDoLegado: number;
  semClassificar: number;
  erros: string[];
}

const NOMES = ["musicas", "obras", "artistas", "musica_artista", "musica_genero", "musica_tag", "fontes"] as const;
const porId = (a: Linha, b: Linha) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Põe as faixas classificadas no catálogo (lote 'ost'). Idempotente: refaz o lote inteiro. */
export function importar(pastaCat: string, pastaOst: string = PASTA_OST): Importacao {
  const rel: Importacao = { obras: 0, entraram: 0, fora: 0, repetidasDoLegado: 0, semClassificar: 0, erros: [] };
  const t = Object.fromEntries(NOMES.map((n) => [n, ler(join(pastaCat, `${n}.csv`))])) as Record<(typeof NOMES)[number], Linha[]>;
  const cab = Object.fromEntries(NOMES.map((n) => [n, colunasDe(join(pastaCat, `${n}.csv`))]));
  const velhas = new Set(t.musicas.filter((m) => m.lote === LOTE).map((m) => m.id));
  // O 'links' já conferiu esses vídeos: refazer o lote não pode apagar isso.
  const conferidas = new Map(t.fontes.filter((f) => velhas.has(f.musica) && f.conferida_em).map((f) => [`${f.musica}\u0000${f.endereco}`, [f.viva, f.conferida_em]]));
  for (const n of ["musica_artista", "musica_genero", "musica_tag", "fontes"] as const) t[n] = t[n].filter((l) => !velhas.has(l.musica));
  t.musicas = t.musicas.filter((m) => m.lote !== LOTE);
  const ids = new Set(t.musicas.map((m) => m.id));
  // A mesma faixa que já veio do acervo antigo (rpg-legado) não entra de novo.
  const legado = new Set(t.musicas.filter((m) => m.obra).map((m) => `${m.obra}\u0000${slug(m.titulo)}`));
  const obrasCat = new Map(t.obras.map((o) => [o.id, o]));
  const artistas = new Map(t.artistas.map((a) => [a.id, a]));
  const tags = new Map(ler(join(pastaCat, "tags.csv")).map((x) => [x.id, x.gaveta]));

  for (const o of obras(pastaOst)) {
    const faixas = faixasDe(o.id, join(pastaOst, "faixas"));
    if (!faixas.length) continue;
    rel.erros.push(...conferirFaixas(faixas, tags).map((e) => `${o.id}: ${e}`));
    const prontas = faixas.filter((f) => f.climas && f.fora !== "1");
    rel.fora += faixas.filter((f) => f.fora === "1").length;
    rel.semClassificar += faixas.filter((f) => !f.climas && f.fora !== "1").length;
    if (!prontas.length) continue;
    rel.obras += 1;
    const jaTem = obrasCat.get(o.id);
    if (!jaTem) obrasCat.set(o.id, { id: o.id, nome: o.nome, tipo: o.tipo, ano: o.ano, apelidos: o.apelidos ?? "" });
    // Junta os apelidos novos (ex.: 'ghibli') aos que já tinha.
    else if (o.apelidos) jaTem.apelidos = [...new Set([...pedacos(jaTem.apelidos), ...o.apelidos.split("|")])].join("|");
    const compositores = (o.compositor ?? "").split("|").map((c) => c.trim()).filter(Boolean);
    const genero = GENERO_DO_TIPO[o.tipo] ?? "trilha-sonora";
    for (const f of prontas) {
      if (legado.has(`${o.id}\u0000${slug(f.titulo)}`)) {
        rel.repetidasDoLegado += 1;
        continue;
      }
      const base = aparar(`${o.id}-${slug(f.titulo)}`.slice(0, 90), "-");
      let mid = base;
      for (let n = 2; ids.has(mid); n++) mid = `${base}-${n}`;
      ids.add(mid);
      t.musicas.push({
        id: mid, titulo: f.titulo, ano: o.ano, duracao: f.duracao,
        idioma: "", obra: o.id, energia: f.energia, animacao: f.animacao,
        tem_voz: f.tem_voz || "0", canta_junto: "0", ao_vivo: "0", explicita: "0",
        popularidade: f.popularidade, essencial: f.essencial || "0", mbid: "",
        isrc: "", lote: LOTE, revisar: "0", nome_original: "", estavel: f.estavel,
      }); // prettier-ignore
      compositores.forEach((nome, i) => {
        const aid = slug(nome);
        if (!artistas.has(aid)) artistas.set(aid, { id: aid, nome, tipo: "", pais: "", regiao: "", ano_inicio: "", mbid: "" });
        t.musica_artista.push({ musica: mid, artista: aid, papel: i === 0 ? "principal" : "feat" });
      });
      t.musica_genero.push({ musica: mid, genero, peso: "1.0" });
      if ((f.nota ?? "").toLowerCase().includes("chiptune")) t.musica_genero.push({ musica: mid, genero: "chiptune", peso: "0.6" });
      const marcas = new Map<string, string>();
      pedacos(f.climas).forEach((c, i) => marcas.has(c) || marcas.set(c, i === 0 ? "1.0" : "0.8"));
      for (const col of ["uso", "cenarios", "ocasioes", "instrumentos"]) for (const x of pedacos(f[col])) if (!marcas.has(x)) marcas.set(x, "0.9");
      for (const [tag, peso] of marcas) t.musica_tag.push({ musica: mid, tag, peso, quem_marcou: "claude" });
      const [viva, quando] = conferidas.get(`${mid}\u0000${f.link}`) ?? ["1", ""];
      t.fontes.push({ musica: mid, tipo: "youtube", endereco: f.link, oficial: f.oficial || "0", viva, conferida_em: quando });
      rel.entraram += 1;
    }
  }
  t.obras = [...obrasCat.values()].sort(porId);
  t.artistas = [...artistas.values()].sort(porId);
  for (const n of NOMES) gravar(join(pastaCat, `${n}.csv`), cab[n], t[n]);
  return rel;
}
