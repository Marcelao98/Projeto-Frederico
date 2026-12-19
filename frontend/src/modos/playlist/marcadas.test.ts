import { describe, expect, it } from "vitest";
import { clicarNaCaixinha, marcar, type Marcadas } from "./marcadas";

const lista = [..."abcdefg"].map((id) => ({ id }));
const ids = (m: Marcadas<{ id: string }>) => [...m.keys()].join("");
const nada: Marcadas<{ id: string }> = new Map();

describe("marcar várias", () => {
  it("clique solto liga e desliga", () => {
    const m = clicarNaCaixinha(nada, lista, "c", { shift: false, ultima: null });
    expect(ids(m)).toBe("c");
    expect(ids(clicarNaCaixinha(m, lista, "c", { shift: false, ultima: "c" }))).toBe("");
  });

  it("Shift pega o intervalo, pros dois lados, e também desmarca", () => {
    const b = clicarNaCaixinha(nada, lista, "b", { shift: false, ultima: null });
    const be = clicarNaCaixinha(b, lista, "e", { shift: true, ultima: "b" });
    expect(ids(be)).toBe("bcde");
    expect(ids(clicarNaCaixinha(clicarNaCaixinha(nada, lista, "e", { shift: false, ultima: null }), lista, "b", { shift: true, ultima: "e" }))).toBe("ebcd");
    expect(ids(clicarNaCaixinha(be, lista, "c", { shift: true, ultima: "e" }))).toBe("b");
  });

  it("outro filtro: a última saiu da tela, vale só esta; as marcadas continuam", () => {
    const m = clicarNaCaixinha(marcar(nada, [{ id: "z" }], true), lista, "d", { shift: true, ultima: "z" });
    expect(ids(m)).toBe("zd");
  });
});
