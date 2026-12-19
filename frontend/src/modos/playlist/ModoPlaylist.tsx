/** Modo Playlist: monta a fila na mão, do acervo, e salva pra próxima sessão. */

import { useState } from "react";
import { useAviso } from "../../componentes/useAviso";
import type { Acervo } from "../../estado/acervo";
import { PainelAcervo } from "./PainelAcervo";
import { PainelFila } from "./PainelFila";
import "./playlist.css";

export function ModoPlaylist({ acervo }: { acervo: Acervo }) {
  const [editando, setEditando] = useState<string | null>(null);
  const { avisar, aviso } = useAviso();

  return (
    <section className="modo modo-playlist">
      <header className="modo-topo">
        <div>
          <h1>Playlist</h1>
          <p>Escolhe faixa por faixa, arrasta pra reordenar e salva pra próxima sessão.</p>
        </div>
      </header>
      <div className="playlist-grade">
        <PainelAcervo acervo={acervo} avisar={avisar} editando={editando} editar={setEditando} />
        <PainelFila avisar={avisar} editando={editando} editar={setEditando} />
      </div>
      {aviso}
    </section>
  );
}
