/** O servidor de ponta a ponta: REST e WebSocket, com reprodutor falso e pasta temporária. */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ligarFreddyDeTeste, m, PAINEL, type FreddyDeTeste, type PainelDeTeste } from "./clienteDeTeste";

const MAL = { origin: "https://site-malvado.example" };

/** Cada grupo de testes tem o seu Freddy, numa pasta só dele. */
function comFreddy(): () => FreddyDeTeste {
  let freddy: FreddyDeTeste;
  beforeAll(async () => {
    freddy = await ligarFreddyDeTeste();
  });
  afterAll(() => freddy.fechar());
  return () => freddy;
}

async function conectar(freddy: FreddyDeTeste): Promise<{ painel: PainelDeTeste; estado: any }> {
  const painel = await freddy.conectar();
  const ola = await painel.receber();
  expect(ola.tipo).toBe("ola");
  expect(ola.protocolo).toBe(1);
  const estado = await painel.receber();
  expect(estado.tipo).toBe("estado");
  expect((await painel.receber()).tipo).toBe("progresso");
  expect((await painel.receber()).tipo).toBe("mesa");
  expect((await painel.receber()).tipo).toBe("discord");
  return { painel, estado: estado.estado };
}

/** Deixa o Freddy como novo entre um teste e outro (a fila é uma só). */
async function zerar(freddy: FreddyDeTeste) {
  await freddy.servidor.estado.motor.executar({ tipo: "parar" });
  await freddy.servidor.estado.motor.executar({ tipo: "volume", valor: 50 });
}

describe("WebSocket", () => {
  const f = comFreddy();

  it("ao conectar recebe o estado", async () => {
    const { estado } = await conectar(f());
    expect(estado).toEqual({ tocando: null, proximas: [], situacao: "parado", repetir: false, volume: 50 });
  });

  it("comando muda o estado antes da resposta", async () => {
    await zerar(f());
    const { painel } = await conectar(f());
    const { resposta, antes } = await painel.comando(1, { tipo: "adicionar", musicas: [m(1), m(2)] });
    expect(resposta.id).toBe(1);
    expect(resposta.resultado).toEqual({ entraram: 2, posicao: 0, comecou: true });
    const estados = antes.filter((x) => x.tipo === "estado").map((x) => x.estado);
    expect(estados.at(-1).tocando.titulo).toBe("Música 1");
    expect(estados.at(-1).proximas.map((x: any) => x.titulo)).toEqual(["Música 2"]);
    expect(estados.at(-1).tocando.uid).toBeTruthy();
  });

  it("dois painéis veem a mesma fila", async () => {
    await zerar(f());
    const a = (await conectar(f())).painel;
    const b = (await conectar(f())).painel;
    await a.comando(1, { tipo: "adicionar", musicas: [m(1)] });
    expect((await b.receberDoTipo("estado")).estado.tocando.titulo).toBe("Música 1");
  });

  it("eventos chegam", async () => {
    await zerar(f());
    const { painel } = await conectar(f());
    await painel.comando(1, { tipo: "adicionar", musicas: [m(1), m(2)] });
    await painel.comando(2, { tipo: "pular" });
    const { antes } = await painel.comando(3, { tipo: "pular" });
    expect(antes.filter((x) => x.tipo === "evento").map((x) => x.evento)).toEqual([{ tipo: "fila_acabou" }]);
  });

  it("aviso do reprodutor vira evento", async () => {
    await zerar(f());
    const { painel } = await conectar(f());
    await painel.comando(1, { tipo: "adicionar", musicas: [m(1), m(2)] });
    const r = f().reprodutor;
    r.agendar(() => r.ouvinte!.fim()); // como o reprodutor de verdade avisa: fora do comando
    const msg = await painel.receberDoTipo("evento");
    expect(msg.evento.tipo).toBe("tocando_agora");
    expect(msg.evento.musica.titulo).toBe("Música 2");
  });

  it("comando torto responde erro sem derrubar", async () => {
    const { painel } = await conectar(f());
    let { resposta } = await painel.comando(1, { tipo: "dançar" });
    expect(resposta.ok).toBe(false);
    expect(resposta.erro).toContain("inválido");
    ({ resposta } = await painel.comando(2, { tipo: "adicionar", musicas: [{ titulo: "sem link" }] }));
    expect(resposta.ok).toBe(false);
    ({ resposta } = await painel.comando(3, { tipo: "remover" }));
    expect(resposta.ok).toBe(false);
    ({ resposta } = await painel.comando(4, undefined));
    expect(resposta.ok).toBe(false);
    painel.enviar("isso não é json");
    expect((await painel.receber()).erro).toBe("mensagem não é JSON");
    ({ resposta } = await painel.comando(5, { tipo: "volume", valor: 30 }));
    expect(resposta.resultado).toEqual({ volume: 30 });
  });

  it("ping", async () => {
    const { painel } = await conectar(f());
    painel.enviar({ tipo: "ping" });
    expect(await painel.receber()).toEqual({ tipo: "pong" });
  });

  it("site estranho não conecta", async () => {
    await expect(f().conectar(MAL)).rejects.toThrow("recusado: 403");
  });

  it("programa local sem origin conecta", async () => {
    const painel = await f().conectar({});
    expect((await painel.receber()).tipo).toBe("ola");
  });
});

