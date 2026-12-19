import { describe, expect, it } from "vitest";
import { SEM_NOTAS, comNotas, lerTempo, marcaAtual, porMarca, tirarMarca } from "./notas";

describe("anotações por trecho", () => {
  const n = [{ id: "c", inicio: 160, texto: "combate" }, { id: "a", inicio: 0, texto: "entrada" }, { id: "l", inicio: 92, texto: "o lich" }].reduce(porMarca, SEM_NOTAS);

  it("marcas em ordem de tempo; mudar o tempo reordena e mantém o id", () => {
    expect(n.marcas.map((m) => m.id)).toEqual(["a", "l", "c"]);
    const mudada = porMarca(n, { id: "c", inicio: 30, texto: "combate" });
    expect(mudada.marcas.map((m) => [m.id, m.inicio])).toEqual([["a", 0], ["c", 30], ["l", 92]]);
    expect(tirarMarca(mudada, "c").marcas).toHaveLength(2);
  });

  it("em qual marca a música está", () => {
    expect(marcaAtual(n.marcas, 91)?.id).toBe("a");
    expect(marcaAtual(n.marcas, 92)?.id).toBe("l");
    expect(marcaAtual(n.marcas.slice(1), 10)).toBeNull();
  });

  it("nota vazia sai do arquivo", () => {
    const notas = comNotas({ x: { geral: "fica", marcas: [] } }, "y", n);
    expect(Object.keys(notas)).toEqual(["x", "y"]);
    expect(Object.keys(comNotas(notas, "y", { geral: "", marcas: [] }))).toEqual(["x"]);
  });

  it("lê o tempo digitado", () => {
    expect(["1:32", "92", "1:02:03", "0:05", " 2:5 "].map(lerTempo)).toEqual([92, 92, 3723, 5, 125]);
    expect(["", "1:75", "abc", "1:2:3:4", "-3"].map(lerTempo)).toEqual([null, null, null, null, null]);
  });
});
