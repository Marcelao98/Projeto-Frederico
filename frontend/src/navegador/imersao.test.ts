import { describe, expect, it } from "vitest";
import { fichaDasCategorias } from "./filtro";
import { MESA_PADRAO, cabeNaMesa, combinaComMesa, comandoDeModo } from "./imersao";

describe("modo Mesa", () => {
  const ver = (generos: string[], temCena: boolean, temVoz: boolean) => combinaComMesa({ generos: new Set(generos), temCena, temVoz });

  it("trilha, clássica e ambiente entram; o resto e a novela, não", () => {
    expect(ver(["trilha-de-jogo", "trilha-sonora"], true, true)).toBe(true);
    expect(ver(["classica"], false, false)).toBe(true);
    expect(ver(["trilha-sonora"], false, true)).toBe(false); // cantada e sem cena de RPG
    expect(ver(["trilha-de-novela", "trilha-sonora"], true, false)).toBe(false);
    expect(ver(["sertanejo"], true, false)).toBe(false);
  });

  it("canto, correção do mestre, música ensinada e modo Livre", () => {
    const cantada = { ...fichaDasCategorias([]), canto: true };
    expect(cabeNaMesa("x", cantada, MESA_PADRAO)).toBe(false);
    expect(cabeNaMesa("x", cantada, { ...MESA_PADRAO, aceitaCanto: true })).toBe(true);
    expect(cabeNaMesa("x", cantada, { ...MESA_PADRAO, correcoes: { x: true } })).toBe(true);
    expect(cabeNaMesa("x", fichaDasCategorias([]), { ...MESA_PADRAO, correcoes: { x: false } })).toBe(false);
    expect(cabeNaMesa("ensinada", undefined, MESA_PADRAO)).toBe(true);
    expect(cabeNaMesa("x", { ...cantada, mesa: false }, { ...MESA_PADRAO, modo: "livre", correcoes: { x: false } })).toBe(true);
  });

  it("entende os comandos e não confunde com música", () => {
    for (const t of ["modo mesa", "Modo Mesa!", "muda pro modo mesa", "liga o modo mesa"]) expect(comandoDeModo(t)).toEqual({ acao: "trocar", modo: "mesa" });
    expect(comandoDeModo("troca para o modo livre")).toEqual({ acao: "trocar", modo: "livre" });
    expect(comandoDeModo("qual o modo?")).toEqual({ acao: "qual" });
    for (const t of ["toca assim mesmo", "toca mesmo assim", "assim mesmo"]) expect(comandoDeModo(t)).toEqual({ acao: "assim_mesmo" });
    for (const t of ["toca modo livre", "toca livre", "toca taverna", "pula", "mesa"]) expect(comandoDeModo(t)).toBeNull();
  });
});
