import { describe, expect, it } from "vitest";
import { MotorLocal } from "../../navegador/motorLocal";
import type { OuvinteReprodutor, Reprodutor } from "../../navegador/reprodutor";
import { tocarNoPonto } from "./tocarNoPonto";

/** Demora pra carregar, e ignora o pulo enquanto carrega (como o de verdade). */
class Lento implements Reprodutor {
  ouvinte!: OuvinteReprodutor;
  carregou = false;
  pulos: number[] = [];
  ouvir(o: OuvinteReprodutor) { this.ouvinte = o; }
  carregar() { this.carregou = false; }
  comecar() { this.carregou = true; this.ouvinte.tocando(); }
  buscar(s: number) { if (this.carregou) this.pulos.push(s); }
  tocar() {} pausar() {} parar() {} definirVolume() {}
  posicao() { return 0; }
  duracao() { return 0; }
}
const m = (n: number) => ({ titulo: `M${n}`, link: `https://youtu.be/m${n}` });
const instante = () => new Promise((r) => setTimeout(r, 5));

describe("pular pra uma marca", () => {
  it("de outra música: toca, espera carregar e só então pula", async () => {
    const som = new Lento();
    const motor = new MotorLocal(som);
    const indo = tocarNoPonto(motor, m(1), 92);
    await instante();
    expect(som.pulos).toEqual([]);
    som.comecar();
    expect(await indo).toBe(true);
    expect(som.pulos).toEqual([92]);
    expect(await tocarNoPonto(motor, m(1), 5)).toBe(true); // já toca: pula direto
    expect(som.pulos).toEqual([92, 5]);
  });

  it("desiste se trocarem de música, ou se demorar demais", async () => {
    const som = new Lento();
    const motor = new MotorLocal(som);
    const indo = tocarNoPonto(motor, m(1), 92);
    await instante();
    await motor.executar({ tipo: "adicionar", musicas: [m(2)], onde: "agora" });
    som.comecar();
    expect(await indo).toBe(false);
    expect(await tocarNoPonto(motor, m(3), 9, 10)).toBe(false);
    expect(som.pulos).toEqual([]);
  });
});
