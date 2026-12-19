import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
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
  expect(mesa.estado()).toEqual({ modo: "mesa", aceitaCanto: false, correcoes: {} });
  mesa.mudar({ modo: "livre" });
  mesa.mudar({ aceitaCanto: true });
  mesa.corrigir("a", false);
  mesa.corrigir("b", true);
  mesa.corrigir("a", null);
  expect(avisos).toBe(5);
  expect(new ModoDaMesa(arquivo).estado()).toEqual({ modo: "livre", aceitaCanto: true, correcoes: { b: true } });
  writeFileSync(arquivo, "{ quebrado");
  expect(new ModoDaMesa(arquivo).estado().modo).toBe("mesa");
});
