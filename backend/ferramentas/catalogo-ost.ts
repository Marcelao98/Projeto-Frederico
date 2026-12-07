/**
 * Trilhas instrumentais no catálogo do Fredify: um comando por passo. De dentro de backend/.
 *
 * Guia: docs/etapas/catalogo-ost.md.
 *
 *     npm run catalogo-ost -- status                  o que falta (obra por obra e o total)
 *     npm run catalogo-ost -- extrair [ids...]        acha a playlist e tira as faixas reais
 *     npm run catalogo-ost -- mostrar <id>            as faixas da obra, enxutas, pra classificar
 *     npm run catalogo-ost -- marcar <id> <arquivo> [--resto-fora]
 *                                                     grava a classificação compacta ('-' = stdin)
 *     npm run catalogo-ost -- importar                põe tudo no catálogo, compila e testa
 *     npm run catalogo-ost -- links [--todas]         confere se os vídeos ainda estão no ar
 *
 * Extrair não gasta token: o nome e o link vêm da playlist do YouTube. Pode parar
 * e rodar de novo: só faz o que falta.
 */

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { Ytdlp } from "../src/audio/fontes/ytdlp";
import { PASTA_CATALOGO, compilar } from "../src/catalogo/compilar";
import * as ost from "../src/catalogo/ost";
import { colunasDe, gravar, hoje, ler, type Linha } from "../src/catalogo/tabelas";
import { pedidosDeOuro, pedir, ytdlpPronto } from "./youtube";

const PASTA_BACKEND = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FILTRO_PLAYLIST = "&sp=EgIQAw%3D%3D"; // a busca do YouTube só com playlists

const sair = (mensagem: string): never => {
  console.error(mensagem);
  process.exit(1);
};

async function candidatas(ytdlp: Ytdlp, obra: ost.Obra): Promise<string[]> {
  if (obra.playlist) return [obra.playlist];
  // Artista ou estilo (música épica, taverna): busca pelo nome.
  const termos =
    obra.tipo === "álbum"
      ? [obra.nome, `${obra.nome} playlist`]
      : [`${obra.nome} original soundtrack`, `${obra.nome} OST`, ...(obra.proprios ?? []).slice(1, 3).filter((a) => a.length >= 5).map((a) => `${a} soundtrack`)];
  const ids: string[] = [];
  for (const t of termos) {
    const r = await pedir(ytdlp, `https://www.youtube.com/results?search_query=${encodeURIComponent(t)}${FILTRO_PLAYLIST}`, { tentativas: 8, fim: 12 });
    for (const e of r?.entries ?? []) {
      if (e.id && !ids.includes(e.id) && ost.notaDaPlaylist(obra, e.title || "", 1, e.channel || e.uploader || "")) ids.push(e.id);
    }
  }
  return ids.slice(0, 5).map((i) => `https://www.youtube.com/playlist?list=${i}`);
}

async function extrair(ids: string[]): Promise<void> {
  const todas: ost.Obra[] = ost.obras();
  const alvo = todas.filter((o) => (ids.length ? ids.includes(o.id) : !ost.faixasDe(o.id).length));
  for (const o of todas) o.proprios = ost.nomesProprios(o, todas);
  console.log(`Extraindo ${alvo.length} obra(s).`);
  if (!alvo.length) return;
  const ytdlp = await ytdlpPronto();
  for (const o of alvo) {
    let melhor = "";
    let nota = 0;
    let faixas: Linha[] = [];
    for (const url of await candidatas(ytdlp, o)) {
      const pl = await pedir(ytdlp, url, { tentativas: 8 });
      if (!pl) continue;
      const validas = ost.faixasValidas(o, pl.entries ?? []);
      const n = o.playlist ? validas.length : ost.notaDaPlaylist(o, pl.title || "", validas.length, pl.channel || pl.uploader || "");
      if (n > nota) [melhor, nota, faixas] = [url, n, validas];
    }
    if (!faixas.length) {
      console.log(`  ${o.id}: NÃO achei playlist (ponha o link na coluna playlist do obras.csv)`);
      continue;
    }
    gravar(join(ost.PASTA_FAIXAS, `${o.id}.csv`), ost.COLUNAS_FAIXA, faixas);
    if (!o.playlist) o.playlist = melhor;
    console.log(`  ${o.id}: ${faixas.length} faixas  (${melhor})`);
    gravar(join(ost.PASTA_OST, "obras.csv"), ost.COLUNAS_OBRA, todas as Linha[]);
  }
}

function mostrar(obraId: string): void {
  const o = ost.obras().find((x) => x.id === obraId) ?? sair(`obra '${obraId}' não está no obras.csv`);
  const faixas = ost.faixasDe(obraId);
  console.log(`# ${o.nome} (${o.tipo}, ${o.ano}; ${o.compositor}) meta ${o.meta} | ${faixas.length} faixas`);
  console.log(`# marque assim: ${ost.MARCA}`);
  for (const f of faixas) {
    const feita = f.climas || f.fora === "1" ? "*" : " ";
    const d = Number(f.duracao);
    const dur = f.duracao ? `${Math.floor(d / 60)}:${String(d % 60).padStart(2, "0")}` : "?";
    console.log(`${feita}${f.ordem}|${f.titulo}|${dur}`);
  }
}

