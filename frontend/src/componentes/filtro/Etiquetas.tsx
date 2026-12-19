/** O filtro desenhado: cada tema é uma etiqueta, e o "e"/"ou" entre elas é um botão. */

import { alternarLigacao, alternarSem, tirar, type Caminho, type No } from "../../navegador/expressao";
import type { Dicionario } from "../../navegador/temas";
import { Icone } from "../Icone";

export function Etiquetas({ arvore, mudar, dicionario }: { arvore: No; mudar: (n: No | null) => void; dicionario: Dicionario }) {
  const desenhar = (no: No, caminho: Caminho, negado: boolean): JSX.Element => {
    const chave = caminho.join("-");
    if (no.op === "sem") return desenhar(no.filho, caminho, true);
    if (no.op === "termo") {
      const como = dicionario.comoBusca(no);
      const nome = no.campo ? `${no.campo === "de" ? "de" : no.campo}: ${no.texto}` : no.texto;
      return (
        <span key={chave} className={`etiqueta ${negado ? "sem" : ""}`}>
          <button
            className="etiqueta-nome"
            onClick={() => mudar(alternarSem(arvore, caminho))}
            title={`${negado ? "Clica pra voltar a querer" : "Clica pra não querer (sem)"}${como === "texto" && !no.campo ? ". Não é um tema: procura no nome da música" : ""}`}
          >
            {negado && <b>sem </b>}
            {como === "texto" && !no.campo ? `“${nome}”` : nome}
          </button>
          <button className="etiqueta-tirar" onClick={() => mudar(tirar(arvore, caminho))} title={`Tirar ${no.texto}`}>
            <Icone nome="x" tamanho={11} />
          </button>
        </span>
      );
    }
    const dentro = no.filhos.flatMap((f, n) => [
      ...(n
        ? [
            <button
              key={`${chave}-lig-${n}`}
              className={`ligacao ${no.op}`}
              onClick={() => mudar(alternarLigacao(arvore, caminho, n - 1))}
              title={no.op === "e" ? "Precisa ter os dois. Clica pra trocar por ou" : "Basta ter um dos dois. Clica pra trocar por e"}
            >
              {no.op}
            </button>,
          ]
        : []),
      desenhar(f, [...caminho, n], false),
    ]);
    if (!caminho.length && !negado) return <>{dentro}</>;
    return (
      <span key={chave} className={`etiqueta-grupo ${negado ? "sem" : ""}`} role="group">
        {negado && (
          <button className="etiqueta-nome" onClick={() => mudar(alternarSem(arvore, caminho))} title="Clica pra voltar a querer">
            <b>sem</b>
          </button>
        )}
        {dentro}
      </span>
    );
  };
  return desenhar(arvore, [], false);
}
