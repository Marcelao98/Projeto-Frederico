/** Todos os temas que existem, por grupo, com busca: pra descobrir o que dá pra filtrar. */

import { useMemo, useState } from "react";
import { GRUPOS_DE_TEMAS, type GrupoDeTema, type Tema } from "../../navegador/temas";
import { Icone } from "../Icone";
import type { EstadoDoFiltro } from "./useFiltro";

const MOSTRADOS = 150;

export function TodosOsTemas({ filtro, por }: { filtro: EstadoDoFiltro; por: (t: Tema, como: "e" | "ou" | "sem") => void }) {
  const { dicionario, contas, arvore } = filtro;
  const [grupo, setGrupo] = useState<GrupoDeTema>("cena");
  const [busca, setBusca] = useState("");
  const tamanhos = useMemo(() => {
    const t = new Map<string, number>();
    for (const x of dicionario.temas.values()) t.set(x.grupo, (t.get(x.grupo) ?? 0) + 1);
    return t;
  }, [dicionario]);
  // Buscando, procura em todos os grupos de uma vez.
  const achados = useMemo(() => dicionario.procurar(busca, { contas, ...(busca.trim() ? {} : { grupo }) }), [dicionario, contas, busca, grupo]);

  return (
    <div className="todos-temas">
      <div className="campo-busca">
        <Icone nome="busca" tamanho={14} />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar um tema" aria-label="Procurar um tema" spellCheck={false} />
      </div>
      <div className="todos-temas-corpo">
        <div className="todos-temas-grupos" role="tablist" aria-label="Grupos de temas">
          {GRUPOS_DE_TEMAS.filter(([id]) => tamanhos.has(id)).map(([id, nome]) => (
            <button
              key={id}
              role="tab"
              aria-selected={!busca.trim() && id === grupo}
              onClick={() => {
                setGrupo(id);
                setBusca("");
              }}
            >
              {nome} <small>{tamanhos.get(id)!.toLocaleString("pt-BR")}</small>
            </button>
          ))}
        </div>
        <ul className="todos-temas-lista">
          {achados.slice(0, MOSTRADOS).map((t) => (
            <li key={t.chave} className={t.quantas ? "" : "apagado"}>
              <button className="todos-temas-nome" disabled={!t.quantas} onClick={() => por(t, "e")} title="Pôr no filtro">
                <span>{t.nome}</span>
                <small>{t.quantas.toLocaleString("pt-BR")}</small>
              </button>
              {arvore && (
                <button className="ligacao ou" onClick={() => por(t, "ou")} title={`Ou ${t.nome}, no lugar do último`}>
                  ou
                </button>
              )}
              <button className="ligacao" disabled={!t.quantas} onClick={() => por(t, "sem")} title={`Tirar as que têm ${t.nome}`}>
                sem
              </button>
            </li>
          ))}
          {achados.length > MOSTRADOS && <li className="apagado">E mais {(achados.length - MOSTRADOS).toLocaleString("pt-BR")}: digita o nome em cima.</li>}
          {!achados.length && <li className="apagado">Nenhum tema com esse nome.</li>}
        </ul>
      </div>
    </div>
  );
}
