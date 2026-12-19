/**
 * Monta o backend que vai dentro do app (backend/dist/):
 *
 *     node ferramentas/empacotar.mjs
 *
 * - freddy.mjs: o código do Freddy num arquivo só (com o que ele usa do painel);
 * - node_modules/: só as bibliotecas de uso (sem as de desenvolvimento), como
 *   o npm instala: as que têm peça compilada (som, DAVE) não cabem num arquivo;
 * - acervo/ e esquema.sql: os dados que o Freddy lê ao ligar (sem as listas
 *   de onde o catálogo foi montado, que só servem no repositório);
 * - catalogo.db: o banco das músicas já montado dos CSV, pra o Freddy só abrir
 *   em vez de montar ao ligar. Os CSV vão junto de reserva.
 *
 * No Linux, tira das bibliotecas as peças compiladas pra outro sistema (Mac,
 * Windows, ARM, musl): o montador do AppImage olha cada uma, não acha as
 * bibliotecas delas e desiste.
 *
 * O app roda isso com o Node que vai junto (frontend/src-tauri/src/lib.rs).
 */

import { execFileSync } from "node:child_process";
import { closeSync, cpSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const BACKEND = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RAIZ = resolve(BACKEND, "..");
const DIST = join(BACKEND, "dist");

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

await build({
  entryPoints: [join(BACKEND, "src/principal.ts")],
  outfile: join(DIST, "freddy.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external", // as bibliotecas ficam em node_modules/
  alias: { "@painel": join(RAIZ, "frontend/src") },
  sourcemap: false,
  logLevel: "info",
});

// Do acervo vai só o que o Freddy lê ao ligar: fora o banco de
// desenvolvimento (o do app é montado aqui embaixo, novo) e as listas de onde o catálogo foi montado.
const FORA_DO_APP = ["catalogo.db", "catalogo.tmp", "tracklists", join("catalogo", "blocos"), join("catalogo", "ost")].map((n) => join(RAIZ, "acervo", n));
cpSync(join(RAIZ, "acervo"), join(DIST, "acervo"), { recursive: true, filter: (origem) => !FORA_DO_APP.includes(origem) });
cpSync(join(BACKEND, "src/catalogo/esquema.sql"), join(DIST, "esquema.sql"));

const pacote = JSON.parse(readFileSync(join(BACKEND, "package.json"), "utf-8"));
writeFileSync(
  join(DIST, "package.json"),
  JSON.stringify({ name: pacote.name, version: pacote.version, private: true, type: "module", dependencies: pacote.dependencies }, null, 2) + "\n",
);
cpSync(join(BACKEND, "package-lock.json"), join(DIST, "package-lock.json"));
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
execFileSync(npm, ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: DIST, stdio: "inherit", shell: process.platform === "win32" });
rmSync(join(DIST, "package-lock.json"));
if (process.platform === "linux") tirarPecasDeOutroSistema(join(DIST, "node_modules"));
montarCatalogo();
console.log(`\nbackend empacotado em ${DIST}`);

/** Monta o catalogo.db com o próprio backend empacotado. Erro nos CSV barra o pacote. */
function montarCatalogo() {
  const args = [join(DIST, "freddy.mjs"), "--compilar-catalogo", join(DIST, "acervo/catalogo"), join(DIST, "catalogo.db")];
  const { erros } = JSON.parse(execFileSync(process.execPath, args, { encoding: "utf-8", maxBuffer: 50_000_000 }));
  if (erros.length) throw new Error(`o catálogo não montou (${erros.length} erros), o primeiro: ${erros[0]}`);
  console.log("catálogo montado: catalogo.db");
}

/** A peça compilada (.node) serve neste Linux? Tem que ser ELF, desta arquitetura e da mesma libc. */
function serveAqui(arquivo) {
  const cabecalho = Buffer.alloc(20);
  const fd = openSync(arquivo, "r");
  readSync(fd, cabecalho, 0, 20, 0);
  closeSync(fd);
  if (cabecalho.readUInt32BE(0) !== 0x7f454c46) return false; // de Mac ou de Windows
  const maquina = { x64: 62, arm64: 183 }[process.arch];
  if (cabecalho.readUInt16LE(18) !== maquina) return false;
  const conteudo = readFileSync(arquivo);
  const musl = conteudo.includes("libc.musl") || conteudo.includes("ld-musl") || conteudo.includes("libc.so\0"); // a do glibc pede "libc.so.6"
  const aquiEhMusl = !process.report.getReport().header.glibcVersionRuntime;
  return musl === aquiEhMusl;
}

function tirarPecasDeOutroSistema(pasta) {
  for (const item of readdirSync(pasta, { withFileTypes: true })) {
    const caminho = join(pasta, item.name);
    if (item.isDirectory()) tirarPecasDeOutroSistema(caminho);
    else if (item.isFile() && item.name.endsWith(".node") && !serveAqui(caminho)) {
      console.log(`  fora (de outro sistema): ${caminho.slice(DIST.length + 1)}`);
      rmSync(caminho);
    }
  }
}