describe("Discord", () => {
  const f = comFreddy();

  it("token guarda na pasta e conecta", async () => {
    const token = "x".repeat(70);
    const r = await f().pedir("PUT", "/discord/token", { json: { token } });
    expect(r.json().situacao).toBe("conectado");
    expect(f().bot.tokens).toEqual([token]);
    const arquivo = join(f().pasta, "discord.json");
    expect(readFileSync(arquivo, "utf-8")).toContain(token);
    expect((await f().pedir("PUT", "/discord/token", { json: { token: "curto" } })).status).toBe(422);
    expect((await f().pedir("POST", "/discord/religar")).status).toBe(200);
    expect((await f().pedir("DELETE", "/discord/token")).json().situacao).toBe("desligado");
    expect((await f().pedir("POST", "/discord/religar")).status).toBe(409);
    expect(existsSync(arquivo)).toBe(false);
  });

  it("entrar, sair e ouvir aqui", async () => {
    const canalId = "123456789012345678";
    expect((await f().pedir("POST", "/discord/entrar", { json: { canalId } })).json().canal).toBe(canalId);
    const r = await f().pedir("POST", "/discord/entrar", { json: { canalId: "404404" } });
    expect([r.status, r.json().detail]).toEqual([409, "não achei esse canal de voz"]);
    expect((await f().pedir("POST", "/discord/entrar", { json: { canalId: "abc" } })).status).toBe(422);
    expect((await f().pedir("POST", "/discord/sair")).json().canal).toBeNull();
    expect((await f().pedir("PUT", "/discord/ouvir-aqui", { json: { ligado: false } })).json().ouvirAqui).toBe(false);
  });

  it("painel fica sabendo na hora", async () => {
    const { painel } = await conectar(f());
    await f().pedir("POST", "/discord/entrar", { json: { canalId: "123456789012345678" } });
    expect((await painel.receberDoTipo("discord")).discord.canal).toBe("123456789012345678");
  });
});

describe("Porteiro (os ataques da revisão de 07/11: site estranho e DNS rebinding)", () => {
  const f = comFreddy();

  it("site estranho não reescreve o acervo", async () => {
    const faixa = (await f().pedir("GET", "/acervo")).json().musicas[0];
    const csv = `id;nome;franquia;link;temas;categorias;comentario\r\n${faixa.id};;;;hackeado;;\r\n`;
    // POST "simples" (text/plain): o navegador manda sem preflight de CORS.
    const r = await f().pedir("POST", "/acervo/planilha?aplicar=true", { corpo: csv, cabecalhos: { ...MAL, "content-type": "text/plain" } });
    expect(r.status).toBe(403);
    expect(existsSync(join(f().pasta, "ajustes.json"))).toBe(false);
  });

  it("site estranho não mexe no bot", async () => {
    for (const rota of ["/discord/sair", "/discord/religar", "/discord/assobio", "/acervo/planilha/salvar", "/abrir"]) {
      expect((await f().pedir("POST", rota, { cabecalhos: MAL })).status, rota).toBe(403);
    }
  });

  it("site estranho nem lê", async () => {
    expect((await f().pedir("GET", "/acervo", { cabecalhos: MAL })).status).toBe(403);
  });

  it("DNS rebinding", async () => {
    const mentira = { host: `evil.example:${f().servidor.porta}` };
    const r = await f().pedir("GET", "/acervo", { cabecalhos: mentira });
    expect(r.status).toBe(403);
    expect(r.json().detail).toContain("endereço não permitido");
    await expect(f().conectar(mentira)).rejects.toThrow("recusado: 403");
  });

  it("painel e programas locais passam", async () => {
    for (const origin of ["http://localhost:5173", "http://localhost:47823", "tauri://localhost"]) {
      expect((await f().pedir("GET", "/saude", { cabecalhos: { origin } })).status, origin).toBe(200);
    }
    expect((await f().pedir("GET", "/saude")).status).toBe(200); // curl, script
    expect((await f().pedir("GET", "/saude", { cabecalhos: { host: `localhost:${f().servidor.porta}` } })).status).toBe(200);
  });
});

