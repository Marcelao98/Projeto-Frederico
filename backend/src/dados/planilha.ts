/**
 * O acervo como planilha (CSV), pra arrumar muita faixa de uma vez.
 *
 * Baixa, abre no LibreOffice ou no Excel, mexe na coluna `temas` (ou no nome,
 * ou no comentário), salva como CSV e manda de volta. Antes de aplicar, o
 * Freddy mostra o resumo do que vai mudar.
 *
 * - Separador `;` e acentos com BOM: o Excel brasileiro abre direto.
 * - `temas` separados por vírgula: "taverna, alegre, calmo".
 * - `categorias` é só pra consulta (sai dos temas); mudar ali não faz nada.
 * - Linha sem `id` mas com link do YouTube vira faixa nova.
 * - Apagar a linha NÃO apaga a faixa: ninguém perde o acervo sem querer.
 */

import { extrairLinkYoutube, videoId } from "@painel/comum/youtube";
import { limparTemas, type Acervo, type Edicao, type FaixaNova } from "./acervo";
import { lerCsv, linhaDeCsv } from "./csv";

export const COLUNAS = ["id", "nome", "franquia", "link", "temas", "categorias", "comentario"] as const;
const BOM = "﻿";

/** A planilha veio torta (vazia, sem as colunas): a mensagem diz o que faltou. */
export class PlanilhaInvalida extends Error {}

export function separarTemas(texto: string): string[] {
  return limparTemas((texto || "").split(/\s*[,;|/]\s*/).filter((t) => t.trim()));
}

export function exportar(acervo: Acervo): string {
  let saida = linhaDeCsv([...COLUNAS], ";");
  for (const f of acervo.faixas()) {
    saida += linhaDeCsv(
      [f.id, f.nome, f.origem.nome, f.link, (f.temas ?? []).join(", "), (f.categorias ?? []).join(", "), f.comentario_pessoal ?? ""],
      ";",
    );
  }
  return BOM + saida;
}

export interface Resumo {
  mudancas: Record<string, Edicao>; // id → campos novos
  novas: FaixaNova[];
  ignoradas: { linha: number; motivo: string }[];
  exemplos: { id: string; nome: string; antes: string[]; depois: string[] }[]; // algumas mudanças, pra tela mostrar
}

export function resumoComoDict(r: Resumo) {
  return {
    mudaram: Object.keys(r.mudancas).length,
    novas: r.novas.length,
    ignoradas: r.ignoradas.slice(0, 50),
    totalIgnoradas: r.ignoradas.length,
    exemplos: r.exemplos.slice(0, 20),
  };
}

const contar = (texto: string, c: string) => texto.split(c).length - 1;

function ler(texto: string): { colunas: string[]; linhas: Record<string, string>[] } {
  texto = texto.replace(/^﻿+/, "");
  const primeira = texto.split("\n", 1)[0];
  const delimitador = contar(primeira, ";") >= contar(primeira, ",") ? ";" : ",";
  const [cabecalho, ...resto] = lerCsv(texto, delimitador);
  if (!cabecalho) throw new PlanilhaInvalida("a planilha está vazia");
  const colunas = cabecalho.map((c) => c.trim().toLowerCase());
  const faltando = ["id", "temas"].filter((c) => !colunas.includes(c));
  if (faltando.length) {
    throw new PlanilhaInvalida(`faltam as colunas: ${faltando.join(", ")} (baixe a planilha do Freddy e edite ela)`);
  }
  const linhas = resto.map((campos) => Object.fromEntries(colunas.map((c, i) => [c, campos[i] ?? ""])));
  return { colunas, linhas };
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** O que a planilha muda no acervo (sem gravar nada). */
export function comparar(acervo: Acervo, texto: string): Resumo {
  const { colunas, linhas } = ler(texto);
  const atuais = new Map(acervo.faixas().map((f) => [f.id, f]));
  const videos = new Set([...atuais.values()].map((f) => videoId(f.link)));
  const resumo: Resumo = { mudancas: {}, novas: [], ignoradas: [], exemplos: [] };
  linhas.forEach((linha, i) => {
    const n = i + 2; // linha 1 é o cabeçalho
    const id = (linha.id ?? "").trim();
    const nome = (linha.nome ?? "").trim();
    const temas = separarTemas(linha.temas ?? "");
    if (!id) {
      const link = extrairLinkYoutube(linha.link ?? "");
      if (!link && !nome && !temas.length) return; // linha em branco
      if (!link) resumo.ignoradas.push({ linha: n, motivo: "sem id e sem link do YouTube" });
      else if (videos.has(videoId(link))) resumo.ignoradas.push({ linha: n, motivo: "esse vídeo já está no acervo" });
      else if (!nome) resumo.ignoradas.push({ linha: n, motivo: "faixa nova sem nome" });
      else {
        videos.add(videoId(link));
        resumo.novas.push([nome, link, temas]);
      }
      return;
    }
    const atual = atuais.get(id);
    if (!atual) {
      resumo.ignoradas.push({ linha: n, motivo: `não conheço o id '${id}'` });
      return;
    }
    const campos: Edicao = {};
    if (temas.length && !igual(temas, atual.temas)) campos.temas = temas;
    if (nome && nome !== atual.nome) campos.nome = nome;
    if (colunas.includes("comentario") && (linha.comentario ?? "").trim() !== (atual.comentario_pessoal ?? "")) {
      campos.comentario_pessoal = (linha.comentario ?? "").trim();
    }
    if (Object.keys(campos).length) {
      resumo.mudancas[id] = campos;
      if (resumo.exemplos.length < 20) {
        resumo.exemplos.push({ id, nome: atual.nome, antes: atual.temas ?? [], depois: campos.temas ?? atual.temas ?? [] });
      }
    }
  });
  return resumo;
}

export function aplicar(acervo: Acervo, resumo: Resumo): void {
  if (Object.keys(resumo.mudancas).length) acervo.editarVarias(resumo.mudancas);
  if (resumo.novas.length) acervo.aprenderVarias(resumo.novas);
}
