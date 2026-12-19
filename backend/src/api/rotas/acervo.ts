/** O acervo: ler, ensinar faixa nova, corrigir faixa e a planilha (CSV). */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FaixaNaoEncontrada } from "../../dados/acervo";
import { MusicaJaNoAcervo } from "../../dados/acervoOficial";
import * as planilha from "../../dados/planilha";
import { textoDoErro } from "../../registro";
import type { Estado } from "../estado";
import { ErroHttp, Resposta, json, type Rotas } from "../http";
import { objeto, texto, textoOpcional, textos } from "../validar";

const MAX_POR_VEZ = 5_000; // mais que isso passa dos 200 ms que o som aguenta parado
const LIMITE_DA_PLANILHA = 5_000_000; // bytes

function nomeDaPlanilha(): string {
  const hoje = new Date();
  const dois = (n: number) => String(n).padStart(2, "0");
  return `freddy-acervo-${hoje.getFullYear()}-${dois(hoje.getMonth() + 1)}-${dois(hoje.getDate())}.csv`;
}

export function rotasDoAcervo(rotas: Rotas, estado: Estado): void {
  const { acervo, catalogo, biblioteca } = estado;

  // O acervo antigo (com o que a mesa ensinou) + as músicas do catálogo novo, no mesmo
  // formato: os modos Acervo e Playlist do painel mostram tudo sem mudar nada.
  rotas.get("/acervo", async () => {
    await catalogo.tentado; // ligando agora: responde assim que o catálogo carregar
    return {
      musicas: biblioteca.faixas(),
      vocabulario: acervo.vocabulario(),
      grupos: biblioteca.grupos(),
      mesa: estado.mesa.estado(),
      filtros: estado.filtros.listar(),
    };
  });

  // Põe e tira temas de várias músicas de uma vez; o tema que não existe nasce aqui.
  rotas.post("/acervo/temas", async (pedido) => {
    const o = objeto(await pedido.json());
    const ids = textos(o, "ids", { max: MAX_POR_VEZ });
    const mudou = biblioteca.mudarTemas(ids, textos(o, "por", { max: 30 }), textos(o, "tirar", { max: 30 }));
    return { mudaram: mudou };
  });

  rotas.post("/acervo/faixas", async (pedido) => {
    const o = objeto(await pedido.json());
    const titulo = texto(o, "titulo", { min: 1, max: 300 });
    const link = texto(o, "link", { min: 1, max: 2000 });
    const temas = o.temas == null ? [] : textos(o, "temas", { max: 20 });
    try {
      return json(acervo.aprender(titulo, link, temas), 201);
    } catch (e) {
      if (e instanceof MusicaJaNoAcervo) throw new ErroHttp(409, { erro: "essa música já está no acervo", faixa: e.musica });
      throw e;
    }
  });

  rotas.patch("/acervo/faixas/:id", async (pedido) => {
    const o = objeto(await pedido.json());
    const campos = {
      nome: textoOpcional(o, "nome", { max: 300 }),
      temas: o.temas == null ? undefined : textos(o, "temas", { max: 60 }),
      comentario_pessoal: textoOpcional(o, "comentario", { max: 2000 }),
    };
    try {
      return acervo.editar(pedido.params.id, campos);
    } catch (e) {
      if (e instanceof FaixaNaoEncontrada) throw new ErroHttp(404, "essa faixa não está no acervo");
      throw e;
    }
  });

  rotas.get("/acervo/planilha", () =>
    new Resposta(200, planilha.exportar(acervo), {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${nomeDaPlanilha()}"`,
    }),
  );

  rotas.post("/acervo/planilha/salvar", () => {
    const destino = join(estado.config.pastaDownloads, nomeDaPlanilha());
    mkdirSync(estado.config.pastaDownloads, { recursive: true });
    writeFileSync(destino, planilha.exportar(acervo), "utf-8");
    return { caminho: destino };
  });

  rotas.post("/acervo/planilha", async (pedido) => {
    const corpo = await pedido.corpo(LIMITE_DA_PLANILHA, "planilha grande demais");
    let conteudo: string;
    try {
      conteudo = new TextDecoder("utf-8", { fatal: true }).decode(corpo);
    } catch {
      conteudo = corpo.toString("latin1"); // Excel antigo salva assim
    }
    const aplicar = ["true", "1", "yes", "on"].includes((pedido.consulta.get("aplicar") ?? "").toLowerCase());
    let resumo: planilha.Resumo;
    try {
      resumo = planilha.comparar(acervo, conteudo);
    } catch (e) {
      if (e instanceof planilha.PlanilhaInvalida) throw new ErroHttp(400, `não consegui ler a planilha: ${textoDoErro(e)}`);
      throw e;
    }
    if (aplicar) planilha.aplicar(acervo, resumo);
    return { ...planilha.resumoComoDict(resumo), aplicado: aplicar };
  });
}
