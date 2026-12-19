import { describe, expect, it } from "vitest";
import { montarAcervo } from "../../estado/acervo";
import { MotorLocal } from "../../navegador/motorLocal";
import type { OuvinteReprodutor, Reprodutor } from "../../navegador/reprodutor";
import type { Faixa } from "../../comum/tipos";
import { AJUDA, previa, responder, responderEraEssa, separarTemas, termoEmDigitacao } from "./conversa";

class Mudo implements Reprodutor {
  ouvinte!: OuvinteReprodutor;
  ouvir(o: OuvinteReprodutor) {
    this.ouvinte = o;
  }
  carregar() {}
  tocar() {}
  pausar() {}
  parar() {}
  buscar() {}
  definirVolume() {}
  posicao() {
    return 0;
  }
  duracao() {
    return 0;
  }
}

const faixa = (id: string, nome: string, origem: string, categorias: string[]): Faixa => ({
  id,
  nome,
  link: `https://www.youtube.com/watch?v=${id}`,
  escopo: "faixa_individual",
  origem: { nome: origem, tipo: "jogo" },
  temas: categorias,
  categorias,
});

function ctx() {
  const acervo = montarAcervo(
    [
      faixa("a", "Cleric Beast", "Bloodborne", ["chefe", "terror"]),
      faixa("b", "Hunter's Dream", "Bloodborne", ["calmo", "triste"]),
      faixa("c", "Greenpath", "Hollow Knight", ["calmo", "exploracao"]),
    ],
    { categorias: { calmo: { palavras: ["tranquilo"] }, triste: {}, chefe: {}, terror: {}, exploracao: {} } },
  );
  const reprodutor = new Mudo();
  return { motor: new MotorLocal(reprodutor), acervo, reprodutor };
}

describe("conversa", () => {
  it("busca no acervo e toca, aceitando o nome do Freddy na frente", async () => {
    const c = ctx();
    const r = await responder("Freddy, toca triste e bloodborne", c);
    expect(r.texto).toBe("Tocando **Hunter's Dream**");
    expect(r.musicas?.map((m) => m.faixaId)).toEqual(["b"]);
    expect((await responder("toca tranquilo", c)).texto).toBe("Adicionei 2 músicas na fila");
  });

  it("link colado usa o título descoberto", async () => {
    const c = ctx();
    const r = await responder("toca https://youtu.be/xyz", { ...c, tituloDoLink: async () => "Garçom" });
    expect(r.texto).toBe("Tocando **Garçom**");
    const r2 = await responder("bota https://youtu.be/abc", c);
    expect(r2.texto).toBe("Adicionei **Link do YouTube** na fila (posição 1)");
  });

  it("controles respondem como no Discord", async () => {
    const c = ctx();
    expect((await responder("pula", c)).texto).toBe("Não tem nada tocando.");
    expect((await responder("repete", c)).texto).toBe("Não tem nada tocando pra repetir.");
    await responder("toca calmo", c);
    c.reprodutor.ouvinte.tocando();
    expect((await responder("repete", c)).texto).toMatch(/^Repetindo/);
    expect((await responder("fila", c)).texto).toMatch(/\(repetindo\)/);
    expect((await responder("pausa", c)).texto).toBe("Pausei");
    expect((await responder("continua", c)).texto).toBe("Continuando");
    expect((await responder("volume 30", c)).texto).toBe("Volume em 30%");
    expect((await responder("qual o volume?", c)).texto).toBe("O volume está em 30%.");
    expect((await responder("pula", c)).texto).toBe("Pulei (repetição desligada)");
    expect((await responder("para", c)).texto).toBe("Parei");
  });

  it("não achou, ajuda e não entendi", async () => {
    const c = ctx();
    expect((await responder("toca dark souls", c)).texto).toMatch(/^Não achei nada pra "dark souls"/);
    expect((await responder("ajuda", c)).texto).toBe(AJUDA);
    expect((await responder("fred, socorro", c)).texto).toBe(AJUDA);
    expect((await responder("bom dia", c)).texto).toMatch(/^Não entendi/);
  });
});

