/**
 * Enche o catálogo do Fredify: confere TODOS os blocos e põe no catálogo. Um comando só.
 *
 * Roda no computador do Marcelo, ou na nuvem no ambiente "Projeto-Frederico" (que
 * libera o MusicBrainz e o YouTube). De dentro de backend/:
 *
 *     npm run catalogo-bloco                  (confere, importa, compila, testa e envia)
 *     npm run catalogo-bloco -- status        o que falta em cada bloco
 *     npm run catalogo-bloco -- conferir-lista ../acervo/catalogo/blocos/bloco-03.csv [...]
 *
 * O que o comando sem nada faz, sozinho, em ordem:
 *  1. Confere cada música de acervo/catalogo/blocos/bloco-NN.csv no MusicBrainz
 *     (ano de verdade, mbid, duração) e acha o upload oficial no YouTube (canal
 *     Topic, VEVO, do artista). Os dois ao mesmo tempo. Grava ao lado de cada
 *     bloco: bloco-NN.musicbrainz.csv e bloco-NN.youtube.csv.
 *  2. Põe no catálogo as que têm link (as outras vão pro pendentes.csv), com o
 *     ano corrigido pelo MusicBrainz.
 *  3. Compila o catálogo e roda os pedidos de ouro.
 *  4. Escreve acervo/catalogo/blocos/relatorio.md e manda tudo pro GitHub
 *     (commit + push no main), se você não passar --sem-enviar.
 *
 * Demora umas 3 horas pra 5 mil músicas (dá pra deixar rodando de noite). Pode
 * parar (Ctrl+C) e rodar de novo: continua de onde parou, não refaz nada.
 * --so-importar pula a conferência (refaz só os passos 2 a 4).
 */

import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { dirname, join, resolve } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { Ytdlp } from "../src/audio/fontes/ytdlp";
import { chaveMusica, conferirArquivos, escolherGravacao, escolherVideo, escolherVideoIncerto, escolherVideoReserva, status, type Gravacao } from "../src/catalogo/bloco";
import { compilar } from "../src/catalogo/compilar";
import { PASTA_BLOCOS, importar, listasDeBlocos, type Relatorio } from "../src/catalogo/importar";
import { anexar, ler, type Linha } from "../src/catalogo/tabelas";
import { pedidosDeOuro, pedir, ytdlpPronto } from "./youtube";

const PASTA_BACKEND = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const AGENTE = "Fredify/0.8 (https://github.com/Marcelao98/Projeto-Frederico)";
const CAB_MB = ["artista", "titulo", "ano_lista", "ano_mb", "confere", "mbid", "duracao", "motivo"];
const CAB_YT = ["artista", "titulo", "endereco", "canal", "oficial", "duracao", "motivo"];
let parar = false;

// O Node desiste de cada endereço (IPv6, IPv4) em 250 ms; o MusicBrainz às vezes demora mais que isso pra atender.
setDefaultAutoSelectFamilyAttemptTimeout(5000);

/** [música, arquivo de saída] de tudo que ainda não foi conferido. */
function tarefas(sufixo: string): [Linha, string][] {
  const falta: [Linha, string][] = [];
  for (const lista of listasDeBlocos()) {
    const saida = `${lista.slice(0, -".csv".length)}.${sufixo}.csv`;
    const feitas = new Set(ler(saida).map((l) => chaveMusica(l.artista, l.titulo)));
    for (const m of ler(lista)) if (!feitas.has(chaveMusica(m.artista, m.titulo))) falta.push([m, saida]);
  }
  return falta;
}

async function conferirMusicbrainz(): Promise<void> {
  const fila = tarefas("musicbrainz");
  for (const [i, [m, saida]] of fila.entries()) {
    if (parar) return;
    const url = `https://musicbrainz.org/ws/2/recording/?${new URLSearchParams({ query: `recording:"${m.titulo}" AND artist:"${m.artista}"`, fmt: "json", limit: "25" })}`;
    let gravacoes: Gravacao[] | null = null;
    // O MusicBrainz recusa (503) quando está cheio: insiste na mesma música.
    for (let tentativa = 0; tentativa < 8 && !gravacoes && !parar; tentativa++) {
      try {
        const r = await fetch(url, { headers: { "User-Agent": AGENTE }, signal: AbortSignal.timeout(30_000) });
        if (!r.ok) throw new Error(String(r.status));
        gravacoes = ((await r.json()) as { recordings?: Gravacao[] }).recordings ?? [];
      } catch {
        await esperar((1.5 + tentativa) * 1000);
      }
    }
    if (!gravacoes) {
      console.log(`  MusicBrainz: desisti de ${m.artista} - ${m.titulo} (fica pra próxima rodada)`);
      continue;
    }
    const [g, motivo] = escolherGravacao(m.artista, m.titulo, gravacoes);
    const anoMb = g ? (g["first-release-date"] || "").slice(0, 4) : "";
    const composicao = (m.nota ?? "").includes("ano =");
    const confere = composicao || anoMb === m.ano ? "sim" : anoMb ? "NÃO" : "?";
    anexar(saida, CAB_MB, [m.artista, m.titulo, m.ano, anoMb, confere, g?.id ?? "", g?.length ? Math.round(g.length / 1000) : "", motivo]);
    if ((i + 1) % 100 === 0 || i + 1 === fila.length) console.log(`  MusicBrainz: ${i + 1}/${fila.length}`);
    await esperar(1100); // o MusicBrainz pede no máximo 1 por segundo
  }
}

