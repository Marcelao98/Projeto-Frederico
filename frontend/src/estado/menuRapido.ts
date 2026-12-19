/** O menu do botão direito: aberto ou não, e sobre qual música (ver componentes/MenuRapido.tsx). */

import type { Musica } from "../comum/tipos";
import type { NomeIcone } from "../componentes/Icone";
import { criarArmazem } from "./armazem";

/** O que o lugar do clique acrescenta: na fila, "tirar da fila"; na playlist, "tirar da playlist". */
export interface AcoesDoLugar {
  /** Troca o "Tocar agora" (na fila, toca a que já está lá em vez de pôr outra). */
  tocar?: () => void;
  extras?: { nome: string; icone: NomeIcone; fazer: () => void }[];
}

export interface MenuAberto extends AcoesDoLugar {
  musica?: Musica;
}

export const menuRapido = criarArmazem<MenuAberto | null>(null);

/** Caixa de texto e texto selecionado no chat ficam com o menu de copiar e colar do sistema. */
export function menuDoSistema(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof Element)) return false;
  if (alvo.closest("input:not([type=range]):not([type=checkbox]), textarea, [contenteditable=true]")) return true;
  return Boolean(alvo.closest(".balao-texto") && window.getSelection()?.toString());
}

/** Pro onContextMenu de uma música: abre o menu com ela (e o clique não chega no menu geral). */
export function abrirMenuDaMusica(
  e: { target: EventTarget; preventDefault(): void; stopPropagation(): void },
  musica: Musica,
  lugar: AcoesDoLugar = {},
) {
  if (menuDoSistema(e.target)) return;
  e.preventDefault();
  e.stopPropagation();
  menuRapido.escrever({ musica, ...lugar });
}
