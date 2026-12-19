import { describe, expect, it } from "vitest";
import type { Faixa, Ficha } from "../comum/tipos";
import { FILTRO_VAZIO, alternarOpcao, aplicarFiltro, fichaDasCategorias, temFiltro } from "./filtro";

const f = (id: string, origem: string, ficha: Partial<Ficha>): Faixa => ({
  id, nome: id, link: id, escopo: "faixa_individual", origem: { nome: origem, tipo: "jogo" }, temas: [],
  ficha: { ...fichaDasCategorias([]), ...ficha },
});
const faixas = [
  f("a", "Zelda", { cenas: ["rpg-combate"], lugares: ["floresta"], energia: 5 }),
  f("b", "Zelda", { cenas: ["rpg-chefe"], lugares: ["caverna"], energia: 4, canto: true }),
  f("c", "Nier", { cenas: ["rpg-combate", "rpg-chefe"], lugares: ["floresta"], energia: 3 }),
  f("d", "Nier", { cenas: ["rpg-descanso"], lugares: ["floresta"], energia: 1 }),
];
const ids = (x: Faixa[]) => x.map((y) => y.id).join("");

describe("filtro", () => {
  it("dentro do grupo soma, entre grupos restringe", () => {
    expect(ids(aplicarFiltro(faixas, FILTRO_VAZIO).faixas)).toBe("abcd");
    const combateOuChefe = { ...FILTRO_VAZIO, cenas: ["rpg-combate", "rpg-chefe"] };
    expect(ids(aplicarFiltro(faixas, combateOuChefe).faixas)).toBe("abc");
    expect(ids(aplicarFiltro(faixas, { ...combateOuChefe, lugares: ["floresta"] }).faixas)).toBe("ac");
    expect(ids(aplicarFiltro(faixas, { ...combateOuChefe, energia: ["intensa"], semCanto: true }).faixas)).toBe("a");
    expect(ids(aplicarFiltro(faixas, { ...FILTRO_VAZIO, origens: ["Nier"] }).faixas)).toBe("cd");
  });

  it("a contagem de cada opção é o que sobra ao clicar nela", () => {
    let filtro = { ...FILTRO_VAZIO, lugares: ["floresta"] };
    const { contagens } = aplicarFiltro(faixas, filtro);
    for (const [cena, quantas] of contagens.cenas) {
      expect(aplicarFiltro(faixas, alternarOpcao(filtro, "cenas", cena)).faixas).toHaveLength(quantas);
    }
    expect(contagens.cenas.get("rpg-chefe")).toBe(1);
    expect(contagens.lugares.get("caverna")).toBe(1); // o próprio grupo não se zera
    filtro = { ...filtro, cenas: ["rpg-descanso"] };
    expect(aplicarFiltro(faixas, filtro).contagens.energia.get("intensa")).toBeUndefined();
  });

  it("liga, desliga e sabe se tem filtro", () => {
    const ligado = alternarOpcao(FILTRO_VAZIO, "climas", "triste");
    expect(temFiltro(ligado)).toBe(true);
    expect(alternarOpcao(ligado, "climas", "triste")).toEqual(FILTRO_VAZIO);
    expect(temFiltro(FILTRO_VAZIO)).toBe(false);
  });
});
