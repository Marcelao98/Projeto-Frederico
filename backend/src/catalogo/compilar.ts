/**
 * Compila o catálogo (acervo/catalogo/*.csv) no catalogo.db e confere as regras.
 *
 *     npx tsx src/catalogo/compilar.ts              # gera acervo/catalogo.db
 *     npx tsx src/catalogo/compilar.ts --conferir   # só confere, não grava
 *
 * Regras (docs/etapas/banco-fredify.md): toda música com gênero, energia,
 * animação, ≥ 2 climas e popularidade; ano e fonte viva (a oficial é a
 * preferida; a não oficial entra marcada). As faixas do lote "rpg-legado"
 * (vindas do musicas.json) e as marcadas "revisar" têm parte disso cobrado só
 * como aviso. Erro barra a compilação; aviso só é contado.
 */

import { mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "./sqlite";
import { fileURLToPath } from "node:url";
import { normalizar } from "@painel/comum/texto";
import { ESQUEMA_DO_CATALOGO, PASTA_ACERVO } from "../config";
import { lerTabela } from "../dados/csv";

/** Como uma expressão é guardada e procurada: minúscula, sem acento nem pontuação. */
export function chave(texto: string): string {
  return (normalizar(texto).replaceAll("'", "").match(/[a-z0-9&+-]+/g) ?? []).join(" ");
}

export const PASTA_CATALOGO = join(PASTA_ACERVO, "catalogo");
export const SAIDA_PADRAO = join(PASTA_ACERVO, "catalogo.db");

const LOTES_LEGADO = new Set(["rpg-legado"]);
const GAVETAS = ["clima", "ocasiao", "tema", "instrumento", "cenario"];
const CAMPOS = new Set([
  "popularidade-alta", "essencial", "canta-junto", "ao-vivo", "acustico", "sem-voz",
  "com-voz", "nao-explicita", "internacional", "brasileira", "estavel",
]);
const EPOCA_RE = /^(\d{4}-\d{4}|ate-\d{4}|ultimos-\d+-(anos|meses))$/;
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const TABELAS = [
  "generos", "tags", "ocasioes_perfil", "palavras", "obras", "artistas", "musicas",
  "musica_artista", "musica_genero", "musica_tag", "fontes",
] as const;
type Linha = Record<string, string>;
export type Dados = Record<(typeof TABELAS)[number], Linha[]>;

export interface Resultado {
  erros: string[];
  avisos: Map<string, number>;
}

/** Número inteiro do CSV; vazio = não informado. Texto que não é número é erro. */
function inteiro(v: string | undefined): number | null {
  const texto = (v ?? "").trim();
  if (!texto) return null;
  if (!/^[+-]?\d+$/.test(texto)) throw new Error(`esperava um número inteiro, veio '${texto}'`);
  return Number(texto);
}

function decimal(v: string): number {
  const n = Number(v);
  if (!v.trim() || Number.isNaN(n)) throw new Error(`esperava um número, veio '${v}'`);
  return n;
}

export function carregar(pasta: string = PASTA_CATALOGO): Dados {
  const d = {} as Dados;
  for (const nome of TABELAS) d[nome] = lerTabela(readFileSync(join(pasta, `${nome}.csv`), "utf-8"), ";").linhas;
  return d;
}

export function conferir(d: Dados): Resultado {
  const r: Resultado = { erros: [], avisos: new Map() };
  const err = (e: string) => r.erros.push(e);
  const aviso = (tipo: string) => r.avisos.set(tipo, (r.avisos.get(tipo) ?? 0) + 1);

  const generos = new Map(d.generos.map((g) => [g.id, g]));
  const tags = new Map(d.tags.map((t) => [t.id, t]));
  const obras = new Set(d.obras.map((o) => o.id));
  const artistas = new Set(d.artistas.map((a) => a.id));
  const listas: [string, Linha[]][] = [
    ["gênero", d.generos], ["tag", d.tags], ["obra", d.obras], ["artista", d.artistas], ["música", d.musicas],
  ];
  for (const [nome, linhas] of listas) {
    const vistos = new Set<string>();
    for (const l of linhas) {
      if (vistos.has(l.id)) err(`${nome} repetido: ${l.id}`);
      vistos.add(l.id);
      if (nome !== "música" && !ID_RE.test(l.id)) {
        err(`${nome} com id fora do padrão (minúsculas, sem acento, hífen): '${l.id}'`);
      }
    }
  }

  for (const g of generos.values()) {
    const visto = new Set<string>();
    let atual = g.id;
    while (atual) {
      if (visto.has(atual)) {
        err(`gênero em ciclo: ${g.id}`);
        break;
      }
      visto.add(atual);
      const pai = generos.get(atual)?.pai ?? "";
      if (pai && !generos.has(pai)) {
        err(`gênero ${atual}: pai ${pai} não existe`);
        break;
      }
      atual = pai;
    }
  }
  for (const t of tags.values()) if (!GAVETAS.includes(t.gaveta)) err(`tag ${t.id}: gaveta '${t.gaveta}' não existe`);

  const tagDe = (gaveta: string, alvo: string) => tags.get(alvo)?.gaveta === gaveta;
  const alvoOk = (tipo: string, alvo: string) => {
    if (tipo === "genero") return generos.has(alvo);
    if (GAVETAS.includes(tipo)) return tagDe(tipo, alvo);
    if (tipo === "epoca") return EPOCA_RE.test(alvo);
    if (tipo === "campo") return CAMPOS.has(alvo);
    return false;
  };

  const perfis = new Set<string>();
  for (const p of d.ocasioes_perfil) {
    const oc = p.ocasiao;
    perfis.add(oc);
    if (!tagDe("ocasiao", oc)) err(`perfil de ocasião que não existe: ${oc}`);
    for (const g of p.generos_combinam.split("|")) if (!generos.has(g)) err(`perfil ${oc}: gênero ${g} não existe`);
    const combinam = p.climas_combinam.split("|");
    const evitar = p.climas_evitar.split("|");
    for (const c of [...combinam, ...evitar]) if (!tagDe("clima", c)) err(`perfil ${oc}: clima ${c} não existe`);
    if (combinam.some((c) => evitar.includes(c))) err(`perfil ${oc}: clima ao mesmo tempo em combinam e evitar`);
    const min = decimal(p.energia_min);
    const max = decimal(p.energia_max);
    if (!(1 <= min && min <= max && max <= 5)) err(`perfil ${oc}: energia fora de 1–5`);
    if (!["sim", "nao", "qualquer"].includes(p.voz)) err(`perfil ${oc}: voz '${p.voz}'`);
  }
  for (const oc of tags.values()) {
    if (oc.gaveta === "ocasiao" && !perfis.has(oc.id)) err(`ocasião sem perfil: ${oc.id}`);
  }

  const vistas = new Set<string>();
  for (const p of d.palavras) {
    const identidade = JSON.stringify([chave(p.palavra), p.tipo, p.alvo]);
    if (vistas.has(identidade)) err(`gíria repetida: ${p.palavra} → ${p.tipo}:${p.alvo}`);
    vistas.add(identidade);
    if (!alvoOk(p.tipo, p.alvo)) err(`gíria '${p.palavra}' aponta pra ${p.tipo}:${p.alvo}, que não existe`);
    const peso = decimal(p.peso);
    if (!(0 < peso && peso <= 1)) err(`gíria '${p.palavra}': peso fora de 0–1`);
  }

  const musicas = new Map(d.musicas.map((m) => [m.id, m]));
  const generosDe = new Map<string, string[]>();
  const climasDe = new Map<string, string[]>();
  const fontesDe = new Map<string, Linha[]>();
  const juntar = <T>(mapa: Map<string, T[]>, k: string, v: T) => {
    const lista = mapa.get(k);
    if (lista) lista.push(v);
    else mapa.set(k, [v]);
  };
  for (const l of d.musica_genero) {
    if (!musicas.has(l.musica) || !generos.has(l.genero)) err(`musica_genero inválido: ${l.musica} → ${l.genero}`);
    juntar(generosDe, l.musica, l.genero);
  }
  for (const l of d.musica_tag) {
    if (!musicas.has(l.musica) || !tags.has(l.tag)) err(`musica_tag inválido: ${l.musica} → ${l.tag}`);
    else if (tags.get(l.tag)!.gaveta === "clima") juntar(climasDe, l.musica, l.tag);
  }
  for (const l of d.musica_artista) {
    if (!musicas.has(l.musica) || !artistas.has(l.artista)) err(`musica_artista inválido: ${l.musica} → ${l.artista}`);
  }
  for (const l of d.fontes) {
    if (!musicas.has(l.musica)) err(`fonte de música que não existe: ${l.musica}`);
    juntar(fontesDe, l.musica, l);
  }

  const anoMax = new Date().getFullYear() + 1;
  for (const m of musicas.values()) {
    const mid = m.id;
    const legado = LOTES_LEGADO.has(m.lote);
    if (m.obra && !obras.has(m.obra)) err(`${mid}: obra ${m.obra} não existe`);
    if (!generosDe.get(mid)?.length) err(`${mid}: sem gênero`);
    if (!m.popularidade.trim()) err(`${mid}: sem popularidade`);
    if (m.revisar === "1") aviso("música marcada pra revisar (sem clima/energia)");
    else {
      if (!m.energia.trim() || !m.animacao.trim()) err(`${mid}: sem energia ou animação`);
      if ((climasDe.get(mid)?.length ?? 0) < 2) err(`${mid}: menos de 2 climas`);
    }
    const ano = inteiro(m.ano);
    if (ano !== null && !(1600 <= ano && ano <= anoMax)) err(`${mid}: ano ${ano} estranho`);
    const fontes = fontesDe.get(mid) ?? [];
    if (!fontes.length) err(`${mid}: sem fonte`);
    const cobrancas: [string, boolean][] = [
      ["sem ano", ano !== null],
      ["sem fonte viva", fontes.some((f) => f.viva === "1")],
    ];
    for (const [falta, ok] of cobrancas) {
      if (ok) continue;
      if (legado) aviso(`legado ${falta}`);
      else err(`${mid}: ${falta}`);
    }
  }
  return r;
}

type Palavra = [palavra: string, tipo: string, alvo: string, peso: number];

/** Todo gênero, tag, obra e artista também é palavra (pelo nome e pelo id). */
function palavrasAutomaticas(d: Dados): Palavra[] {
  const saida: Palavra[] = [];
  for (const g of d.generos) {
    saida.push([g.nome, "genero", g.id, 1.0], [g.id.replaceAll("-", " "), "genero", g.id, 1.0]);
  }
  for (const t of d.tags) {
    const nome = normalizar(t.nome).replace(/^rpg: /, ""); // "RPG: taverna" também é "taverna"
    saida.push([nome, t.gaveta, t.id, 0.9], [t.id.replaceAll("-", " "), t.gaveta, t.id, 0.9]);
  }
  for (const o of d.obras) {
    saida.push([o.nome, "obra", o.id, 1.0]);
    for (const apelido of (o.apelidos ?? "").split("|")) if (apelido) saida.push([apelido, "obra", o.id, 1.0]);
  }
  for (const a of d.artistas) saida.push([a.nome, "artista", a.id, 1.0]);
  return saida.map(([p, t, a, w]): Palavra => [chave(p), t, a, w]).filter(([p]) => p);
}

type Valor = string | number | null;

export function gravar(d: Dados, saida: string): void {
  mkdirSync(dirname(saida), { recursive: true });
  const tmp = saida.replace(/\.[^./\\]*$/, "") + ".tmp";
  rmSync(tmp, { force: true });
  const con = new DatabaseSync(tmp);
  try {
    con.exec(readFileSync(ESQUEMA_DO_CATALOGO, "utf-8"));
    con.exec("BEGIN");
    const n = (v: string | undefined): Valor => (v === undefined || v === "" ? null : v);
    const inserir = (sql: string, linhas: Valor[][]) => {
      const comando = con.prepare(sql);
      for (const l of linhas) comando.run(...l);
    };
    inserir("INSERT INTO genero VALUES (?,?,?,?)", d.generos.map((g) => [g.id, g.nome, n(g.pai), n(g.nota)]));
    inserir("INSERT INTO tag VALUES (?,?,?,?)", d.tags.map((t) => [t.id, t.gaveta, t.nome, n(t.nota)]));
    inserir("INSERT INTO obra VALUES (?,?,?,?)", d.obras.map((o) => [o.id, o.nome, o.tipo, inteiro(o.ano)]));
    inserir(
      "INSERT INTO artista VALUES (?,?,?,?,?,?,?)",
      d.artistas.map((a) => [a.id, a.nome, n(a.tipo), n(a.pais), n(a.regiao), inteiro(a.ano_inicio), n(a.mbid)]),
    );
    const colunas = [
      "id", "titulo", "ano", "duracao", "idioma", "obra", "energia", "animacao", "tem_voz",
      "canta_junto", "ao_vivo", "explicita", "popularidade", "essencial", "mbid", "isrc",
      "lote", "revisar", "nome_original", "estavel",
    ];
    const inteiros = new Set([
      "ano", "duracao", "energia", "animacao", "tem_voz", "canta_junto", "ao_vivo",
      "explicita", "popularidade", "essencial", "revisar", "estavel",
    ]);
    inserir(
      `INSERT INTO musica VALUES (${colunas.map(() => "?").join(",")})`,
      d.musicas.map((m) => colunas.map((c) => (inteiros.has(c) ? inteiro(m[c]) : n(m[c])))),
    );
    inserir("INSERT INTO musica_artista VALUES (?,?,?)", d.musica_artista.map((l) => [l.musica, l.artista, l.papel]));
    inserir("INSERT INTO musica_genero VALUES (?,?,?)", d.musica_genero.map((l) => [l.musica, l.genero, decimal(l.peso)]));
    inserir(
      "INSERT INTO musica_tag VALUES (?,?,?,?)",
      d.musica_tag.map((l) => [l.musica, l.tag, decimal(l.peso), l.quem_marcou]),
    );
    inserir(
      "INSERT INTO fonte VALUES (?,?,?,?,?,?)",
      d.fontes.map((l) => [l.musica, l.tipo, l.endereco, inteiro(l.oficial), inteiro(l.viva), n(l.conferida_em)]),
    );
    inserir("INSERT INTO palavra VALUES (?,?,?,?)", d.palavras.map((p) => [chave(p.palavra), p.tipo, p.alvo, decimal(p.peso)]));
    // As automáticas não passam por cima de uma gíria escrita à mão.
    inserir("INSERT OR IGNORE INTO palavra VALUES (?,?,?,?)", palavrasAutomaticas(d));
    inserir(
      "INSERT INTO ocasiao_perfil VALUES (?,?,?,?,?,?,?,?)",
      d.ocasioes_perfil.map((p) => [
        p.ocasiao, p.generos_combinam, inteiro(p.energia_min), inteiro(p.energia_max),
        p.voz, p.climas_combinam, p.climas_evitar, p.estavel || "qualquer",
      ]),
    );
    con.exec(`
      INSERT INTO busca (musica, titulo, artista, obra, generos, tags)
      SELECT m.id, m.titulo || ' ' || COALESCE(m.nome_original, ''),
             COALESCE((SELECT group_concat(a.nome, ' ') FROM musica_artista ma
                       JOIN artista a ON a.id = ma.artista WHERE ma.musica = m.id), ''),
             COALESCE((SELECT o.nome FROM obra o WHERE o.id = m.obra), ''),
             COALESCE((SELECT group_concat(g.nome, ' ') FROM musica_genero mg
                       JOIN genero g ON g.id = mg.genero WHERE mg.musica = m.id), ''),
             COALESCE((SELECT group_concat(t.nome, ' ') FROM musica_tag mt
                       JOIN tag t ON t.id = mt.tag WHERE mt.musica = m.id), '')
      FROM musica m`);
    inserir("INSERT INTO info VALUES (?,?)", [
      ["musicas", String(d.musicas.length)],
      ["compilado_em", new Date().toISOString().slice(0, 10)],
    ]);
    const problemas = con.prepare("PRAGMA foreign_key_check").all();
    if (problemas.length) {
      throw new Error(`chave estrangeira quebrada no catálogo: ${JSON.stringify(problemas.slice(0, 5))}`);
    }
    con.exec("COMMIT");
  } finally {
    con.close();
  }
  renameSync(tmp, saida);
}

/** Confere e, se não tiver erro, grava. `saida` null = só confere. */
export function compilar(pasta: string = PASTA_CATALOGO, saida: string | null = SAIDA_PADRAO): Resultado {
  const d = carregar(pasta);
  const r = conferir(d);
  if (!r.erros.length && saida !== null) gravar(d, saida);
  return r;
}

function principal(args: string[]): number {
  const soConferir = args.includes("--conferir");
  const i = args.indexOf("--saida");
  const saida = i >= 0 ? args[i + 1] : SAIDA_PADRAO;
  const r = compilar(PASTA_CATALOGO, soConferir ? null : saida);
  for (const e of r.erros.slice(0, 50)) console.log("ERRO:", e);
  if (r.erros.length > 50) console.log(`... e mais ${r.erros.length - 50} erros`);
  for (const [tipo, qtd] of [...r.avisos].sort()) console.log(`aviso: ${tipo}: ${qtd}`);
  if (r.erros.length) {
    console.log(`${r.erros.length} erros: catálogo NÃO compilado.`);
    return 1;
  }
  console.log(soConferir ? "Catálogo conferido." : `Catálogo compilado em ${saida}.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(principal(process.argv.slice(2)));