async function fioYoutube(ytdlp: Ytdlp, fila: [Linha, string][], total: number): Promise<void> {
  while (!parar) {
    const item = fila.pop();
    if (!item) return;
    const [m, saida] = item;
    const videos = (await pedir(ytdlp, `ytsearch10:${m.artista} - ${m.titulo}`))?.entries;
    if (!videos) {
      console.log(`  YouTube: desisti de ${m.artista} - ${m.titulo} (fica pra próxima rodada)`);
      continue;
    }
    const nota = (m.nota ?? "").toLowerCase();
    const aoVivo = m.ao_vivo === "1" || nota.includes("ao vivo") || nota.includes("acústico");
    let [v, motivo] = escolherVideo(m.artista, m.titulo, videos, aoVivo);
    let oficial = v ? 1 : 0;
    if (!v) {
      // Sem oficial: tenta de novo pedindo o áudio oficial, depois aceita o mais visto.
      const mais = (await pedir(ytdlp, `ytsearch10:${m.artista} ${m.titulo} áudio oficial`))?.entries ?? [];
      [v, motivo] = escolherVideo(m.artista, m.titulo, mais, aoVivo);
      oficial = v ? 1 : 0;
      if (!v) [v, motivo] = escolherVideoReserva(m.artista, m.titulo, [...videos, ...mais], aoVivo);
      if (!v) [v, motivo] = escolherVideoIncerto(m.titulo, [...videos, ...mais], aoVivo);
    }
    anexar(saida, CAB_YT, [
      m.artista, m.titulo, v ? `https://www.youtube.com/watch?v=${v.id}` : "",
      v ? v.channel || v.uploader || "" : "", oficial, v?.duration ? Math.trunc(v.duration) : "", motivo,
    ]); // prettier-ignore
    const feitas = total - fila.length;
    if (feitas % 100 === 0) console.log(`  YouTube: ${feitas}/${total}`);
    await esperar(300);
  }
}

async function conferirYoutube(fios: number): Promise<void> {
  const fila = tarefas("youtube").reverse();
  if (!fila.length) return;
  const ytdlp = await ytdlpPronto();
  await Promise.all(Array.from({ length: fios }, () => fioYoutube(ytdlp, fila, fila.length)));
}

async function conferir(fios: number): Promise<void> {
  const nMb = tarefas("musicbrainz").length;
  const nYt = tarefas("youtube").length;
  if (!nMb && !nYt) return console.log("1. Tudo já conferido.");
  console.log(
    `1. Conferindo: ${nMb} no MusicBrainz e ${nYt} no YouTube (os dois juntos). ` +
      `Uns ${(Math.max(nMb * 1.2, nYt * 2.2) / 3600).toFixed(1)} h. Ctrl+C pra parar; rodando de novo, continua.`,
  );
  process.once("SIGINT", () => {
    parar = true;
    console.log("\nParando... rode o mesmo comando depois que ele continua de onde parou.");
    setTimeout(() => process.exit(130), 500);
  });
  await Promise.all([conferirMusicbrainz(), conferirYoutube(fios)]);
  const faltam = tarefas("musicbrainz").length + tarefas("youtube").length;
  if (faltam) console.log(`   ${faltam} conferências falharam (rede); rode de novo no fim pra completar.`);
}