describe("Abrir link", () => {
  const f = comFreddy();

  it("só abre Discord e GitHub", async () => {
    const ok = await f().pedir("POST", "/abrir", { json: { url: "https://discord.com/oauth2/authorize?client_id=1" } });
    expect(ok.status).toBe(200);
    expect(f().abertos).toHaveLength(1);
    expect((await f().pedir("POST", "/abrir", { json: { url: "https://site-malvado.example" } })).status).toBe(400);
    expect((await f().pedir("POST", "/abrir", { json: { url: "file:///etc/passwd" } })).status).toBe(400);
    expect(f().abertos).toHaveLength(1);
  });
});

describe("fila grande", () => {
  const f = comFreddy();

  it("um álbum de 120 cabe; passou de 500, entra o que cabe e diz quanto", async () => {
    const motor = f().servidor.estado.motor;
    const painel = await f().conectar();
    const album = Array.from({ length: 120 }, (_, i) => m(i));
    painel.socket.send(JSON.stringify({ tipo: "comando", id: 1, comando: { tipo: "adicionar", musicas: album } }));
    expect((await painel.receberDoTipo("resposta")).resultado.entraram).toBe(120);
    expect(motor.estado().proximas).toHaveLength(119);
    // uma playlist salva pode ter até 1000: o pedido passa, e a fila pega só o que cabe
    const enorme = Array.from({ length: 1000 }, (_, i) => m(i));
    painel.socket.send(JSON.stringify({ tipo: "comando", id: 2, comando: { tipo: "adicionar", musicas: enorme } }));
    expect((await painel.receberDoTipo("resposta")).resultado.entraram).toBe(500 - 119);
    expect(motor.estado().proximas).toHaveLength(500);
    await motor.executar({ tipo: "parar" });
    painel.socket.close();
  });
});

