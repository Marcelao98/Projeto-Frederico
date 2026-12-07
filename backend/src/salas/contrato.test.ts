/**
 * Os casos de casos_contrato.json, pela rede: o MotorRemoto do painel falando
 * com este backend de verdade. O motor em si é o mesmo código do painel (já
 * testado lá, com os mesmos casos); aqui o que se confere é o caminho todo:
 * validação do comando, ordem das mensagens e nomes dos campos no WebSocket.
 */

import { MotorRemoto } from "@painel/api/motorRemoto";
import { CASOS, rodarCaso, soPorFora } from "@painel/motor/contratoCasos";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ligarFreddyDeTeste, type FreddyDeTeste } from "../api/clienteDeTeste";
import { ReprodutorFalso } from "../audio/reprodutorFalso";
import { Motor } from "./motor";

const m = (n: number) => ({ titulo: `Música ${n}`, link: `https://youtu.be/v${n}` });

describe("contrato do Motor (MotorRemoto ↔ backend)", () => {
  let freddy: FreddyDeTeste;
  let motor: MotorRemoto;

  beforeAll(async () => {
    freddy = await ligarFreddyDeTeste();
    motor = new MotorRemoto(`ws://${freddy.endereco}/ws`);
    for (let i = 0; i < 50 && motor.conexao() !== "conectado"; i++) await new Promise((r) => setTimeout(r, 100));
    expect(motor.conexao()).toBe("conectado");
  });
  afterAll(async () => {
    motor?.fechar();
    await freddy.fechar();
  });

  for (const caso of CASOS.filter(soPorFora)) {
    it(caso.nome, async () => {
      // Cada caso começa do zero: fila vazia, volume padrão.
      await motor.executar({ tipo: "parar" });
      await motor.executar({ tipo: "volume", valor: 50 });
      await rodarCaso(caso, motor);
    });
  }

  it("os casos que mexem no reprodutor, direto no motor do backend", async () => {
    for (const caso of CASOS.filter((c) => !soPorFora(c))) {
      const r = new ReprodutorFalso();
      const local = new Motor(r);
      await rodarCaso(caso, local, { ouvinte: () => r.ouvinte!, carregados: () => r.carregados, volume: () => r.volume });
      await local.executar({ tipo: "parar" });
    }
  });
});

describe("o reprodutor que finge tocar (--sem-som)", () => {
  it("avisa que tocou e, no fim, segue a fila", async () => {
    const pendentes: (() => void)[] = [];
    const r = new ReprodutorFalso({ simular: true, duracaoSimulada: 0, agendar: (f) => void pendentes.push(f) });
    const motor = new Motor(r);
    await motor.executar({ tipo: "adicionar", musicas: [m(1), m(2)] });
    expect(motor.estado().situacao).toBe("carregando");
    pendentes.shift()!();
    expect(motor.estado().situacao).toBe("tocando");
    r.posicao(); // duração 0: já acabou
    pendentes.shift()!(); // o aviso de fim da Música 1
    expect(motor.estado().tocando?.titulo).toBe("Música 2");
    await motor.executar({ tipo: "parar" });
  });

  it("o relógio anda, pausa e pula pra um ponto", async () => {
    const r = new ReprodutorFalso({ simular: true, duracaoSimulada: 200, agendar: () => {} });
    const motor = new Motor(r);
    await motor.executar({ tipo: "adicionar", musicas: [{ ...m(1), duracaoSegundos: 200 }] });
    expect(motor.progresso()).toEqual({ posicao: 0, duracao: 200 });
    await motor.executar({ tipo: "buscar_posicao", segundos: 42 });
    expect(motor.progresso().posicao).toBe(42);
    expect(r.posicao()).toBeGreaterThanOrEqual(42);
    r.pausar();
    const parado = r.posicao();
    await new Promise((resolver) => setTimeout(resolver, 120));
    expect(r.posicao()).toBe(parado);
    await motor.executar({ tipo: "parar" });
  });
});
