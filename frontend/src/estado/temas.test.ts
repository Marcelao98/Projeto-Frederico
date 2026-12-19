/** Os temas: todo tema da lista tem as cores, dá pra ler o texto, e tema antigo vira um novo. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEMAS, TEMAS_ANTIGOS, proximoTema, temaValido } from "./temas";

const css = readFileSync(join(__dirname, "../estilo/temas.css"), "utf-8");
const html = readFileSync(join(__dirname, "../../index.html"), "utf-8");

function cores(id: string): Record<string, string> {
  const bloco = css.split(`[data-tema="${id}"] {`)[1]?.split("\n}")[0] ?? "";
  return Object.fromEntries([...bloco.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
}

/** Contraste do WCAG entre duas cores #rrggbb. */
function contraste(a: string, b: string): number {
  const luz = (cor: string) => {
    const [r, g, azul] = [1, 3, 5].map((i) => {
      const c = parseInt(cor.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * azul;
  };
  const [claro, escuro] = [luz(a), luz(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

describe("temas", () => {
  it.each(TEMAS.map((t) => t.id))("%s: tem todas as cores e dá pra ler", (id) => {
    const c = cores(id);
    expect(Object.keys(c).sort()).toEqual(Object.keys(cores("frederico")).sort());
    const ruins: string[] = [];
    const conferir = (texto: string, fundo: string) => {
      const v = contraste(c[texto], c[fundo]);
      if (!(v >= 4.5)) ruins.push(`${texto} em ${fundo}: ${v.toFixed(2)}`);
    };
    for (const texto of ["texto", "texto-2", "texto-3", "acento-texto", "ok", "perigo", "aviso"])
      for (const fundo of ["fundo", "painel"]) conferir(texto, fundo);
    for (const texto of ["texto", "texto-2", "acento-texto"]) conferir(texto, "painel-2");
    conferir("sobre-acento", "acento");
    expect(ruins).toEqual([]);
  });

  it("tema antigo vira um novo, e o que não existe vira o padrão", () => {
    for (const [antigo, novo] of Object.entries(TEMAS_ANTIGOS)) expect(temaValido(antigo)).toBe(novo);
    for (const t of TEMAS) expect(temaValido(t.id)).toBe(t.id);
    for (const estranho of ["nada", "", null, 3, "constructor"]) expect(temaValido(estranho)).toBe("frederico");
  });

  it("o index.html troca os antigos do mesmo jeito (senão pisca)", () => {
    const lista = html.match(/var antigos = (\{.*?\});/)![1];
    expect(new Function(`return ${lista}`)()).toEqual(TEMAS_ANTIGOS);
  });

  it("trocar de tema em sequência passa por todos e volta", () => {
    let id = TEMAS[0].id;
    const vistos = TEMAS.map(() => (id = proximoTema(id)));
    expect(new Set(vistos).size).toBe(TEMAS.length);
    expect(id).toBe(TEMAS[0].id);
  });
});
