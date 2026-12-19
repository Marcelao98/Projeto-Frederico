import { describe, expect, it } from "vitest";
import { acrescentar, alternarLigacao, alternarSem, escrever, ler, tirar } from "./expressao";

const temas = new Set(["mar e agua", "violino e cordas", "elden ring", "combate", "chefe", "floresta", "coral", "triste"]);
const conhece = (c: string) => temas.has(c);
const vai = (t: string) => escrever(ler(t, conhece));
const t = (texto: string) => ({ op: "termo" as const, texto });

describe("o filtro escrito", () => {
  it.each([
    ["combate e floresta", "combate e floresta"],
    ["combate floresta", "combate e floresta"],
    ["combate, floresta", "combate e floresta"],
    ["combate ou chefe e floresta", "combate ou (chefe e floresta)"],
    ["(combate ou chefe) floresta sem coral", "(combate ou chefe) e floresta sem coral"],
    ["(combate ou chefe) -coral", "(combate ou chefe) sem coral"],
    ["não (coral ou triste)", "sem (coral ou triste)"],
    ["sem sem coral", "coral"],
    ["mar e água e triste", '"mar e água" e triste'],
    ["sem mar e água", 'sem "mar e água"'],
    ["triste e elden ring", 'triste e "elden ring"'],
    ["de:zelda nome:main tema:\"Trilha de Jogo\"", 'de:zelda e nome:main e tema:"Trilha de Jogo"'],
    ["spider-man", "spider-man"],
    ["uma música triste", "triste"],
  ])("%s", (texto, esperado) => expect(vai(texto)).toBe(esperado));

  it.each(["", "   ", "()", "e", "ou", "sem", ")(", "((", '"', "-", "e ou sem"])("torto não quebra: %s", (texto) => expect(ler(texto, conhece)).toBeNull());
  it.each(["(combate ou", "combate)", "combate ou ou chefe", '"combate', "((combate"])("pela metade ainda vale: %s", (texto) => expect(vai(texto)).toContain("combate"));
  it("parênteses demais não derrubam", () => expect(() => ler("(".repeat(5000) + "combate", conhece)).not.toThrow());

  it("escrever e ler de volta dá o mesmo, sem precisar do dicionário", () => {
    for (const x of ["(combate ou chefe) e mar e água sem (coral ou triste e floresta)", "nome:e de:\"o senhor\" ou sem chefe", "sem (combate floresta) ou triste"]) {
      const arvore = ler(x, conhece);
      expect(ler(escrever(arvore))).toEqual(arvore);
    }
  });
});

describe("os botões mexem no filtro", () => {
  const f = ler("combate floresta triste", conhece)!;
  it("trocar um e por ou só junta os dois", () => {
    const ou = alternarLigacao(f, [], 0)!;
    expect(escrever(ou)).toBe("(combate ou floresta) e triste");
    expect(escrever(alternarLigacao(ou, [0], 0))).toBe("combate e floresta e triste");
  });
  it("tirar e negar, inclusive dentro de parênteses", () => {
    const g = ler("(combate ou chefe) sem (coral ou triste)", conhece)!;
    expect(escrever(tirar(g, [0, 0]))).toBe("chefe sem (coral ou triste)");
    expect(escrever(tirar(g, [1, 0]))).toBe("(combate ou chefe) sem triste");
    expect(escrever(alternarSem(g, [1]))).toBe("(combate ou chefe) e (coral ou triste)");
    expect(tirar(t("x"), [])).toBeNull();
  });
  it("acrescentar com e, ou, sem", () => {
    expect(escrever(acrescentar(null, t("chefe"), "e"))).toBe("chefe");
    expect(escrever(acrescentar(f, t("chefe"), "ou"))).toBe("combate e floresta e (triste ou chefe)");
    expect(escrever(acrescentar(f, t("mar e água"), "sem"))).toBe('combate e floresta e triste sem "mar e água"');
  });
});
