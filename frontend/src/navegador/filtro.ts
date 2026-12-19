/**
 * Os filtros da tela de músicas: primeiro a cena, depois clima, lugar,
 * energia e de onde é. Dentro de um grupo soma (Combate ou Chefe); entre
 * grupos restringe (Combate e floresta). Cada opção sabe quantas músicas
 * sobrariam com ela.
 */

import type { Faixa, Ficha } from "../comum/tipos";

/** As cenas, na ordem da tela. */
export const CENAS = [
  ["rpg-combate", "Combate"], ["rpg-chefe", "Chefe"], ["rpg-perseguicao", "Perseguição"], ["rpg-taverna", "Taverna"],
  ["rpg-cidade", "Cidade"], ["rpg-viagem", "Viagem"], ["rpg-exploracao", "Exploração"], ["rpg-masmorra", "Masmorra"],
  ["rpg-misterio", "Mistério"], ["rpg-terror", "Terror"], ["rpg-ritual", "Ritual"], ["rpg-corte", "Corte"],
  ["rpg-vilao", "Vilão"], ["rpg-drama", "Drama"], ["rpg-humor", "Humor"], ["rpg-descanso", "Descanso"],
  ["rpg-abertura", "Abertura"], ["rpg-final", "Final"],
] as const;

export const ENERGIAS = [["calma", "Calma"], ["media", "Média"], ["intensa", "Intensa"]] as const;

export const GRUPOS = ["cenas", "generos", "ocasioes", "climas", "lugares", "energia", "origens"] as const;
export type Grupo = (typeof GRUPOS)[number];
/** As opções ligadas em cada grupo (vazio = tanto faz) e o "sem canto". */
export type Filtro = Record<Grupo, string[]> & { semCanto: boolean };

export const FILTRO_VAZIO: Filtro = {
  cenas: [], generos: [], ocasioes: [], climas: [], lugares: [], energia: [], origens: [], semCanto: false,
};

// O acervo antigo e as músicas ensinadas têm categorias (vocabulario.json) em vez das marcas do catálogo.
const CENA_DA_CATEGORIA: Record<string, string> = {
  combate: "rpg-combate", chefe: "rpg-chefe", cidade: "rpg-cidade", exploracao: "rpg-exploracao", masmorra: "rpg-masmorra",
  misterio: "rpg-misterio", terror: "rpg-terror", nobreza: "rpg-corte", vilao: "rpg-vilao", dramatico: "rpg-drama",
  engracado: "rpg-humor", descanso: "rpg-descanso", abertura: "rpg-abertura", final: "rpg-final",
};
const CLIMA_DA_CATEGORIA: Record<string, string> = {
  triste: "triste", calmo: "calmo", sombrio: "sombrio", epico: "epico", emocionante: "empolgante", tenso: "tenso",
  dramatico: "dramatico", magico: "magico", alegre: "alegre", terror: "assustador", misterio: "misterioso",
  esperancoso: "esperancoso", sagrado: "sagrado", engracado: "engracado", nostalgico: "nostalgico", romantico: "romantico",
};

/** As cenas e os climas que saem das categorias de uma faixa. */
export function marcasDasCategorias(categorias: string[]): Pick<Ficha, "cenas" | "climas"> {
  const pegar = (mapa: Record<string, string>) => categorias.flatMap((c) => (Object.hasOwn(mapa, c) ? [mapa[c]] : []));
  return { cenas: pegar(CENA_DA_CATEGORIA), climas: pegar(CLIMA_DA_CATEGORIA) };
}

/** A ficha de uma música que o catálogo não conhece: só o que as categorias dizem. */
export function fichaDasCategorias(categorias: string[]): Ficha {
  return { ...marcasDasCategorias(categorias), lugares: [], ocasioes: [], generos: [], energia: null, canto: false, mesa: true };
}

export function faixaDeEnergia(energia: number | null): string[] {
  if (energia === null) return [];
  return [energia <= 2 ? "calma" : energia === 3 ? "media" : "intensa"];
}

function marcas(f: Faixa, grupo: Grupo): string[] {
  if (grupo === "origens") return [f.origem.nome];
  if (!f.ficha) return [];
  return grupo === "energia" ? faixaDeEnergia(f.ficha.energia) : f.ficha[grupo];
}

export const temFiltro = (filtro: Filtro) => filtro.semCanto || GRUPOS.some((g) => filtro[g].length > 0);

export function alternarOpcao(filtro: Filtro, grupo: Grupo, opcao: string): Filtro {
  const ligadas = filtro[grupo];
  return { ...filtro, [grupo]: ligadas.includes(opcao) ? ligadas.filter((o) => o !== opcao) : [...ligadas, opcao] };
}

export interface ResultadoDoFiltro {
  faixas: Faixa[];
  /** Por grupo, quantas músicas cada opção daria junto com os OUTROS grupos ligados. */
  contagens: Record<Grupo, Map<string, number>>;
}

/** Filtra e conta as opções numa passada só (10 mil músicas a cada clique). */
export function aplicarFiltro(faixas: Faixa[], filtro: Filtro): ResultadoDoFiltro {
  const contagens = Object.fromEntries(GRUPOS.map((g) => [g, new Map<string, number>()])) as ResultadoDoFiltro["contagens"];
  const ligados = GRUPOS.filter((g) => filtro[g].length).map((g) => [g, new Set(filtro[g])] as const);
  const passaram: Faixa[] = [];
  const contar = (f: Faixa, g: Grupo) => {
    for (const m of marcas(f, g)) contagens[g].set(m, (contagens[g].get(m) ?? 0) + 1);
  };
  for (const f of faixas) {
    if (filtro.semCanto && f.ficha?.canto) continue;
    let falhou: Grupo | null = null;
    let falhas = 0;
    for (const [g, opcoes] of ligados) {
      if (marcas(f, g).some((m) => opcoes.has(m))) continue;
      falhou = g;
      if (++falhas > 1) break;
    }
    if (falhas === 0) {
      passaram.push(f);
      for (const g of GRUPOS) contar(f, g);
    } else if (falhas === 1) contar(f, falhou!); // só esse grupo barrou: as opções dele ainda alcançam essa música
  }
  return { faixas: passaram, contagens };
}
