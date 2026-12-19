/** O nome de uma playlist, álbum ou coleção aberta: clica, muda, Enter ou sair do campo grava, Esc desfaz. */

import { useEffect, useState } from "react";

export function CampoNome({
  rotulo,
  nome,
  renomear,
  avisar,
}: {
  rotulo: string;
  nome: string;
  /** Devolve o motivo se não deu. */
  renomear: (novo: string) => string | null;
  avisar: (t: string) => void;
}) {
  const [texto, setTexto] = useState(nome);
  useEffect(() => setTexto(nome), [nome]);

  function gravar() {
    if (texto.trim() === nome) return;
    const erro = renomear(texto);
    if (erro) {
      avisar(`Não renomeei: ${erro}`);
      setTexto(nome);
    } else avisar(`Agora se chama "${texto.trim()}"`);
  }

  return (
    <div className="editor-nome">
      <span className="rotulo">{rotulo}</span>
      <input
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={gravar}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setTexto(nome);
        }}
        aria-label={`Nome: ${rotulo.toLowerCase()}`}
      />
    </div>
  );
}
