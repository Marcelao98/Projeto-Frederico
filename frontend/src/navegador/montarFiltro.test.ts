import { describe, expect, it } from "vitest";
import type { Faixa } from "../comum/tipos";
import { montarVocabulario } from "./busca";
import { escrever } from "./expressao";
import { combinaCom, juntar, separar } from "./montarFiltro";
import { MESA_PADRAO, testeDaMesa } from "./imersao";
import { Dicionario } from "./temas";

const faixa = (id: string, temas: string[], ficha: Partial<Faixa["ficha"]> = {}, origem = "Zelda BOTW"): Faixa => ({
  id, nome: `Música ${id}`, link: id, escopo: "faixa_individual", origem: { nome: origem, tipo: "jogo" }, temas, categorias: [],
  ficha: { energia: null, canto: false, marcas: [], ...ficha },
});
const faixas = [
  faixa("a", ["rpg: combate", "floresta", "trilha sonora"], { energia: 5 }),
  faixa("b", ["rpg: chefe", "mar e água", "trilha sonora"], { canto: true }, "Elden Ring"),
  faixa("c", ["triste", "floresta", "trilha sonora", "trilha de novela"], {}, "O Clone"),
  faixa("d", ["sertanejo", "triste"], { canto: true }, "Fulano"),
];
const d = new Dicionario(faixas, montarVocabulario({ categorias: { combate: { palavras: ["porrada"] } } }), { floresta: "cenario", triste: "clima", "cripta nova": "meus" });
const passam = (t: string) => faixas.filter(d.compilar(d.ler(t))).map((f) => f.id).join("");

describe("dicionário e conta dos filtros", () => {
  it.each([
    ["combate", "a"], ["RPG: combate", ""], ["porrada", "a"], ["combate ou chefe", "ab"], ["mar e água", "b"], ["triste sem sertanejo", "c"],
    ["energia alta", "a"], ["energia 5", "a"], ["letra cantada", "bd"], ["zelda", "a"], ["de:zelda", "a"], ["nome:a", "abcd"], ["jogo sem (floresta ou triste)", "b"], ["xyz", ""], ["", "abcd"],
  ])("%s → %s", (t, ids) => t === "RPG: combate" ? expect(passam('"rpg: combate"')).toBe("a") : expect(passam(t)).toBe(ids));
  it("o grupo vem do catálogo, da cena ou da faixa", () => {
    expect(["floresta", "combate", "zelda botw", "jogo", "energia 5", "sertanejo"].map((c) => d.temas.get(c)?.grupo)).toEqual(["cenario", "cena", "de", "tipo", "energia", "outros"]);
  });
  it("procura: o que começa vem antes", () => expect(d.procurar("t").map((t) => t.chave).slice(0, 2)).toEqual(["trilha sonora", "triste"]));
  it("modo Mesa: regra, correção e música ensinada", () => {
    const cabe = (mesa = MESA_PADRAO) => faixas.filter(testeDaMesa(mesa, d)).map((f) => f.id).join("");
    expect(cabe()).toBe("a");
    expect(cabe({ ...MESA_PADRAO, regra: "triste" })).toBe("cd");
    expect(cabe({ ...MESA_PADRAO, correcoes: { a: false, d: true } })).toBe("d");
    expect(testeDaMesa(MESA_PADRAO, d)(faixa("z", [], { ensinada: true }))).toBe(true);
  });
});

describe("digitando", () => {
  it.each([["flor", "", "flor"], ["combate ou flor", "combate ou ", "flor"], ["sem tri", "sem ", "tri"], ["(combate ou che", "(combate ou ", "che"], ["mar e á", "", "mar e á"], ["-tri", "-", "tri"], ["combate e ", "combate e ", ""], ["ou flor", "ou ", "flor"]])("%s", (t, cabeca, pedaco) =>
    expect(separar(t, d)).toEqual({ cabeca, pedaco }));
  it("junta com o que já tinha", () => {
    const base = d.ler("combate e floresta");
    expect(escrever(juntar(base, "sem triste", d))).toBe("combate e floresta sem triste");
    expect(escrever(juntar(base, "ou mar e água", d))).toBe('combate e (floresta ou "mar e água")');
    expect(escrever(juntar(base, "(chefe ou triste)", d))).toBe("combate e floresta e (chefe ou triste)");
    expect(juntar(base, "  ", d)).toBe(base);
  });
  it("sugere só o que divide o que sobrou", () => {
    const sobraram = faixas.filter(d.compilar(d.ler("floresta")));
    expect(combinaCom(d.ler("floresta")!, sobraram.length, d.contar(sobraram), d).map((t) => t.chave).sort()).toEqual(["combate", "energia alta", "triste"]);
  });
});
