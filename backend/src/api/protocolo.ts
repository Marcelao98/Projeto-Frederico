/**
 * As mensagens do WebSocket /ws. O contrato é o de frontend/src/motor/tipos.ts.
 *
 * Painel → Freddy:
 *     {"tipo": "comando", "id": 7, "comando": {"tipo": "adicionar", "musicas": [...], "onde": "fim"}}
 *     {"tipo": "ping"}
 * Freddy → painel:
 *     {"tipo": "ola", "protocolo": 1, "versao": "0.2.0", "som": "local"}   ao conectar
 *     {"tipo": "estado", "estado": {tocando, proximas, situacao, repetir, volume}}   a cada mudança
 *     {"tipo": "progresso", "posicao": 42.5, "duracao": 210}   2x por segundo, tocando
 *     {"tipo": "evento", "evento": {"tipo": "tocando_agora", "musica": {...}}}
 *     {"tipo": "resposta", "id": 7, "ok": true, "resultado": {...}}
 *     {"tipo": "resposta", "id": 7, "ok": false, "erro": "..."}
 *     {"tipo": "pong"}
 *     {"tipo": "mesa", "mesa": {modo, aceitaCanto, correcoes}}   o modo Mesa ou Livre, ao conectar e a cada mudança
 *     {"tipo": "discord", "discord": {...}}   o bot (o mesmo de GET /discord), a cada mudança
 */

import type { Notas } from "@painel/comum/guardados";
import type { Musica } from "@painel/comum/tipos";
import type { Comando, Onde } from "../salas/motor";
import {
  Invalido,
  booleanoOpcional,
  lista,
  numero,
  numeroOpcional,
  objeto,
  texto,
  textoOpcional,
  type Objeto,
} from "./validar";

/** Uma playlist salva cabe num pedido só; a fila pega o que couber (MAX_FILA). */
export const MAX_MUSICAS_POR_PEDIDO = 1000;

/** Uma música que veio de fora, só com os campos que a fila guarda. */
export function validarMusica(bruto: unknown, local: string): Musica {
  const o = objeto(bruto, local);
  const musica: Musica = { titulo: texto(o, "titulo", { min: 1, max: 300 }, local), link: texto(o, "link", { min: 1, max: 2000 }, local) };
  const faixaId = textoOpcional(o, "faixaId", {}, local);
  const origem = textoOpcional(o, "origem", {}, local);
  const duracaoSegundos = numeroOpcional(o, "duracaoSegundos", { min: 0 }, local);
  if (faixaId !== undefined) musica.faixaId = faixaId;
  if (origem !== undefined) musica.origem = origem;
  if (duracaoSegundos !== undefined) musica.duracaoSegundos = duracaoSegundos;
  return musica;
}

export function validarMusicas(o: Objeto, max: number, local: string): Musica[] {
  return lista(o, "musicas", { max }, local).map((m, i) => validarMusica(m, `${local}.musicas.${i}`));
}

/** As anotações de uma playlist, álbum ou coleção (por vídeo); undefined se não veio nenhuma. */
export function validarNotas(o: Objeto, local: string): Notas | undefined {
  if (o.notas === undefined || o.notas === null) return undefined;
  const onde = `${local}.notas`;
  const entradas = Object.entries(objeto(o.notas, onde));
  if (entradas.length > MAX_MUSICAS_POR_PEDIDO) throw new Invalido(onde, `no máximo ${MAX_MUSICAS_POR_PEDIDO} músicas`);
  return Object.fromEntries(
    entradas.map(([video, bruto]) => {
      const daMusica = objeto(bruto, `${onde}.${video}`);
      const geral = textoOpcional(daMusica, "geral", { max: 5000 }, `${onde}.${video}`);
      const marcas = lista(daMusica, "marcas", { max: 200 }, `${onde}.${video}`).map((b, i) => {
        const aqui = `${onde}.${video}.marcas.${i}`;
        const m = objeto(b, aqui);
        return { id: texto(m, "id", { min: 1, max: 100 }, aqui), inicio: numero(m, "inicio", { min: 0 }, aqui), texto: texto(m, "texto", { max: 500 }, aqui) };
      });
      return [video, { ...(geral ? { geral } : {}), marcas }];
    }),
  );
}

const SEM_ARGUMENTO = ["pular", "pausar", "continuar", "alternar_pausa", "parar", "limpar_fila", "embaralhar"] as const;
const ONDE: Onde[] = ["fim", "proxima", "agora"];

/** O comando pronto pro Motor. Lança `Invalido` se vier torto. */
export function validarComando(bruto: unknown): Comando {
  const local = "comando";
  const o = objeto(bruto, local);
  const tipo = o.tipo;
  if (typeof tipo !== "string") throw new Invalido(`${local}.tipo`, "faltou");
  if ((SEM_ARGUMENTO as readonly string[]).includes(tipo)) return { tipo } as Comando;
  switch (tipo) {
    case "adicionar": {
      const onde = o.onde ?? undefined;
      if (onde !== undefined && !ONDE.includes(onde as Onde)) throw new Invalido(`${local}.onde`, "tem que ser fim, proxima ou agora");
      return { tipo, musicas: validarMusicas(o, MAX_MUSICAS_POR_PEDIDO, local), ...(onde ? { onde: onde as Onde } : {}) };
    }
    case "repetir": {
      const ligar = booleanoOpcional(o, "ligar", local);
      return { tipo, ...(ligar !== undefined ? { ligar } : {}) };
    }
    case "volume": {
      const valor = numeroOpcional(o, "valor", {}, local);
      const delta = numeroOpcional(o, "delta", {}, local);
      return { tipo, ...(valor !== undefined ? { valor } : {}), ...(delta !== undefined ? { delta } : {}) };
    }
    case "remover":
    case "tocar_item":
      return { tipo, uid: texto(o, "uid", {}, local) };
    case "mover":
      return { tipo, uid: texto(o, "uid", {}, local), para: numero(o, "para", { inteiro: true }, local) };
    case "buscar_posicao":
      return { tipo, segundos: numero(o, "segundos", { min: 0 }, local) };
    default:
      throw new Invalido(`${local}.tipo`, `não conheço o comando '${tipo}'`);
  }
}

export function descreverErro(e: unknown): string {
  if (e instanceof Invalido) return `comando inválido (${e.local}: ${e.motivo})`;
  return e instanceof Error ? e.message : String(e);
}
