/** O yt-dlp das ferramentas do catálogo: buscas e playlists sem baixar nada. */

import { setTimeout as esperar } from "node:timers/promises";
import { Ytdlp } from "../src/audio/fontes/ytdlp";
import type { Video } from "../src/catalogo/bloco";
import { pastaPadrao } from "../src/config";

export interface Lista {
  title?: string | null;
  channel?: string | null;
  uploader?: string | null;
  entries?: Video[] | null;
}

export async function ytdlpPronto(): Promise<Ytdlp> {
  const ytdlp = new Ytdlp(pastaPadrao());
  if (!(await ytdlp.preparar())) await ytdlp.atualizar();
  return ytdlp;
}

/** Uma busca ou playlist, só a lista (sem abrir cada vídeo). O YouTube recusa (403) de vez em quando: insiste um pouco. */
export async function pedir(ytdlp: Ytdlp, url: string, { tentativas = 6, fim = 0 } = {}): Promise<Lista | null> {
  const args = ["--flat-playlist", "--no-warnings", "--extractor-retries", "0", ...(fim ? ["--playlist-end", String(fim)] : []), "-J", "--", url];
  for (let i = 0; i < tentativas; i++) {
    try {
      const saida = await ytdlp.rodar(args);
      return JSON.parse(saida.slice(saida.indexOf("{"))) as Lista;
    } catch {
      await esperar((1 + i) * 1000);
    }
  }
  return null;
}

/** Roda os pedidos de ouro do catálogo. Devolve se passaram e o fim da saída. */
export async function pedidosDeOuro(pastaBackend: string): Promise<[ok: boolean, texto: string]> {
  const { spawnSync } = await import("node:child_process");
  const { join } = await import("node:path");
  const r = spawnSync(process.execPath, [join(pastaBackend, "node_modules/vitest/vitest.mjs"), "run", "src/catalogo/catalogo.test.ts"], { cwd: pastaBackend, encoding: "utf-8" });
  const texto = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  const falhas = texto.split("\n").filter((l) => /FAIL|AssertionError|×|✗|Error:/.test(l));
  return [r.status === 0, falhas.slice(0, 80).join("\n")];
}
