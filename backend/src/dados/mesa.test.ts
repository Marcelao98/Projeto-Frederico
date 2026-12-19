import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { REGRA_DE_FABRICA } from "@painel/navegador/imersao";
import { calar } from "../registro";
import { ModoDaMesa } from "./mesa";

calar();
let pasta: string;
beforeEach(() => void (pasta = mkdtempSync(join(tmpdir(), "freddy-mesa-"))));
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

it("começa na Mesa, lembra o que o mestre escolheu e avisa a cada mudança", () => {
  const arquivo = join(pasta, "mesa.json");
  const mesa = new ModoDaMesa(arquivo);
  let avisos = 0;
  mesa.aoMudar = () => avisos++;
  expect(mesa.estado()).toEqual({ modo: "mesa", regra: REGRA_DE_FABRICA, correcoes: {} });
  mesa.mudar({ modo: "livre" });
  mesa.mudar({ regra: " jazz " });
  mesa.corrigir("a", false);
  mesa.corrigir("b", true);
  mesa.corrigir("a", null);
  expect(avisos).toBe(5);
  expect(new ModoDaMesa(arquivo).estado()).toEqual({ modo: "livre", regra: "jazz", correcoes: { b: true } });
  expect(mesa.mudar({ regra: "  " }).regra).toBe(REGRA_DE_FABRICA);
  writeFileSync(arquivo, "{ quebrado");
  expect(new ModoDaMesa(arquivo).estado().modo).toBe("mesa");
});
