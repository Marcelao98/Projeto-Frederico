/**
 * Conferir o que chega de fora (corpo das rotas, comandos do WebSocket) antes
 * de usar: o tipo certo, o tamanho certo. Campo a mais é ignorado.
 */

/** O dado veio torto: `local` diz onde ("body.titulo") e `motivo`, o quê. */
export class Invalido extends Error {
  constructor(
    readonly local: string,
    readonly motivo: string,
  ) {
    super(`${local}: ${motivo}`);
  }
}

export type Objeto = Record<string, unknown>;

export function objeto(valor: unknown, local = "body"): Objeto {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) throw new Invalido(local, "tem que ser um objeto");
  return valor as Objeto;
}

const ausente = (v: unknown) => v === undefined || v === null;

export function texto(o: Objeto, campo: string, limites: { min?: number; max?: number } = {}, local = "body"): string {
  const v = o[campo];
  const onde = `${local}.${campo}`;
  if (typeof v !== "string") throw new Invalido(onde, ausente(v) ? "faltou" : "tem que ser texto");
  if (v.length < (limites.min ?? 0)) throw new Invalido(onde, limites.min === 1 ? "não pode ficar vazio" : `no mínimo ${limites.min} caracteres`);
  if (limites.max !== undefined && v.length > limites.max) throw new Invalido(onde, `no máximo ${limites.max} caracteres`);
  return v;
}

export function textoOpcional(o: Objeto, campo: string, limites: { max?: number } = {}, local = "body"): string | undefined {
  return ausente(o[campo]) ? undefined : texto(o, campo, limites, local);
}

export function numero(o: Objeto, campo: string, limites: { min?: number; inteiro?: boolean } = {}, local = "body"): number {
  const v = o[campo];
  const onde = `${local}.${campo}`;
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Invalido(onde, ausente(v) ? "faltou" : "tem que ser um número");
  if (limites.inteiro && !Number.isInteger(v)) throw new Invalido(onde, "tem que ser um número inteiro");
  if (limites.min !== undefined && v < limites.min) throw new Invalido(onde, `não pode ser menor que ${limites.min}`);
  return v;
}

export function numeroOpcional(o: Objeto, campo: string, limites: { min?: number } = {}, local = "body"): number | undefined {
  return ausente(o[campo]) ? undefined : numero(o, campo, limites, local);
}

export function booleano(o: Objeto, campo: string, local = "body"): boolean {
  const v = o[campo];
  if (typeof v !== "boolean") throw new Invalido(`${local}.${campo}`, ausente(v) ? "faltou" : "tem que ser verdadeiro ou falso");
  return v;
}

export function booleanoOpcional(o: Objeto, campo: string, local = "body"): boolean | undefined {
  return ausente(o[campo]) ? undefined : booleano(o, campo, local);
}

export function lista(o: Objeto, campo: string, limites: { max?: number } = {}, local = "body"): unknown[] {
  const v = o[campo];
  const onde = `${local}.${campo}`;
  if (!Array.isArray(v)) throw new Invalido(onde, ausente(v) ? "faltou" : "tem que ser uma lista");
  if (limites.max !== undefined && v.length > limites.max) throw new Invalido(onde, `no máximo ${limites.max} itens`);
  return v;
}

/** Lista de textos (os temas de uma faixa). */
export function textos(o: Objeto, campo: string, limites: { max?: number } = {}, local = "body"): string[] {
  return lista(o, campo, limites, local).map((v, i) => {
    if (typeof v !== "string") throw new Invalido(`${local}.${campo}.${i}`, "tem que ser texto");
    return v;
  });
}
