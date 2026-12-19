/** Onde o Freddy escuta e onde guarda as coisas do mestre. */

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));

/** O primeiro caminho que existe (ou o primeiro da lista, se nenhum existir). */
function primeiroQueExiste(caminhos: string[]): string {
  return caminhos.find((c) => existsSync(c)) ?? caminhos[0];
}

/**
 * acervo/ na raiz do repositório; no app empacotado, junto do backend
 * (ou onde FREDDY_ACERVO mandar).
 */
function pastaDoAcervo(): string {
  if (process.env.FREDDY_ACERVO) return resolve(process.env.FREDDY_ACERVO);
  // Empacotado, o acervo vai do lado do freddy.mjs; no código, fica na raiz do repositório.
  return primeiroQueExiste([resolve(AQUI, "acervo"), resolve(AQUI, "../../acervo")]);
}

// O acervo oficial (musicas.json + vocabulario.json): fonte única, o painel lê
// os mesmos arquivos (alias @acervo no frontend/vite.config.ts).
export const PASTA_ACERVO = pastaDoAcervo();

/** O esquema do catalogo.db: do lado do código; no app empacotado, do lado do freddy.mjs. */
export const ESQUEMA_DO_CATALOGO = primeiroQueExiste([resolve(AQUI, "catalogo/esquema.sql"), resolve(AQUI, "esquema.sql")]);

/**
 * O catalogo.db já montado que vem no app empacotado, do lado do freddy.mjs
 * (ferramentas/empacotar.mjs). No código ele não existe: lá o Freddy monta o
 * banco dos CSV. Com FREDDY_ACERVO também: o acervo é outro.
 */
export const CATALOGO_PRONTO = process.env.FREDDY_ACERVO ? null : resolve(AQUI, "catalogo.db");

export const PORTA_PADRAO = 47824; // a do lado do painel instalado (47823)

// Quem pode falar com o servidor. Qualquer site aberto no navegador consegue
// tentar abrir ws://localhost: sem essa lista, uma página qualquer mexeria na
// fila. Só o painel (dev, preview e o app instalado) passa.
export const ORIGENS_PERMITIDAS: readonly string[] = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://localhost:47823",
  "http://127.0.0.1:47823",
  "tauri://localhost",
  "http://tauri.localhost",
];

/** ~/.local/share/Freddy no Linux, %APPDATA%\Freddy no Windows (ou FREDDY_PASTA). */
export function pastaPadrao(): string {
  if (process.env.FREDDY_PASTA) return process.env.FREDDY_PASTA;
  if (process.platform === "win32") return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "Freddy");
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", "Freddy");
  return join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "Freddy");
}

/** Onde a planilha do acervo é salva: a pasta Downloads da pessoa. */
export function pastaDeDownloads(): string {
  if (process.platform === "linux") {
    // No Linux a pasta pode ter outro nome ("Transferências"): o sistema diz qual é.
    const dirs = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "user-dirs.dirs");
    try {
      const m = /^XDG_DOWNLOAD_DIR="(.+)"$/m.exec(readFileSync(dirs, "utf-8"));
      if (m) return m[1].replace(/^\$HOME/, homedir());
    } catch {
      // sem o arquivo: o padrão de baixo
    }
  }
  return join(homedir(), "Downloads");
}

export interface Config {
  pasta: string;
  host: string;
  porta: number;
  origens: readonly string[];
  semSom: boolean;
  pastaDownloads: string;
}

export function criarConfig(parcial: Partial<Config> = {}): Config {
  return {
    pasta: parcial.pasta ?? pastaPadrao(),
    host: parcial.host ?? "127.0.0.1",
    porta: parcial.porta ?? PORTA_PADRAO,
    origens: parcial.origens ?? ORIGENS_PERMITIDAS,
    semSom: parcial.semSom ?? false,
    pastaDownloads: parcial.pastaDownloads ?? pastaDeDownloads(),
  };
}

/** Os endereços que o Freddy atende (ver api/porteiro.ts). */
export const hostsDe = (c: Config): string[] => [`127.0.0.1:${c.porta}`, `localhost:${c.porta}`];

export const arquivoPlaylists = (c: Config) => join(c.pasta, "playlists.json");
export const arquivoColecoes = (c: Config) => join(c.pasta, "colecoes.json");
export const arquivoFiltros = (c: Config) => join(c.pasta, "filtros.json");
export const arquivoDiscord = (c: Config) => join(c.pasta, "discord.json");
export const arquivoMesa = (c: Config) => join(c.pasta, "mesa.json");
export const arquivoAprendidas = (c: Config) => join(c.pasta, "aprendidas.json");
