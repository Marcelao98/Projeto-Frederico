/** Nenhum emoji nas telas nem nas falas do Freddy (decisão do Marcelo, 19/12/2026): ícone é o Icone.tsx. */

import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = join(__dirname, "../../..");
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{23E9}-\u{23FA}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}▶➡]/u;
// O importador de trilhas reconhece emoji no título dos vídeos pra tirar.
const PODE = ["backend/src/catalogo/ost.ts", "backend/src/catalogo/ost.test.ts", "frontend/src/estilo/semEmoji.test.ts"];

function arquivos(pasta: string): string[] {
  return readdirSync(join(RAIZ, pasta), { recursive: true, encoding: "utf-8" })
    .filter((f) => /\.(tsx?|css|json|rs)$/.test(f))
    .map((f) => join(pasta, f));
}

describe("sem emoji", () => {
  it("nas telas, no chat e no Discord", () => {
    const todos = [...arquivos("frontend/src"), ...arquivos("backend/src"), ...arquivos("frontend/src-tauri/src"), "frontend/index.html"];
    expect(todos.length).toBeGreaterThan(80); // achou mesmo os arquivos
    const com = todos
      .map((f) => relative(RAIZ, join(RAIZ, f)).replace(/\\/g, "/"))
      .filter((f) => !PODE.includes(f))
      .flatMap((f) =>
        readFileSync(join(RAIZ, f), "utf-8")
          .split("\n")
          .flatMap((linha, i) => (EMOJI.test(linha) ? [`${f}:${i + 1} ${linha.trim()}`] : [])),
      );
    expect(com).toEqual([]);
  });
});