function relatorio(rel: Relatorio, errosCompilar: string[], ouroOk: boolean, ouroTxt: string): string {
  const linhas = ["# Relatório da conferência dos blocos", "", "| Bloco | Na lista | Entraram | Pendentes |", "|---|---|---|---|"];
  const tot = [0, 0, 0];
  for (const b of Object.keys(rel.porBloco).sort()) {
    const c = rel.porBloco[b];
    const v = [c["na lista"] ?? 0, c.entrou ?? 0, c.pendente ?? 0];
    v.forEach((x, i) => (tot[i] += x));
    linhas.push(`| ${b} | ${v[0]} | ${v[1]} | ${v[2]} |`);
  }
  linhas.push(
    `| **total** | ${tot[0]} | ${tot[1]} | ${tot[2]} |`,
    "",
    `- Anos corrigidos pelo MusicBrainz: ${rel.anosCorrigidos.length}`,
    `- Sem resultado no MusicBrainz (ficou o ano da lista): ${rel.semMusicbrainz}`,
    "- Pendentes (sem link oficial): `pendentes.csv`",
    `- Compilação: ${errosCompilar.length ? `${errosCompilar.length} ERROS` : "OK"}`,
    `- Pedidos de ouro: ${ouroOk ? "todos passam" : "há falhas (abaixo)"}`,
    "",
  );
  if (errosCompilar.length) linhas.push("## Erros da compilação", "", "```", ...errosCompilar.slice(0, 100), "```", "");
  if (!ouroOk) linhas.push("## Pedidos de ouro que falharam", "", "```", ouroTxt, "```", "");
  linhas.push("## Anos corrigidos", "", ...rel.anosCorrigidos.map((a) => `- ${a}`), "");
  return linhas.join("\n");
}

function enviar(): void {
  const git = (...a: string[]) => spawnSync("git", a, { cwd: resolve(PASTA_BACKEND, ".."), encoding: "utf-8" });
  git("add", "acervo/catalogo");
  if (git("diff", "--cached", "--quiet").status === 0) return console.log("4. Nada novo pra enviar.");
  git("commit", "-m", "Catálogo: blocos conferidos no MusicBrainz e no YouTube");
  let r = git("pull", "--rebase", "origin", "main");
  if (r.status === 0) r = git("push", "origin", "HEAD:main");
  if (r.status === 0) console.log("4. Enviado pro GitHub (main). Avise o Claude.");
  else console.log(`4. NÃO consegui enviar (${(r.stderr ?? "").trim().slice(0, 200)}).\n   O commit está feito aqui; rode depois: git push origin HEAD:main`);
}

async function principal(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "so-importar": { type: "boolean", default: false }, // não confere nada, só importa/compila/testa
      "so-conferir": { type: "boolean", default: false }, // só confere no MusicBrainz e no YouTube (não importa)
      "sem-enviar": { type: "boolean", default: false }, // não faz commit nem push
      fios: { type: "string", default: "3" }, // buscas no YouTube ao mesmo tempo
    },
  });
  const [comando, ...resto] = positionals;
  if (comando === "status") {
    console.log(status().join("\n"));
    return 0;
  }
  if (comando === "conferir-lista") {
    const r = conferirArquivos(resto.length ? resto : listasDeBlocos());
    console.log(r.linhas.join("\n"));
    return r.erros ? 1 : 0;
  }
  if (comando) {
    console.error(`não conheço '${comando}' (status, conferir-lista, ou nada pra rodar tudo)`);
    return 1;
  }
  if (!listasDeBlocos().length) {
    console.log(`Nenhum bloco em ${PASTA_BLOCOS}`);
    return 1;
  }
  if (!values["so-importar"]) await conferir(Math.max(1, Number(values.fios) || 3));
  if (parar || values["so-conferir"]) return 0;
  console.log("2. Pondo no catálogo...");
  const rel = importar();
  const entraram = Object.values(rel.porBloco).reduce((s, c) => s + (c.entrou ?? 0), 0);
  console.log(`   ${entraram} entraram, ${rel.pendentes.length} pendentes, ${rel.anosCorrigidos.length} anos corrigidos`);
  console.log("3. Compilando e rodando os pedidos de ouro...");
  const r = compilar();
  const [ouroOk, ouroTxt] = r.erros.length ? [false, "não rodou: a compilação falhou"] : await pedidosDeOuro(PASTA_BACKEND);
  writeFileSync(join(PASTA_BLOCOS, "relatorio.md"), relatorio(rel, r.erros, ouroOk, ouroTxt), "utf-8");
  console.log(`   compilação ${r.erros.length ? "com ERROS" : "OK"}; pedidos de ouro ${ouroOk ? "OK" : "com falhas"} (detalhes em acervo/catalogo/blocos/relatorio.md)`);
  if (!values["sem-enviar"]) enviar();
  return 0;
}

process.exitCode = await principal();
