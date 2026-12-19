/** Modo Mesa ou Livre, como o Freddy guarda (ele avisa quando muda: outro painel ou o Discord). */

import type { Musica } from "../comum/tipos";
import { MESA_PADRAO, cabeNaMesa, type EstadoDaMesa } from "../navegador/imersao";
import { montarAcervo, type Acervo } from "./acervo";
import { criarArmazem } from "./armazem";

export const mesaAtual = criarArmazem<EstadoDaMesa>(MESA_PADRAO);

/** O acervo que as telas mostram no modo atual. `porId` acha qualquer música (a que toca pode ser de fora). */
export function acervoNoModo(acervo: Acervo, mesa: EstadoDaMesa): Acervo {
  if (mesa.modo === "livre") return acervo;
  const faixas = acervo.faixas.filter((f) => cabeNaMesa(f.id, f.ficha, mesa));
  return { ...montarAcervo(faixas, acervo.bruto, acervo.nomesDosFiltros), porId: acervo.porId };
}

/** A música cabe na mesa (sem olhar o modo)? null se ela não é do acervo. */
export function cabeHoje(musica: Musica, acervo: Acervo, mesa: EstadoDaMesa): boolean | null {
  const faixa = musica.faixaId ? acervo.porId(musica.faixaId) : undefined;
  return faixa ? cabeNaMesa(faixa.id, faixa.ficha, { ...mesa, modo: "mesa" }) : null;
}
