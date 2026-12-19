/** Cada ação do menu do botão direito, com a fila de verdade (só o som é de mentira). */

import { beforeEach, describe, expect, it } from "vitest";
import type { Musica } from "../comum/tipos";
import { playlists, salvarPlaylist } from "../estado/playlists";
import { TEMAS, temaAtual } from "../estado/temas";
import { MotorLocal } from "../navegador/motorLocal";
import type { Reprodutor } from "../navegador/reprodutor";
import { guardarEmNova, itensDaMusica, itensDePlaylist, itensGerais, type ItemDoMenu, type PecasDoMenu } from "./itensDoMenu";

const mudo: Reprodutor = {
  ouvir() {}, carregar() {}, tocar() {}, pausar() {}, parar() {}, buscar() {}, definirVolume() {},
  posicao: () => 0,
  duracao: () => 0,
};
const m = (n: number): Musica => ({ titulo: `Música ${n}`, link: `https://youtu.be/aaaaaaaaa0${n}` });
const esperar = () => new Promise((r) => setTimeout(r, 0));

describe("menu do botão direito", () => {
  let motor: MotorLocal;
  let avisos: string[];
  let copiado: string[];
  let pecas: PecasDoMenu;
  const usar = async (itens: ItemDoMenu[], nome: string) => {
    const item = itens.find((i) => i.nome === nome);
    if (!item) throw new Error(`sem "${nome}" em ${itens.map((i) => i.nome).join(", ")}`);
    item.fazer?.();
    await esperar();
  };
  const ajustar = async (nome: string, d: 1 | -1) => {
    itensGerais(pecas).find((i) => i.nome === nome)!.ajustar!(d);
    await esperar();
  };
  const fila = () => motor.estado().proximas.map((x) => x.titulo);

  beforeEach(async () => {
    motor = new MotorLocal(mudo);
    avisos = [];
    copiado = [];
    pecas = { motor, avisar: (t) => avisos.push(t), escolherPlaylist() {}, copiar: async (t) => void copiado.push(t), mesa: { cabe: () => null, corrigir: async () => {} } };
    playlists.escrever([]);
    temaAtual.escrever("frederico");
    await motor.executar({ tipo: "adicionar", musicas: [m(1), m(2)] });
  });

  it("na música: agora, a seguir, fim da fila e copiar o link", async () => {
    const itens = itensDaMusica({ musica: m(3) }, pecas);
    await usar(itens, "Pôr no fim da fila");
    expect(fila()).toEqual(["Música 2", "Música 3"]);
    await usar(itensDaMusica({ musica: m(4) }, pecas), "Tocar a seguir");
    expect(fila()).toEqual(["Música 4", "Música 2", "Música 3"]);
    await usar(itensDaMusica({ musica: m(5) }, pecas), "Tocar agora");
    expect(motor.estado().tocando?.titulo).toBe("Música 5");
    await usar(itens, "Copiar o link");
    expect(copiado).toEqual([m(3).link]);
    expect(avisos.at(-1)).toBe("Link copiado");
  });

  it("diz se cabe na mesa e guarda o contrário", async () => {
    const corrigidas: [string, boolean][] = [];
    const com = (cabe: boolean): PecasDoMenu => ({ ...pecas, mesa: { cabe: () => cabe, corrigir: async (x, c) => void corrigidas.push([x.titulo, c]) } });
    await usar(itensDaMusica({ musica: m(3) }, com(true)), "Não cabe na mesa");
    await usar(itensDaMusica({ musica: m(4) }, com(false)), "Cabe na mesa");
    expect(corrigidas).toEqual([["Música 3", false], ["Música 4", true]]);
    expect(avisos).toEqual(['"Música 3" não toca mais no modo Mesa', '"Música 4" agora toca no modo Mesa']);
    expect(itensDaMusica({ musica: m(5) }, pecas).some((i) => /mesa/.test(i.nome))).toBe(false); // de fora do acervo
  });

  it("na fila: toca a que já está lá e tira da fila", async () => {
    const [item] = motor.estado().proximas;
    const lugar = {
      musica: item,
      tocar: () => void motor.executar({ tipo: "tocar_item", uid: item.uid }),
      extras: [{ nome: "Tirar da fila", icone: "x" as const, fazer: () => void motor.executar({ tipo: "remover", uid: item.uid }) }],
    };
    await usar(itensDaMusica(lugar, pecas), "Tocar agora");
    expect(motor.estado().tocando?.uid).toBe(item.uid);
    expect(fila()).toEqual([]); // não duplicou
    await motor.executar({ tipo: "adicionar", musicas: [m(6)] });
    const outra = motor.estado().proximas[0];
    lugar.extras[0].fazer = () => void motor.executar({ tipo: "remover", uid: outra.uid });
    await usar(itensDaMusica(lugar, pecas), "Tirar da fila");
    expect(fila()).toEqual([]);
  });

  it("no geral: pausa, continua, repete, volume e tema", async () => {
    await motor.executar({ tipo: "volume", valor: 50 });
    await ajustar("Volume", 1);
    expect(motor.estado().volume).toBe(60);
    await ajustar("Volume", -1);
    expect(motor.estado().volume).toBe(50);
    await ajustar("Tema", -1);
    expect(temaAtual.ler()).toBe(TEMAS.at(-1)!.id);
    await ajustar("Tema", 1);
    expect(temaAtual.ler()).toBe("frederico");
    await ajustar("Repetir esta", 1);
    expect(motor.estado().repetir).toBe(true);
    await usar(itensGerais(pecas), "Pular");
    expect(motor.estado().tocando?.titulo).toBe("Música 2");
  });

  it("sem nada tocando, só mostra o que dá pra usar", () => {
    const nomes = itensGerais({ ...pecas, motor: new MotorLocal(mudo) }).map((i) => i.nome);
    expect(nomes).toEqual(["Volume", "Tema"]);
  });

  it("guarda em playlist sem repetir nem apagar o que já tem", () => {
    salvarPlaylist("Sessão 12", [m(1)]);
    itensDePlaylist(m(2), playlists.ler(), pecas.avisar)[0].fazer!();
    itensDePlaylist(m(2), playlists.ler(), pecas.avisar)[0].fazer!();
    expect(avisos.at(-1)).toContain("já está");
    guardarEmNova(" sessão 12 ", m(3), playlists.ler(), pecas.avisar);
    expect(playlists.ler()).toHaveLength(1);
    expect(playlists.ler()[0].musicas.map((x) => x.titulo)).toEqual(["Música 1", "Música 2", "Música 3"]);
    guardarEmNova("Cripta", m(4), playlists.ler(), pecas.avisar);
    expect(playlists.ler().map((p) => p.nome)).toEqual(["Cripta", "Sessão 12"]);
  });
});
