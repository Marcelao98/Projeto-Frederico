/**
 * Modo Mesa e modo Livre: o que cabe na sessão sem quebrar a imersão.
 *
 * Mesa: só trilha, clássica e ambiente, com cena de RPG marcada ou
 * instrumental, sem novela e (a não ser que o mestre aceite) sem letra
 * cantada. Coral pode. Livre: tudo. O mestre corrige música por música, e a
 * correção dele vale mais que a regra. Um código só: o backend (chat do
 * Discord e catálogo) e o painel usam este arquivo.
 */

import { normalizar } from "../comum/texto";
import type { Ficha } from "../comum/tipos";

export type Modo = "mesa" | "livre";

export interface EstadoDaMesa {
  modo: Modo;
  /** No modo Mesa, deixa entrar música com letra cantada. */
  aceitaCanto: boolean;
  /** O que o mestre disse de cada música (id → cabe na mesa?). */
  correcoes: Record<string, boolean>;
}

export const MESA_PADRAO: EstadoDaMesa = { modo: "mesa", aceitaCanto: false, correcoes: {} };

const GENEROS_DA_MESA = ["trilha-sonora", "classica", "ambiente"];

/** A regra, pelos dados do catálogo (os gêneros já com os pais). O canto é conferido à parte. */
export function combinaComMesa(m: { generos: ReadonlySet<string>; temCena: boolean; temVoz: boolean }): boolean {
  if (!GENEROS_DA_MESA.some((g) => m.generos.has(g)) || m.generos.has("trilha-de-novela")) return false;
  return m.temCena || !m.temVoz;
}

/** Sem ficha (a mesa ensinou essa música): cabe. */
export function cabeNaMesa(id: string | undefined, ficha: Ficha | undefined, mesa: EstadoDaMesa): boolean {
  if (mesa.modo === "livre") return true;
  if (id !== undefined && Object.hasOwn(mesa.correcoes, id)) return mesa.correcoes[id];
  if (!ficha) return true;
  return ficha.mesa && (mesa.aceitaCanto || !ficha.canto);
}

export type ComandoDeModo = { acao: "trocar"; modo: Modo } | { acao: "qual" } | { acao: "assim_mesmo" };

const TROCAR_RE = /^(?:(?:liga|ativa|usa|entra no|muda (?:pra|pro|para o?)|troca (?:pra|pro|para o?)|vai (?:pra|pro))\s+)?(?:o\s+)?modo\s+(?:de\s+)?(mesa|livre)[.! ]*$/;
const QUAL_RE = /^(?:qual (?:e )?(?:o )?modo|modo)(?: atual)?[? ]*$/;
const ASSIM_MESMO_RE = /^(?:(?:pode )?toca(?:r)? (?:assim mesmo|mesmo assim)|assim mesmo|mesmo assim)[.! ]*$/;

/** "modo mesa", "muda pro modo livre", "qual o modo?", "toca assim mesmo". */
export function comandoDeModo(texto: string): ComandoDeModo | null {
  const t = normalizar(texto);
  const trocar = TROCAR_RE.exec(t);
  if (trocar) return { acao: "trocar", modo: trocar[1] as Modo };
  if (QUAL_RE.test(t)) return { acao: "qual" };
  return ASSIM_MESMO_RE.test(t) ? { acao: "assim_mesmo" } : null;
}

export const NOME_DO_MODO: Record<Modo, string> = { mesa: "Mesa", livre: "Livre" };
export const EXPLICACAO_DO_MODO: Record<Modo, string> = {
  mesa: "só trilha, clássica e ambiente, pra não quebrar a imersão",
  livre: "todas as músicas, sem filtro",
};
