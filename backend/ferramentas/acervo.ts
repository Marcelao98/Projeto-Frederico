/**
 * Manutenção do acervo oficial (acervo/musicas.json). De dentro de backend/:
 *
 *   npm run acervo -- extrair "<url da playlist>" --origem-nome "Hollow Knight" --origem-tipo jogo --saida staging/hollow_knight.json
 *   npm run acervo -- mesclar staging/hollow_knight.json --dry-run
 *   npm run acervo -- mesclar staging/hollow_knight.json
 *   npm run acervo -- categorizar
 *   npm run acervo -- promover --so-mostrar      (ou sem nada: aplica; --pasta X: outra pasta do Freddy)
 *
 * O passo a passo de pôr uma franquia nova está em .claude/skills/chips/SKILL.md.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import type { Faixa } from "@painel/comum/tipos";
import { Ytdlp } from "../src/audio/fontes/ytdlp";
import { pastaPadrao } from "../src/config";
import { Acervo } from "../src/dados/acervo";
import { CAMINHO, formatar, lerDataset, vocabularioOficial } from "../src/dados/acervoOficial";
import { StagingInvalido, categorizar, mesclar, montarFaixas, promover, staging, videosDisponiveis } from "../src/dados/manutencao";

const sair = (mensagem: string): never => {
  console.error(mensagem);
  process.exit(1);
};

async function extrair(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { "origem-nome": { type: "string" }, "origem-tipo": { type: "string" }, saida: { type: "string" } },
  });
  const [url] = positionals;
  const nome = values["origem-nome"];
  const tipo = values["origem-tipo"]; // jogo, anime, visual novel...
  if (!url || !nome || !tipo || !values.saida) sair('uso: extrair "<url>" --origem-nome "..." --origem-tipo jogo --saida staging/arquivo.json');
  const ytdlp = new Ytdlp(pastaPadrao());
  if (!(await ytdlp.preparar())) await ytdlp.atualizar();
  const linhas = (await ytdlp.rodar(["--flat-playlist", "--no-warnings", "-O", "%(.{id,title})j", "--", url])).split("\n");
  const entradas = linhas.filter((l) => l.trim().startsWith("{")).map((l) => JSON.parse(l) as { id?: string; title?: string });
  const faixas = montarFaixas(videosDisponiveis(entradas), nome!, tipo!);
  if (!faixas.length) sair("Nenhuma faixa disponível na playlist.");
  mkdirSync(dirname(values.saida!), { recursive: true });
  writeFileSync(values.saida!, staging(faixas, nome!), "utf-8");
  console.log(`${faixas.length} faixas -> ${values.saida}`);
}

function comandoMesclar(args: string[]): void {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { "dry-run": { type: "boolean", default: false } } });
  const [arquivo] = positionals;
  if (!arquivo) sair("uso: mesclar staging/arquivo.json [--dry-run]");
  const dataset = lerDataset();
  const novas = (JSON.parse(readFileSync(arquivo, "utf-8")) as { musicas: Faixa[] }).musicas;
  let r;
  try {
    r = mesclar(dataset, novas, vocabularioOficial());
  } catch (e) {
    if (e instanceof StagingInvalido) sair(e.message);
    throw e;
  }
  console.log(`${arquivo}: ${novas.length} no staging, ${r.entram.length} entram, ${r.puladas.length} já existiam.`);
  for (const m of r.puladas) console.log(`  = pulada (duplicada): ${m.nome}`);
  console.log(`  ${r.semTema.length} entram como 'não classificado'.`);
  for (const m of r.semTema) console.log(`  ? ${m.nome}`);
  if (values["dry-run"]) return console.log("(dry-run: nada foi gravado)");
  writeFileSync(CAMINHO, formatar(dataset), "utf-8");
  console.log(`Dataset agora com ${dataset.musicas.length} faixas.`);
}

function comandoCategorizar(): void {
  const dataset = lerDataset();
  const semCategoria = categorizar(dataset, vocabularioOficial());
  writeFileSync(CAMINHO, formatar(dataset), "utf-8");
  console.log(`${dataset.musicas.length} faixas categorizadas; ${semCategoria.length} sem nenhuma categoria.`);
  for (const nome of semCategoria) console.log(`  - ${nome}`);
}

function comandoPromover(args: string[]): void {
  const { values } = parseArgs({ args, options: { pasta: { type: "string" }, "so-mostrar": { type: "boolean", default: false } } });
  const pasta = values.pasta ?? pastaPadrao();
  const acervo = new Acervo(join(pasta, "aprendidas.json"));
  const r = promover(acervo, join(acervo.pastaAcervo, "musicas.json"), values["so-mostrar"]!);
  for (const linha of r.linhas) console.log(linha);
  if (!r.ajustes && !r.novas) console.log(`Nada pra levar em ${pasta}.`);
  else if (!values["so-mostrar"]) {
    console.log(`\nPronto: ${r.ajustes} faixa(s) corrigida(s), ${r.novas} nova(s).`);
    console.log("Confira com: git diff ../acervo/musicas.json");
  }
}

const [comando, ...resto] = process.argv.slice(2);
if (comando === "extrair") await extrair(resto);
else if (comando === "mesclar") comandoMesclar(resto);
else if (comando === "categorizar") comandoCategorizar();
else if (comando === "promover") comandoPromover(resto);
else sair("comandos: extrair, mesclar, categorizar, promover (veja o começo de ferramentas/acervo.ts)");
