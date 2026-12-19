/** Os filtros com nome: os fixados são botões; o resto, e a arrumação, ficam no menu. */

import { useState } from "react";
import { filtrosSalvos, excluirFiltro, fixarFiltro, salvarFiltro } from "../../estado/filtros";
import { useArmazem } from "../../estado/useArmazem";
import { escrever } from "../../navegador/expressao";
import { filtroComNome } from "../../navegador/filtros";
import { Icone } from "../Icone";
import type { EstadoDoFiltro } from "./useFiltro";

export function FiltrosSalvos({ filtro, avisar }: { filtro: EstadoDoFiltro; avisar: (t: string) => void }) {
  const salvos = [...useArmazem(filtrosSalvos)].sort((a, b) => a.nome.localeCompare(b.nome));
  const { dicionario, texto, setArvore } = filtro;
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState<string | null>(null);
  /** O último que foi ligado: salvar de novo já sugere o nome dele. */
  const [ultimo, setUltimo] = useState("");

  const textoDe = (expressao: string) => escrever(dicionario.ler(expressao));
  const ligado = texto ? salvos.find((f) => textoDe(f.expressao) === texto) : undefined;
  const ligar = (f: (typeof salvos)[number]) => {
    setArvore(ligado?.id === f.id ? null : dicionario.ler(f.expressao));
    setUltimo(f.nome);
    setNome(null);
  };
  const salvar = () => {
    const limpo = nome?.trim();
    if (!limpo || !texto) return;
    const trocou = filtroComNome(salvos, limpo);
    salvarFiltro(limpo, texto);
    avisar(`Filtro "${limpo}" ${trocou ? "atualizado" : "salvo"}. No chat: toca ${limpo.toLowerCase()}`);
    setUltimo(limpo);
    setNome(null);
  };

  return (
    <div className="filtros-salvos">
      {salvos.filter((f) => f.fixado).map((f) => (
        <button key={f.id} className={`chip pequeno ${ligado?.id === f.id ? "ligado" : ""}`} aria-pressed={ligado?.id === f.id} onClick={() => ligar(f)} title={f.expressao}>
          {f.nome}
        </button>
      ))}
      <button className="botao-texto" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        {aberto ? "Fechar" : `Meus filtros (${salvos.length})`}
      </button>
      {texto && !ligado && nome === null && (
        <button className="botao-texto destaque" onClick={() => setNome(ultimo)}>
          <Icone nome="salvar" tamanho={13} /> Salvar este filtro
        </button>
      )}
      {nome !== null && texto && (
        <form
          className="filtros-salvos-novo"
          onSubmit={(e) => {
            e.preventDefault();
            salvar();
          }}
        >
          <input autoFocus value={nome} maxLength={100} onChange={(e) => setNome(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setNome(null)} placeholder="Nome do filtro" aria-label="Nome do filtro" />
          <button className="botao destaque" disabled={!nome.trim()}>
            {filtroComNome(salvos, nome) ? "Trocar" : "Salvar"}
          </button>
        </form>
      )}
      {aberto && (
        <ul className="filtros-salvos-lista">
          {salvos.map((f) => (
            <li key={f.id}>
              <button className="filtros-salvos-nome" onClick={() => ligar(f)} title="Usar este filtro">
                <strong>{f.nome}</strong> <small>{f.expressao}</small>
              </button>
              <button className={`botao-texto ${f.fixado ? "destaque" : ""}`} aria-pressed={f.fixado} onClick={() => fixarFiltro(f.id, !f.fixado)}>
                {f.fixado ? "Fixado" : "Fixar"}
              </button>
              <button className="botao-icone pequeno" onClick={() => excluirFiltro(f.id)} title={`Apagar o filtro ${f.nome}`}>
                <Icone nome="x" tamanho={13} />
              </button>
            </li>
          ))}
          {!salvos.length && <li className="apagado">Monta um filtro e clica em "Salvar este filtro".</li>}
        </ul>
      )}
    </div>
  );
}