describe("prévia e autocompletar", () => {
  it("prévia diz o que vai acontecer", () => {
    const { acervo } = ctx();
    expect(previa("freddy toca calmo", acervo)).toEqual({ tipo: "busca", busca: "calmo", total: 2 });
    expect(previa("pula", acervo)).toEqual({ tipo: "comando", acao: "pular" });
    expect(previa("toca https://youtu.be/x", acervo)).toEqual({ tipo: "link" });
    expect(previa("oi", acervo)).toBeNull();
  });

  it("acha o termo que está sendo digitado", () => {
    expect(termoEmDigitacao("toca triste e bloo")).toEqual({ termo: "bloo", inicio: 14 });
    expect(termoEmDigitacao("Freddy, bota cal")).toEqual({ termo: "cal", inicio: 13 });
    expect(termoEmDigitacao("toca chefe sem eld")).toEqual({ termo: "eld", inicio: 15 });
    expect(termoEmDigitacao("pula")).toBeNull();
    expect(termoEmDigitacao("toca ")).toBeNull();
  });

  it("com o Freddy, o catálogo novo vem antes do acervo antigo", async () => {
    const c = ctx();
    const doCatalogo = [
      { titulo: "Raça Negra - Cheia de Manias", link: "https://www.youtube.com/watch?v=rn1", faixaId: "raca-negra-cheia-de-manias" },
      { titulo: "Molejo - Cilada", link: "https://www.youtube.com/watch?v=mo1", faixaId: "molejo-cilada" },
    ];
    const pedidos: string[] = [];
    const buscarNoCatalogo = async (t: string) => {
      pedidos.push(t);
      return { musicas: doCatalogo, total: 40 };
    };
    const r = await responder("toca pagode anos 90", { ...c, buscarNoCatalogo });
    expect(pedidos).toEqual(["pagode anos 90"]);
    expect(r.texto).toBe("Tocando **Raça Negra - Cheia de Manias**, mais 1 na fila (achei 40, sorteei 2)");
    expect(r.musicas).toEqual(doCatalogo);
    expect(c.motor.estado().tocando?.faixaId).toBe("raca-negra-cheia-de-manias");
  });

  it("modo Mesa: o que está fora espera confirmação, e outro pedido cancela", async () => {
    const c = ctx();
    const ironMan = { titulo: "Black Sabbath - Iron Man", link: "https://www.youtube.com/watch?v=im1", faixaId: "iron-man" };
    const trocas: string[] = [];
    const modo = { atual: "mesa" as const, trocar: async (m: string) => void trocas.push(m) };
    const mesa = { ...c, modo, buscarNoCatalogo: async () => ({ musicas: [ironMan], total: 1, fora: true }) };
    const r = await responder("toca iron man", mesa);
    expect(r.texto).toContain("está fora do modo Mesa");
    expect(r.oferta?.musicas).toEqual([ironMan]);
    expect(c.motor.estado().tocando).toBeNull();
    await responder("fila", mesa);
    expect((await responder("toca assim mesmo", mesa)).texto).toContain("Não tem nada esperando");
    await responder("toca iron man", mesa);
    expect((await responder("toca assim mesmo", mesa)).texto).toBe("Tocando **Black Sabbath - Iron Man**");
    expect((await responder("modo livre", mesa)).texto).toMatch(/^Agora é modo \*\*Livre\*\*/);
    expect(trocas).toEqual(["livre"]);
  });

  it("modo Mesa: o YouTube só toca depois de confirmar, e aí dá pra ensinar", async () => {
    const c = ctx();
    const achado = { titulo: "Um Vídeo", link: "https://www.youtube.com/watch?v=yt1" };
    const mesa = { ...c, modo: { atual: "mesa" as const, trocar: async () => {} }, buscarNoYoutube: async () => achado };
    expect((await responder("toca zzz yyy", mesa)).oferta).toEqual({ musicas: [achado], doYoutube: true });
    expect(c.motor.estado().tocando).toBeNull();
    const r = await responder("toca assim mesmo", mesa);
    expect(c.motor.estado().tocando?.titulo).toBe("Um Vídeo");
    expect(r.pergunta).toEqual(achado);
  });

  it("catálogo que não entendeu (ou caiu) deixa o pedido pro acervo antigo", async () => {
    for (const buscarNoCatalogo of [
      async () => null,
      async () => {
        throw new Error("fora do ar");
      },
    ]) {
      const c = ctx();
      const r = await responder("toca calmo e hollow knight", { ...c, buscarNoCatalogo });
      expect(r.texto).toMatch(/^Tocando \*\*/);
      expect(c.motor.estado().tocando?.origem).toBe("Hollow Knight");
    }
  });

  it("sem nada no acervo e com o Freddy: busca no YouTube e pergunta se era essa", async () => {
    const c = ctx();
    const achada = { titulo: "Taverna Medieval", link: "https://www.youtube.com/watch?v=tav" };
    const r = await responder("toca taverna medieval", { ...c, buscarNoYoutube: async () => achada });
    expect(r.texto).toContain("procurei no YouTube: **Taverna Medieval**, tocando");
    expect(r.pergunta).toEqual(achada);
    expect(c.motor.estado().tocando?.link).toBe(achada.link);

    const nada = await responder("toca xyz", { ...c, buscarNoYoutube: async () => null });
    expect(nada.texto).toContain("nem no acervo nem no YouTube");
    const erro = await responder("toca xyz", {
      ...c,
      buscarNoYoutube: async () => {
        throw new Error("o vídeo é privado");
      },
    });
    expect(erro.texto).toContain("(o vídeo é privado)");
    expect((await responder("toca xyz", c)).texto).toContain("Com o Freddy ligado");
  });

  it("era essa? sim guarda com os climas; não pula se ainda toca", async () => {
    const c = ctx();
    const musica = { titulo: "Taverna", link: "https://youtu.be/t" };
    const aprendidas: unknown[] = [];
    const professor = {
      aprender: async (f: { temas: string[] }) => {
        aprendidas.push(f);
        return { nome: "Taverna" };
      },
    };
    const sim = await responderEraEssa(musica, ["taverna", "alegre"], { motor: c.motor, professor });
    expect(sim.texto).toContain("como **taverna**, **alegre**");
    expect(aprendidas).toEqual([{ titulo: "Taverna", link: "https://youtu.be/t", temas: ["taverna", "alegre"] }]);

    await c.motor.executar({ tipo: "adicionar", musicas: [musica] });
    const nao = await responderEraEssa(musica, null, { motor: c.motor, professor });
    expect(nao.texto).toContain("pulei");
    expect(c.motor.estado().tocando).toBeNull();

    const repetida = await responderEraEssa(musica, [], {
      motor: c.motor,
      professor: { aprender: () => Promise.reject(Object.assign(new Error("já"), { status: 409 })) },
    });
    expect(repetida.texto).toContain("já estava no acervo");
  });

  it("separa os climas digitados", () => {
    expect(separarTemas("Taverna, alegre e calmo")).toEqual(["taverna", "alegre", "calmo"]);
    expect(separarTemas("  ")).toEqual([]);
    expect(separarTemas("épico; épico / sombrio")).toEqual(["épico", "sombrio"]);
  });
});
