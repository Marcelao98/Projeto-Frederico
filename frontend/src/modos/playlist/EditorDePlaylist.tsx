/**
 * Editar uma playlist salva sem mexer na fila: tirar, reordenar (arrastar ou
 * Alt+setas), renomear, e tocar ou pôr na fila quando estiver pronta.
 * Cada mudança grava na hora (no Freddy, se ligado).
 */

import { useState, type DragEvent, type KeyboardEvent } from "react";
import { CartaoMusica } from "../../componentes/CartaoMusica";
import { Icone } from "../../componentes/Icone";
import { anotarNaPlaylist, excluirPlaylist, moverNaPlaylist, mudarPlaylist, playlists, removerDaPlaylist, renomearPlaylist } from "../../estado/playlists";
import { videoId } from "../../comum/youtube";
import { useArmazem } from "../../estado/useArmazem";
import { useMotor } from "../../motor/contexto";
import { Anotacoes, BotaoDeNotas } from "./Anotacoes";
import { BotaoExcluir } from "./BotaoExcluir";
import { CampoNome } from "./CampoNome";
import { tocarPlaylist, porPlaylistNaFila } from "./usarPlaylist";

export function EditorDePlaylist({
  id,
  fechar,
  avisar,
  podeExcluir,
}: {
  id: string;
  fechar: () => void;
  avisar: (t: string) => void;
  podeExcluir?: boolean;
}) {
  const motor = useMotor();
  const playlist = useArmazem(playlists).find((p) => p.id === id);
  const [arrastado, setArrastado] = useState<number | null>(null);
  const [alvo, setAlvo] = useState<number | null>(null);
  /** O link da música com as anotações abertas. */
  const [anotando, setAnotando] = useState<string | null>(null);

  if (!playlist) {
    return (
      <div className="editor-playlist">
        <p className="vazio">Essa playlist não existe mais.</p>
        <button className="botao" onClick={fechar}>
          Voltar
        </button>
      </div>
    );
  }

  function soltar(e: DragEvent, indice: number) {
    e.preventDefault();
    if (arrastado !== null) moverNaPlaylist(id, arrastado, arrastado < indice ? indice - 1 : indice);
    setArrastado(null);
    setAlvo(null);
  }

  function teclar(e: KeyboardEvent, i: number) {
    if (!e.altKey || !playlist || e.target !== e.currentTarget) return; // escrevendo uma nota, as setas são do texto
    if (e.key === "ArrowUp" && i > 0) {
      e.preventDefault();
      moverNaPlaylist(id, i, i - 1);
    } else if (e.key === "ArrowDown" && i < playlist.musicas.length - 1) {
      e.preventDefault();
      moverNaPlaylist(id, i, i + 1);
    }
  }

  return (
    <div className="editor-playlist">
      <div className="editor-topo">
        <button className="botao-icone" onClick={fechar} title="Voltar">
          ←
        </button>
        <CampoNome
          rotulo={playlist.tipo === "album" ? "Álbum" : "Playlist"}
          nome={playlist.nome}
          renomear={(n) => renomearPlaylist(id, n)}
          avisar={avisar}
        />
        <label className="marcar" title="Álbuns aparecem separados nas Coleções">
          <input
            type="checkbox"
            checked={playlist.tipo === "album"}
            onChange={(e) => mudarPlaylist(id, () => ({ tipo: e.target.checked ? "album" : "playlist" }))}
          />
          Álbum
        </label>
        {podeExcluir && (
          <BotaoExcluir
            excluir={() => {
              excluirPlaylist(id);
              avisar(`"${playlist.nome}" excluída`);
            }}
          />
        )}
      </div>

      <div className="fila-acoes">
        <button className="botao destaque" disabled={!playlist.musicas.length} onClick={() => void tocarPlaylist(motor, playlist, avisar)}>
          <Icone nome="tocar" tamanho={14} /> Tocar
        </button>
        <button className="botao" disabled={!playlist.musicas.length} onClick={() => void porPlaylistNaFila(motor, playlist, avisar)}>
          <Icone nome="mais" tamanho={15} /> Pôr na fila
        </button>
        <span className="contagem-grande">
          {playlist.musicas.length} música{playlist.musicas.length === 1 ? "" : "s"}
        </span>
      </div>

      <ol className="lista-fila" onDragLeave={() => setAlvo(null)}>
        {playlist.musicas.map((m, i) => (
          <li
            key={`${m.link}-${i}`}
            draggable={anotando !== m.link}
            tabIndex={0}
            className={`${arrastado === i ? "arrastando" : ""} ${alvo === i ? "alvo" : ""}`}
            onDragStart={(e) => {
              setArrastado(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setAlvo(i);
            }}
            onDrop={(e) => soltar(e, i)}
            onDragEnd={() => {
              setArrastado(null);
              setAlvo(null);
            }}
            onKeyDown={(e) => teclar(e, i)}
            aria-label={`${i + 1}. ${m.titulo}. Alt+setas pra mover.`}
          >
            <span className="alca" aria-hidden="true">
              <Icone nome="arrastar" tamanho={14} />
            </span>
            <span className="numero">{i + 1}</span>
            <CartaoMusica
              musica={m}
              compacto
              menu={{ extras: [{ nome: "Tirar da playlist", icone: "x", fazer: () => removerDaPlaylist(id, i) }] }}
              acoes={
                <>
                  <BotaoDeNotas
                    notas={playlist.notas?.[videoId(m.link)]}
                    aberto={anotando === m.link}
                    clicar={() => setAnotando(anotando === m.link ? null : m.link)}
                  />
                  <button
                    className="botao-icone pequeno"
                    onClick={() => void motor.executar({ tipo: "adicionar", musicas: [m], onde: "agora" })}
                    title="Tocar agora"
                  >
                    <Icone nome="tocar" tamanho={14} />
                  </button>
                  <button className="botao-icone pequeno" onClick={() => removerDaPlaylist(id, i)} title="Tirar da playlist">
                    <Icone nome="x" tamanho={14} />
                  </button>
                </>
              }
            />
            {anotando === m.link && (
              <Anotacoes
                musica={m}
                notas={playlist.notas?.[videoId(m.link)]}
                mudar={(mudanca) => anotarNaPlaylist(id, m, mudanca)}
                avisar={avisar}
              />
            )}
          </li>
        ))}
        {playlist.musicas.length > 0 && (
          <li
            className={`fim-da-fila ${alvo === playlist.musicas.length ? "alvo" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setAlvo(playlist.musicas.length);
            }}
            onDrop={(e) => soltar(e, playlist.musicas.length)}
          >
            fim da playlist
          </li>
        )}
        {!playlist.musicas.length && (
          <li className="vazio">Vazia. Põe músicas pelo botão da pasta, na tela Playlist.</li>
        )}
      </ol>
    </div>
  );
}
