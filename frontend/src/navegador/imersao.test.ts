import { describe, expect, it } from "vitest";
import { comandoDeModo } from "./imersao";

describe("modo Mesa", () => {
  it("entende os comandos e não confunde com música", () => {
    for (const t of ["modo mesa", "Modo Mesa!", "muda pro modo mesa", "liga o modo mesa"]) expect(comandoDeModo(t)).toEqual({ acao: "trocar", modo: "mesa" });
    expect(comandoDeModo("troca para o modo livre")).toEqual({ acao: "trocar", modo: "livre" });
    expect(comandoDeModo("qual o modo?")).toEqual({ acao: "qual" });
    for (const t of ["toca assim mesmo", "toca mesmo assim", "assim mesmo"]) expect(comandoDeModo(t)).toEqual({ acao: "assim_mesmo" });
    for (const t of ["toca modo livre", "toca livre", "toca taverna", "pula", "mesa"]) expect(comandoDeModo(t)).toBeNull();
  });
});
