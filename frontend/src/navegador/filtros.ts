/** Os filtros salvos do mestre: um nome e uma expressão. Os que vêm de fábrica são iguais aos dele: dá pra mudar e apagar. */

import { normalizar } from "../comum/texto";

export interface FiltroSalvo {
  id: string;
  nome: string;
  expressao: string;
  /** Aparece como botão na tela de músicas. */
  fixado: boolean;
  atualizadaEm: number;
}

const FABRICA: [nome: string, expressao: string, fixado?: true][] = [
  ["Combate", "combate", true], ["Chefe", "chefe", true], ["Taverna", "taverna", true], ["Viagem", "viagem", true],
  ["Masmorra", "masmorra", true], ["Terror", "terror", true], ["Perseguição", "perseguição"], ["Cidade", "cidade"],
  ["Exploração", "exploração"], ["Mistério", "mistério"], ["Ritual", '"ritual e magia"'], ["Corte", "corte"], ["Vilão", "vilão"],
  ["Cena triste", '"cena triste"'], ["Humor", '"cena cômica"'], ["Descanso", "descanso"], ["Abertura", '"abertura da sessão"'],
  ["Final", '"clímax e final"'], ["Combate sem coral", "(combate ou chefe) sem coral"], ["Calma pra ler mapa", "(exploração ou descanso) e calmo sem tenso"],
];

export const filtrosDeFabrica = (): FiltroSalvo[] =>
  FABRICA.map(([nome, expressao, fixado], n) => ({ id: `fabrica-${n + 1}`, nome, expressao, fixado: fixado ?? false, atualizadaEm: 0 }));

export const filtroComNome = (filtros: FiltroSalvo[], nome: string) => filtros.find((f) => normalizar(f.nome) === normalizar(nome));
