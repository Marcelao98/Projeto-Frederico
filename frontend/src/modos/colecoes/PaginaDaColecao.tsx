/** Uma coleção aberta: os álbuns e playlists dela, e as músicas soltas. Cada mudança grava na hora. */

import { useState } from "react";
import { CartaoMusica } from "../../componentes/CartaoMusica";
import { Icone } from "../../componentes/Icone";
import { musicasDaColecao } from "../../comum/guardados";
import { videoId } from "../../comum/youtube";
import { anotarNaColecao, colecoes, excluirColecao, mudarColecao, porPlaylistNaColecao, renomearColecao } from "../../estado/colecoes";
import { playlists } from "../../estado/playlists";
import { useArmazem } from "../../estado/useArmazem";
import { useMotor } from "../../motor/contexto";
import { Anotacoes, BotaoDeNotas } from "../playlist/Anotacoes";
import { BotaoExcluir } from "../playlist/BotaoExcluir";
import { CampoNome } from "../playlist/CampoNome";
import { porPlaylistNaFila, tocarPlaylist } from "../playlist/usarPlaylist";
import type { Aberto } from "./ModoColecoes";

const plural = (n: number) => `${n} música${n === 1 ? "" : "s"}`;

export function PaginaDaColecao({ id, abrir, avisar }: { id: string; abrir: (a: Aberto) => void; avisar: (t: string) => void }) {
  const motor = useMotor();
  const listas = useArmazem(playlists);
  const colecao = useArmazem(colecoes).find((c) => c.id === id);
  const [escolhendo, setEscolhendo] = useState(false);
  const [anotando, setAnotando] = useState<string | null>(null);
  if (!colecao) return null;

  const dentro = colecao.playlists.flatMap((p) => listas.find((l) => l.id === p) ?? []);
  const fora = listas.filter((l) => !colecao.playlists.includes(l.id));
  const tudo = { nome: colecao.nome, musicas: musicasDaColecao(colecao, listas) };

  return (
    <div className="editor-playlist">
      <div className="editor-topo">
        <button className="botao-icone" onClick={() => abrir(null)} title="Fechar">
          ←
        </button>
        <CampoNome rotulo="Coleção" nome={colecao.nome} renomear={(n) => renomearColecao(id, n)} avisar={avisar} />
        <BotaoExcluir
          titulo="Excluir a coleção (os álbuns e playlists continuam salvos)"
          excluir={() => {
            excluirColecao(id);
            avisar(`Coleção "${colecao.nome}" excluída. Os álbuns e playlists continuam salvos.`);
          }}
        />
      </div>

      <div className="fila-acoes">
        <button className="botao destaque" disabled={!tudo.musicas.length} onClick={() => void tocarPlaylist(motor, tudo, avisar)}>
          <Icone nome="tocar" tamanho={14} /> Tocar tudo
        </button>
        <button className="botao" disabled={!tudo.musicas.length} onClick={() => void porPlaylistNaFila(motor, tudo, avisar)}>
          <Icone nome="mais" tamanho={15} /> Pôr na fila
        </button>
        <span className="contagem-grande">{plural(tudo.musicas.length)}</span>
      </div>

      <div role="group" aria-label="Álbuns e playlists da coleção">
        <div className="rotulo">Álbuns e playlists</div>
        <ul className="colecao-listas">
          {dentro.map((p) => (
            <li key={p.id} className="salva">
              <Icone nome="lista" tamanho={16} />
              <div className="salva-textos clicavel" onClick={() => abrir({ tipo: "lista", id: p.id })} title="Abrir">
                <div className="salva-nome">{p.nome}</div>
                <div className="cartao-sub">
                  {p.tipo === "album" ? "Álbum" : "Playlist"} · {plural(p.musicas.length)}
                </div>
              </div>
              <button className="botao-icone pequeno" onClick={() => abrir({ tipo: "lista", id: p.id })} title="Abrir">
                <Icone nome="editar" tamanho={14} />
              </button>
              <button className="botao-icone pequeno" onClick={() => void tocarPlaylist(motor, p, avisar)} title="Tocar (troca a fila)">
                <Icone nome="tocar" tamanho={14} />
              </button>
              <button className="botao-icone pequeno" onClick={() => void porPlaylistNaFila(motor, p, avisar)} title="Pôr no fim da fila">
                <Icone nome="mais" tamanho={15} />
              </button>
              <button
                className="botao-icone pequeno"
                onClick={() => mudarColecao(id, (c) => ({ playlists: c.playlists.filter((x) => x !== p.id) }))}
                title="Tirar da coleção (continua salva)"
              >
                <Icone nome="x" tamanho={14} />
              </button>
            </li>
          ))}
        </ul>
        {fora.length > 0 && (
          <button className="botao" aria-expanded={escolhendo} onClick={() => setEscolhendo(!escolhendo)}>
            <Icone nome="mais" tamanho={15} /> Pôr álbum ou playlist
          </button>
        )}
        {escolhendo && (
          <div className="filtro-opcoes colecao-escolher">
            {fora.map((p) => (
              <button key={p.id} className="chip pequeno" onClick={() => porPlaylistNaColecao(id, p.id)}>
                {p.nome} <span className="contagem">{p.musicas.length}</span>
              </button>
            ))}
          </div>
        )}
        {!dentro.length && !fora.length && <p className="apagado">Cria um álbum ou uma playlist primeiro.</p>}
      </div>

      <div role="group" aria-label="Músicas soltas">
        <div className="rotulo">Músicas soltas</div>
        {!colecao.musicas.length && <p className="apagado">Na tela Playlist, o botão da pasta (ou marcar várias) manda música pra cá.</p>}
        <ol className="lista-fila">
          {colecao.musicas.map((m, i) => {
            const tirar = () => mudarColecao(id, (c) => ({ musicas: c.musicas.filter((_, n) => n !== i) }));
            return (
              <li key={m.link}>
                <span className="numero">{i + 1}</span>
                <CartaoMusica
                  musica={m}
                  compacto
                  menu={{ extras: [{ nome: "Tirar da coleção", icone: "x", fazer: tirar }] }}
                  acoes={
                    <>
                      <BotaoDeNotas
                        notas={colecao.notas?.[videoId(m.link)]}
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
                      <button className="botao-icone pequeno" onClick={tirar} title="Tirar da coleção">
                        <Icone nome="x" tamanho={14} />
                      </button>
                    </>
                  }
                />
                {anotando === m.link && (
                  <Anotacoes
                    musica={m}
                    notas={colecao.notas?.[videoId(m.link)]}
                    mudar={(mudanca) => anotarNaColecao(id, m, mudanca)}
                    avisar={avisar}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
