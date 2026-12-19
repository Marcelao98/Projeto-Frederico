/** Mesa ou Livre, sempre à vista: muda o que o chat, as telas e o Discord podem tocar. */

import { freddy } from "../api/freddy";
import { mesaAtual } from "../estado/mesa";
import { useArmazem } from "../estado/useArmazem";
import { EXPLICACAO_DO_MODO, NOME_DO_MODO, type Modo } from "../navegador/imersao";

export function SeletorDeModo() {
  const api = useArmazem(freddy);
  const { modo } = useArmazem(mesaAtual);
  return (
    <div className="seletor-de-modo" role="radiogroup" aria-label="O que pode tocar">
      {(["mesa", "livre"] as Modo[]).map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={m === modo}
          className={m === modo ? "ativo" : ""}
          title={`Modo ${NOME_DO_MODO[m]}: ${EXPLICACAO_DO_MODO[m]}`}
          onClick={() => void api?.mudarMesa({ modo: m }).then((e) => mesaAtual.escrever(e)).catch(() => {})}
        >
          {NOME_DO_MODO[m]}
        </button>
      ))}
    </div>
  );
}
