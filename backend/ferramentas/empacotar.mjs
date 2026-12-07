/**
 * Monta o backend que vai dentro do app (backend/dist/):
 *
 *     node ferramentas/empacotar.mjs
 *
 * - freddy.mjs: o código do Freddy num arquivo só (com o que ele usa do painel);
 * - node_modules/: só as bibliotecas de uso (sem as de desenvolvimento), como
 *   o npm instala: as que têm peça compilada (som, DAVE) não cabem num arquivo;
 * - acervo/ e esquema.sql: os dados que o Freddy lê ao ligar.
 *
 * O app roda isso com o Node que vai junto (frontend/src-tauri/src/lib.rs).
 */

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

cpSync(join(RAIZ, "acervo"), join(DIST, "acervo"), { recursive: true });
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
console.log(`\nbackend empacotado em ${DIST}`);
