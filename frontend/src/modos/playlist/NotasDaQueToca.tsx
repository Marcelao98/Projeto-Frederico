/** Durante a sessão: as anotações da música que está tocando, embaixo dela na fila. */

import { formatarTempo } from "../../componentes/tempo";
import type { NotasDaMusica } from "../../comum/guardados";
import type { Musica } from "../../comum/tipos";
import { videoId } from "../../comum/youtube";
import { colecoes } from "../../estado/colecoes";
import { playlists } from "../../estado/playlists";
import { useArmazem } from "../../estado/useArmazem";
import { useMotor, useProgresso } from "../../motor/contexto";
import { marcaAtual, temNotas } from "../../navegador/notas";
import "./anotacoes.css";

export function NotasDaQueToca({ musica }: { musica: Musica }) {
  const guardados = [...useArmazem(colecoes), ...useArmazem(playlists)];
  const video = videoId(musica.link);
  // A mesma música pode ter notas diferentes em duas campanhas: cada uma com o nome de onde é.
  const daMusica = guardados.filter((g) => temNotas(g.notas?.[video]));
  return (
    <>
      {daMusica.map((g) => (
        <Grupo key={g.id} nome={g.nome} notas={g.notas![video]} />
      ))}
    </>
  );
}

function Grupo({ nome, notas }: { nome: string; notas: NotasDaMusica }) {
  const motor = useMotor();
  const { posicao } = useProgresso();
  const atual = marcaAtual(notas.marcas, posicao);
  return (
    <div className="notas-da-que-toca" role="group" aria-label={`Anotações de ${nome}`}>
      <div className="rotulo">{nome}</div>
      {notas.geral && <p>{notas.geral}</p>}
      {notas.marcas.length > 0 && (
        <ol className="marcas">
          {notas.marcas.map((m) => (
            <li key={m.id} className={m === atual ? "atual" : ""}>
              <button className="marca-tempo" onClick={() => void motor.executar({ tipo: "buscar_posicao", segundos: m.inicio })} title="Ir pra este ponto">
                {formatarTempo(m.inicio)}
              </button>
              <span>{m.texto}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