describe("REST", () => {
  const f = comFreddy();

  it("saúde", async () => {
    const r = (await f().pedir("GET", "/saude")).json();
    expect(r.ok).toBe(true);
    expect(r.protocolo).toBe(1);
  });

  it("catálogo compila ao ligar e responde pedido", async () => {
    for (let i = 0; i < 100 && !(await f().pedir("GET", "/catalogo")).json().pronto; i++) await new Promise((r) => setTimeout(r, 100));
    const situacao = (await f().pedir("GET", "/catalogo")).json();
    expect(situacao.pronto, JSON.stringify(situacao)).toBe(true);
    expect((await f().pedir("GET", "/saude")).json().catalogo).toBeGreaterThan(5000);
    const r = (await f().pedir("POST", "/catalogo/buscar", { json: { texto: "sertanejo pra churrasco" } })).json();
    expect(r.musicas.length).toBeGreaterThan(0);
    expect(r.musicas.every((x: any) => x.link.startsWith("https://www.youtube.com/") && x.faixaId)).toBe(true);
    expect((await f().pedir("POST", "/catalogo/buscar", { json: { texto: "zzzxqw" } })).json().musicas).toEqual([]);
    expect((await f().pedir("POST", "/catalogo/buscar", { json: { texto: "" } })).status).toBe(422);
  });

  it("álbum com anotações, coleção, e a cópia das playlists antigas", async () => {
    const arquivo = join(f().pasta, "playlists.json");
    const antiga = JSON.stringify({ playlists: [{ id: "velha", nome: "Sessão 1", musicas: [m(1)], atualizadaEm: 1 }] });
    writeFileSync(arquivo, antiga);
    expect((await f().pedir("GET", "/playlists")).json()).toEqual(JSON.parse(antiga).playlists); // a antiga abre igual
    const notas = { v1: { geral: "entrada calma", marcas: [{ id: "a", inicio: 92, texto: "o lich aparece" }] } };
    const album = { id: "alb", nome: "Hollow Knight", tipo: "album", musicas: [m(1)], notas, atualizadaEm: 2 };
    expect((await f().pedir("PUT", "/playlists/alb", { json: album })).json()).toEqual(album);
    expect((await f().pedir("GET", "/playlists")).json().map((p: any) => p.id)).toEqual(["alb", "velha"]);
    const copia = join(f().pasta, "playlists.antes-da-0.9.0.json");
    expect(readFileSync(copia, "utf-8")).toBe(antiga);
    await f().pedir("DELETE", "/playlists/velha");
    expect(readFileSync(copia, "utf-8"), "a cópia é só a primeira").toBe(antiga);

    const colecao = { id: "c", nome: "Campanha do Lich", playlists: ["alb"], musicas: [m(2)], atualizadaEm: 3 };
    expect((await f().pedir("PUT", "/colecoes/c", { json: colecao })).json()).toEqual(colecao);
    expect((await f().pedir("DELETE", "/colecoes/c")).status).toBe(204);
    expect((await f().pedir("GET", "/colecoes")).json()).toEqual([]);
    expect((await f().pedir("GET", "/playlists")).json(), "apagar a coleção não apaga o álbum").toHaveLength(1);

    const torta = { ...album, notas: { v1: { marcas: [{ id: "a", inicio: -1, texto: "x" }] } } };
    expect((await f().pedir("PUT", "/playlists/alb", { json: torta })).status).toBe(422);
    expect((await f().pedir("PUT", "/playlists/alb", { json: { ...album, tipo: "disco" } })).status).toBe(422);
    expect((await f().pedir("DELETE", "/colecoes/c")).status).toBe(404);
    await f().pedir("DELETE", "/playlists/alb");
  });

  it("filtros salvos e temas em várias de uma vez", async () => {
    const filtros = (await f().pedir("GET", "/filtros")).json();
    expect(filtros.length).toBeGreaterThan(10);
    const meu = { id: "meu", nome: "Emboscada", expressao: "combate e floresta", fixado: true, atualizadaEm: 1 };
    expect((await f().pedir("PUT", "/filtros/meu", { json: meu })).status).toBe(200);
    expect((await f().pedir("PUT", "/filtros/meu", { json: { ...meu, expressao: "" } })).status).toBe(422);
    expect((await f().pedir("DELETE", `/filtros/${filtros[0].id}`)).status).toBe(204);
    const acervo = (await f().pedir("GET", "/acervo")).json();
    expect(acervo.filtros.map((x: any) => x.id)).toEqual(["meu", ...filtros.slice(1).map((x: any) => x.id)]);
    const ids = acervo.musicas.slice(-2).map((x: any) => x.id);
    expect((await f().pedir("POST", "/acervo/temas", { json: { ids, por: ["sessão zero"], tirar: [] } })).json()).toEqual({ mudaram: 2 });
    const depois = (await f().pedir("GET", "/acervo")).json();
    expect(depois.musicas.filter((x: any) => x.temas.includes("sessão zero"))).toHaveLength(2);
    expect(depois.grupos["sessao zero"]).toBe("meus");
    expect((await f().pedir("POST", "/acervo/temas", { json: { ids, por: [], tirar: ["Sessão Zero"] } })).json()).toEqual({ mudaram: 2 });
  });

  it("modo Mesa: troca, corrige uma música e avisa os painéis", async () => {
    const painel = await f().conectar();
    expect((await f().pedir("GET", "/mesa")).json()).toMatchObject({ modo: "mesa", correcoes: {} });
    const fora = (await f().pedir("POST", "/catalogo/buscar", { json: { texto: "sertanejo" } })).json();
    expect(fora.fora).toBe(true);
    const id = fora.musicas[0].faixaId;
    expect((await f().pedir("PUT", `/mesa/musicas/${id}`, { json: { cabe: true } })).json().correcoes).toEqual({ [id]: true });
    const agora = (await f().pedir("POST", "/catalogo/buscar", { json: { texto: "sertanejo" } })).json();
    expect(agora.fora).toBeUndefined();
    expect(agora.musicas.map((x: any) => x.faixaId)).toEqual([id]);
    expect((await f().pedir("PUT", `/mesa/musicas/${id}`, { json: { cabe: null } })).json().correcoes).toEqual({});
    expect((await f().pedir("PUT", "/mesa", { json: { modo: "livre" } })).json().modo).toBe("livre");
    expect((await f().pedir("POST", "/catalogo/buscar", { json: { texto: "sertanejo" } })).json().fora).toBeUndefined();
    expect((await f().pedir("PUT", "/mesa", { json: { modo: "outro" } })).status).toBe(422);
    let aviso: any;
    do aviso = await painel.receberDoTipo("mesa"); while (aviso.mesa.modo !== "livre");
    painel.socket.close();
  });

  it("acervo traz também as músicas do catálogo", async () => {
    // o /acervo espera o catálogo ficar pronto: os modos Acervo e Playlist mostram tudo
    const faixas: any[] = (await f().pedir("GET", "/acervo")).json().musicas;
    expect(faixas.length).toBeGreaterThan(9000);
    const ids = faixas.map((x) => x.id);
    expect(new Set(ids).size, "faixa repetida").toBe(ids.length);
    const elden = faixas.find((x) => x.id === "elden-ring-tsukasa-saitoh-elden-ring-main-theme");
    expect(elden.origem).toEqual({ nome: "Elden Ring", tipo: "jogo" });
    expect(elden.categorias).toContain("epico");
    expect(elden.link.startsWith("https://www.youtube.com/")).toBe(true);
    expect(faixas.every((x) => x.link && x.origem.nome != null)).toBe(true);
  });

  it("CORS só pro painel", async () => {
    const ok = await f().pedir("GET", "/saude", { cabecalhos: PAINEL });
    expect(ok.cabecalhos["access-control-allow-origin"]).toBe("http://localhost:5173");
    const estranho = await f().pedir("GET", "/saude", { cabecalhos: MAL });
    expect(estranho.cabecalhos["access-control-allow-origin"]).toBeUndefined();
    // O navegador pergunta antes de mandar PUT/PATCH/DELETE ou JSON (preflight).
    const antes = await f().pedir("OPTIONS", "/playlists/p1", {
      cabecalhos: { ...PAINEL, "access-control-request-method": "PUT", "access-control-request-headers": "content-type" },
    });
    expect(antes.status).toBe(200);
    expect(antes.cabecalhos["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(antes.cabecalhos["access-control-allow-methods"]).toContain("PUT");
    expect(antes.cabecalhos["access-control-allow-headers"]).toBe("content-type");
  });

  it("acervo traz o dataset", async () => {
    const r = (await f().pedir("GET", "/acervo")).json();
    expect(r.musicas.length).toBeGreaterThan(100);
    expect(r.vocabulario).toHaveProperty("categorias");
  });

  it("aprender faixa", async () => {
    const nova = { titulo: "Música da Taverna", link: "https://youtu.be/xyz789", temas: ["taverna", "alegre"] };
    const r = await f().pedir("POST", "/acervo/faixas", { json: nova });
    expect(r.status).toBe(201);
    const faixa = r.json();
    expect(faixa.link).toBe("https://www.youtube.com/watch?v=xyz789");
    expect(faixa.origem.nome).toBe("Descoberta em mesa");
    expect((await f().pedir("GET", "/acervo")).json().musicas.map((x: any) => x.id)).toContain(faixa.id);
    expect(existsSync(join(f().pasta, "aprendidas.json"))).toBe(true);
    // De novo: já está lá.
    expect((await f().pedir("POST", "/acervo/faixas", { json: nova })).status).toBe(409);
  });

  it("aprender faixa que já está no dataset", async () => {
    const existente = (await f().pedir("GET", "/acervo")).json().musicas[0];
    const r = await f().pedir("POST", "/acervo/faixas", { json: { titulo: "x", link: existente.link, temas: [] } });
    expect(r.status).toBe(409);
    expect(r.json().detail.faixa.id).toBe(existente.id);
  });

  it("editar faixa", async () => {
    const faixa = (await f().pedir("GET", "/acervo")).json().musicas[0];
    const r = await f().pedir("PATCH", `/acervo/faixas/${faixa.id}`, { json: { temas: ["Taverna", "alegre"] } });
    expect(r.status).toBe(200);
    expect(r.json().temas).toEqual(["taverna", "alegre"]);
    expect(existsSync(join(f().pasta, "ajustes.json"))).toBe(true);
    const novo = (await f().pedir("GET", "/acervo")).json().musicas.find((x: any) => x.id === faixa.id);
    expect(novo.temas).toEqual(["taverna", "alegre"]);
    expect((await f().pedir("PATCH", "/acervo/faixas/nada", { json: { temas: ["x"] } })).status).toBe(404);
    await f().pedir("PATCH", `/acervo/faixas/${faixa.id}`, { json: { temas: faixa.temas } }); // volta ao original
    expect(readFileSync(join(f().pasta, "ajustes.json"), "utf-8")).not.toContain(faixa.id);
  });

  it("planilha", async () => {
    const r = await f().pedir("GET", "/acervo/planilha");
    expect(r.cabecalhos["content-disposition"]).toContain("attachment");
    expect(r.texto.startsWith("﻿id;")).toBe(true);

    const salvo = (await f().pedir("POST", "/acervo/planilha/salvar")).json().caminho;
    expect(salvo.startsWith(join(f().pasta, "Downloads"))).toBe(true);
    expect(readFileSync(salvo, "utf-8")).toBe(r.texto);

    const [cabecalho, primeira] = r.texto.replace(/^﻿/, "").split("\r\n");
    const id = primeira.split(";")[0];
    const editada = `${cabecalho}\r\n${id};;;;masmorra, sombrio;;\r\n`;
    const antes = readFileSync(join(f().pasta, "ajustes.json"), "utf-8");
    const previa = (await f().pedir("POST", "/acervo/planilha", { corpo: editada, cabecalhos: { "content-type": "text/csv" } })).json();
    expect([previa.mudaram, previa.aplicado]).toEqual([1, false]);
    expect(readFileSync(join(f().pasta, "ajustes.json"), "utf-8")).toBe(antes);
    const feito = (await f().pedir("POST", "/acervo/planilha?aplicar=true", { corpo: editada })).json();
    expect(feito.aplicado).toBe(true);
    expect(readFileSync(join(f().pasta, "ajustes.json"), "utf-8")).toContain("masmorra");
    expect((await f().pedir("POST", "/acervo/planilha", { corpo: "a;b\n1;2" })).status).toBe(400);
  });

  it("playlists", async () => {
    expect((await f().pedir("GET", "/playlists")).json()).toEqual([]);
    const p = { id: "p1", nome: "Sessão 12", musicas: [m(1)], atualizadaEm: 1 };
    expect((await f().pedir("PUT", "/playlists/p1", { json: p })).status).toBe(200);
    await f().pedir("PUT", "/playlists/p2", { json: { ...p, id: "p2", nome: "Cripta" } });
    const nomes = async () => (await f().pedir("GET", "/playlists")).json().map((x: any) => x.nome);
    expect(await nomes()).toEqual(["Cripta", "Sessão 12"]);
    await f().pedir("PUT", "/playlists/p1", { json: { ...p, nome: "Sessão 12 (nova)" } });
    expect(await nomes()).toEqual(["Sessão 12 (nova)", "Cripta"]);
    expect((await f().pedir("DELETE", "/playlists/p2")).status).toBe(204);
    expect((await f().pedir("DELETE", "/playlists/p2")).status).toBe(404);
    expect((await f().pedir("PUT", "/playlists/outro", { json: p })).status).toBe(400);
    expect((await f().pedir("PUT", "/playlists/p1", { json: { ...p, musicas: [{ titulo: "sem link" }] } })).status).toBe(422);
  });

  it("YouTube", async () => {
    let r = await f().pedir("GET", "/youtube/info?link=https://youtu.be/abc");
    expect(r.json().titulo).toBe("Vídeo Colado");
    expect((await f().pedir("GET", "/youtube/info?link=oi")).status).toBe(400);
    r = await f().pedir("POST", "/youtube/buscar", { json: { texto: "taverna medieval" } });
    expect(r.json().titulo).toBe("Achei taverna medieval");
    expect((await f().pedir("POST", "/youtube/buscar", { json: { texto: "nada" } })).status).toBe(404);
    r = await f().pedir("POST", "/youtube/buscar", { json: { texto: "quebra" } });
    expect([r.status, r.json().detail]).toEqual([502, "o vídeo é privado"]);
  });

  it("rota que não existe, método errado e JSON torto", async () => {
    expect((await f().pedir("GET", "/nada")).status).toBe(404);
    expect((await f().pedir("DELETE", "/saude")).status).toBe(405);
    expect((await f().pedir("POST", "/abrir", { corpo: "{isso não é json", cabecalhos: { "content-type": "application/json" } })).status).toBe(422);
  });
});
