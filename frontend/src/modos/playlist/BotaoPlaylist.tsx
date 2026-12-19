/**
 * O botão da pasta: põe a faixa (ou todas as marcadas) numa playlist salva, ou
 * numa nova, sem tocar nada. Pra preparar a sessão com calma.
 */

import { useRef, useState } from "react";
import { Icone } from "../../componentes/Icone";
import { colecoes } from "../../estado/colecoes";
import { guardarEmNova, guardarNaColecao, guardarNaPlaylist } from "../../estado/guardarMusicas";
import { playlists } from "../../estado/playlists";
import { useArmazem } from "../../estado/useArmazem";
import type { Musica } from "../../comum/tipos";

export function BotaoPlaylist({
  musicas,
  rotulo,
  desligado,
  avisar,
  editando,
  editar,
}: {
  musicas: Musica[];
  /** Com texto vira um botão comum (a barra das marcadas). */
  rotulo?: string;
  desligado?: boolean;
  avisar: (t: string) => void;
  editando: string | null;
  editar: (id: string) => void;
}) {
  const salvas = useArmazem(playlists);
  const pastas = useArmazem(colecoes);
  const [aberto, setAberto] = useState<{ x: number; y: number } | null>(null);
  const [nova, setNova] = useState("");
  const botao = useRef<HTMLButtonElement>(null);

  function abrir() {
    if (aberto) return setAberto(null);
    const r = botao.current?.getBoundingClientRect();
    if (!r) return;
    // Fixo na tela: a lista do acervo rola e cortaria um menu preso nela.
    const altura = Math.min(320, 56 + (salvas.length + pastas.length + (pastas.length ? 1 : 0)) * 34);
    const y = r.bottom + altura > window.innerHeight ? Math.max(8, r.top - altura - 4) : r.bottom + 4;
    setAberto({ x: Math.max(8, r.right - 260), y });
  }

  function por(id: string) {
    avisar(guardarNaPlaylist(id, musicas));
    setAberto(null);
  }

  function criar() {
    const r = guardarEmNova(nova, musicas);
    if (!r) return;
    avisar(r.frase);
    setNova("");
    setAberto(null);
    editar(r.id);
  }

  // Com uma playlist aberta no editor, a ordem é ela primeiro.
  const ordem = editando ? [...salvas.filter((p) => p.id === editando), ...salvas.filter((p) => p.id !== editando)] : salvas;

  return (
    <>
      <button
        ref={botao}
        className={`${rotulo ? "botao" : "botao-icone pequeno"} ${aberto ? "ligado" : ""}`}
        onClick={abrir}
        disabled={desligado}
        title="Pôr numa playlist ou coleção"
        aria-haspopup="menu"
        aria-expanded={aberto !== null}
      >
        <Icone nome="pasta" tamanho={15} /> {rotulo}
      </button>
      {aberto && (
        <>
          <div className="menu-fundo" onClick={() => setAberto(null)} />
          <div
            className="menu-playlist"
            role="menu"
            style={{ left: aberto.x, top: aberto.y }}
            onKeyDown={(e) => e.key === "Escape" && setAberto(null)}
          >
            <div className="menu-titulo">Pôr em…</div>
            {ordem.map((p) => (
              <button key={p.id} role="menuitem" className="menu-item" onClick={() => por(p.id)}>
                <Icone nome="pasta" tamanho={14} />
                <span>{p.nome}</span>
                {p.id === editando && <span className="selo">aberta</span>}
                <span className="contagem">{p.musicas.length}</span>
              </button>
            ))}
            {pastas.length > 0 && <div className="menu-titulo">Soltas na coleção</div>}
            {pastas.map((c) => (
              <button
                key={c.id}
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  avisar(guardarNaColecao(c.id, musicas));
                  setAberto(null);
                }}
              >
                <Icone nome="pasta" tamanho={14} />
                <span>{c.nome}</span>
                <span className="contagem">{c.musicas.length}</span>
              </button>
            ))}
            <form
              className="menu-nova"
              onSubmit={(e) => {
                e.preventDefault();
                criar();
              }}
            >
              <input
                autoFocus={!salvas.length}
                value={nova}
                onChange={(e) => setNova(e.target.value)}
                placeholder="Nova playlist…"
                aria-label="Nome da nova playlist"
              />
            </form>
          </div>
        </>
      )}
    </>
  );
}