function marcar(obraId: string, arquivo: string, restoFora: boolean): void {
  const faixas = ost.faixasDe(obraId);
  if (!faixas.length) sair(`${obraId}: extraia antes`);
  const linhas = readFileSync(arquivo === "-" ? 0 : arquivo, "utf-8").split(/\r?\n/);
  const [n, erros] = ost.aplicarMarcas(faixas, linhas);
  // Escolheu as boas: o resto da playlist (repetida, vinheta, excesso) fica de fora.
  if (restoFora) for (const f of faixas) if (!f.climas && f.fora !== "1") f.fora = "1";
  const tags = new Map(ler(join(PASTA_CATALOGO, "tags.csv")).map((x) => [x.id, x.gaveta]));
  erros.push(...ost.conferirFaixas(faixas, tags));
  gravar(join(ost.PASTA_FAIXAS, `${obraId}.csv`), ost.COLUNAS_FAIXA, faixas);
  console.log(`${obraId}: ${n} marcadas; ${ost.situacao(faixas)}; ${erros.length} erro(s)`);
  for (const e of erros.slice(0, 30)) console.log("  ERRO", e);
}

function status(): void {
  const legado = ler(join(PASTA_CATALOGO, "musicas.csv")).filter((m) => m.lote === "rpg-legado").length;
  let total = 0;
  const porGrupo = new Map<string, [obras: number, boas: number]>();
  console.log(`${"obra".padEnd(40)} ${"faixas".padStart(6)} ${"boas".padStart(5)} situação`);
  for (const o of ost.obras()) {
    const f = ost.faixasDe(o.id);
    const boas = f.filter((x) => x.climas && x.fora !== "1").length;
    total += boas;
    const g = porGrupo.get(o.grupo || "?") ?? [0, 0];
    porGrupo.set(o.grupo || "?", [g[0] + 1, g[1] + boas]);
    console.log(`${o.id.slice(0, 40).padEnd(40)} ${String(f.length).padStart(6)} ${String(boas).padStart(5)} ${ost.situacao(f)}`);
  }
  const grupos = [...porGrupo].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k} ${v[1]} (${v[0]} obras)`);
  console.log(`\npor grupo: ${grupos.join(", ")}`);
  console.log(`Instrumentais: ${total} classificadas + ${legado} do RPG antigo = ${total + legado} (meta 5000)`);
}

/** true no ar, false fora (removido/privado), null = não deu pra saber agora. */
async function viva(link: string): Promise<boolean | null> {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Fredify" }, signal: AbortSignal.timeout(20_000) });
      if (r.ok) {
        await r.json();
        return true;
      }
      if ([400, 401, 404].includes(r.status)) return false; // removido, privado ou sem incorporação
      // 403/429: o YouTube segurando a gente; tenta de novo
    } catch {
      // rede: tenta de novo
    }
    await esperar((1 + i) * 1000);
  }
  return null;
}

/** Confere as fontes do catálogo e marca viva=0 nas que caíram. */
async function links(todas: boolean): Promise<void> {
  const caminho = join(PASTA_CATALOGO, "fontes.csv");
  const colunas = colunasDe(caminho);
  const fontes = ler(caminho);
  const dia = hoje();
  const fila = fontes.filter((f) => f.tipo.startsWith("youtube") && (todas || !f.conferida_em));
  console.log(`Conferindo ${fila.length} links (8 por vez)...`);
  let caidas = 0;
  let feitas = 0;
  let proxima = 0;
  const fio = async () => {
    while (proxima < fila.length) {
      const f = fila[proxima++];
      const ok = await viva(f.endereco);
      feitas += 1;
      if (ok !== null) {
        f.viva = ok ? "1" : "0";
        f.conferida_em = dia;
        if (!ok) caidas += 1;
      }
      if (feitas % 500 === 0) {
        console.log(`  ${feitas}/${fila.length} (${caidas} fora do ar)`);
        gravar(caminho, colunas, fontes);
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, fio));
  gravar(caminho, colunas, fontes);
  console.log(`Pronto: ${caidas} fora do ar (viva=0). Elas saem da busca até ganhar outro link.`);
}

async function importar(): Promise<number> {
  const rel = ost.importar(PASTA_CATALOGO);
  console.log(
    `${rel.entraram} faixas entraram de ${rel.obras} obras (${rel.fora} fora, ` +
      `${rel.repetidasDoLegado} já estavam no RPG antigo, ${rel.semClassificar} sem classificar)`,
  );
  for (const e of rel.erros.slice(0, 30)) console.log("  ERRO", e);
  const r = compilar();
  console.log("compilação", r.erros.length ? `com ${r.erros.length} ERROS: ${r.erros.slice(0, 5).join("; ")}` : "OK");
  const [ok, texto] = await pedidosDeOuro(PASTA_BACKEND);
  console.log("pedidos de ouro", ok ? "OK" : `com falhas:\n${texto}`);
  return !r.erros.length && ok && !rel.erros.length ? 0 : 1;
}

async function principal(): Promise<number> {
  const [comando, ...resto] = process.argv.slice(2);
  const opcoes = resto.filter((a) => a.startsWith("--"));
  const nomes = resto.filter((a) => !a.startsWith("--"));
  if (comando === "status") status();
  else if (comando === "extrair") await extrair(nomes);
  else if (comando === "mostrar" && nomes[0]) mostrar(nomes[0]);
  else if (comando === "marcar" && nomes.length === 2) marcar(nomes[0], nomes[1], opcoes.includes("--resto-fora"));
  else if (comando === "marcar" && nomes.length === 1 && resto.includes("-")) marcar(nomes[0], "-", opcoes.includes("--resto-fora"));
  else if (comando === "importar") return importar();
  else if (comando === "links") await links(opcoes.includes("--todas"));
  else sair("uso: npm run catalogo-ost -- status | extrair [ids...] | mostrar <id> | marcar <id> <arquivo> [--resto-fora] | importar | links [--todas]");
  return 0;
}

process.exitCode = await principal();
