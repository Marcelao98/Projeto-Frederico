/** O aviso que aparece embaixo da tela e some sozinho. */

import { useCallback, useEffect, useRef, useState } from "react";

const DURACAO_MS = 2600;

export function useAviso() {
  const [texto, setTexto] = useState<string | null>(null);
  const prazo = useRef<ReturnType<typeof setTimeout>>();
  const avisar = useCallback((novo: string) => {
    setTexto(novo);
    clearTimeout(prazo.current);
    prazo.current = setTimeout(() => setTexto(null), DURACAO_MS);
  }, []);
  useEffect(() => () => clearTimeout(prazo.current), []);
  const aviso = (
    <div className={`aviso-flutuante ${texto ? "visivel" : ""}`} role="status">
      {texto}
    </div>
  );
  return { avisar, aviso };
}
