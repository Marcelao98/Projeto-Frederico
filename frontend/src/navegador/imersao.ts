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

/** O que o Freddy diz quando só achou fora da mesa. `como` é o jeito de chamar ("" no painel, "@Freddy " no Discord). */
export function falaForaDaMesa(busca: string, titulos: string[], negrito: (t: string) => string, como = ""): string {
  const oque =
    titulos.length === 1
      ? `${negrito(titulos[0])} está fora do modo Mesa.`
      : `"${busca}" está fora do modo Mesa (o que eu achei quebra a imersão).`;
  return `${oque} Pra tocar só desta vez: **${como}toca assim mesmo**. Pra liberar tudo: **${como}modo livre**.`;
}

/** No modo Mesa, o que vem do YouTube espera a confirmação. */
export function falaDoYoutubeNaMesa(busca: string, titulo: string, negrito: (t: string) => string, como = ""): string {
  return (
    `Não tinha "${busca}" no modo Mesa. No YouTube achei ${negrito(titulo)}. ` +
    `É essa? Pra tocar: **${como}toca assim mesmo**. Se não for, cola o link da certa.`
  );
}

export const falaDoModo = (modo: Modo, trocou: boolean) =>
  `${trocou ? "Agora é" : "Você está no"} modo **${NOME_DO_MODO[modo]}**: ${EXPLICACAO_DO_MODO[modo]}.`;
export const NADA_PRA_CONFIRMAR = "Não tem nada esperando confirmação. Me diz o que tocar.";
