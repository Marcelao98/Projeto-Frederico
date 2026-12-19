/** Excluir com confirmação no próprio botão: o primeiro clique arma, o segundo exclui. */

import { useState } from "react";
import { Icone } from "../../componentes/Icone";

export function BotaoExcluir({ titulo = "Excluir", excluir }: { titulo?: string; excluir: () => void }) {
  const [armado, setArmado] = useState(false);
  return (
    <button
      className={`botao-icone pequeno ${armado ? "perigo" : ""}`}
      onClick={() => (armado ? excluir() : setArmado(true))}
      onBlur={() => setArmado(false)}
      title={armado ? "Clica de novo pra excluir" : titulo}
    >
      <Icone nome="lixo" tamanho={14} />
    </button>
  );
}
