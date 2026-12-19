/** A regra do modo Mesa: um filtro como os outros, em cima de todas as músicas. */

import { useEffect, useState } from "react";
import { freddy } from "../../api/freddy";
import { acervoAtual } from "../../estado/acervo";
import { mesaAtual } from "../../estado/mesa";
import { useArmazem } from "../../estado/useArmazem";
import { REGRA_DE_FABRICA } from "../../navegador/imersao";
import { Icone } from "../Icone";
import { CampoFiltro } from "./CampoFiltro";
import { useFiltro } from "./useFiltro";

export function JanelaRegra({ fechar }: { fechar: () => void }) {
  const api = useArmazem(freddy);
  const acervo = useArmazem(acervoAtual);
  const mesa = useArmazem(mesaAtual);
  const filtro = useFiltro(acervo.dicionario, acervo.faixas, mesa.regra);
  const [erro, setErro] = useState("");
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [fechar]);

  const salvar = async () => {
    try {
      mesaAtual.escrever(await api!.mudarMesa({ regra: filtro.texto }));
      fechar();
    } catch (e) {
      setErro(`Não consegui guardar (${e instanceof Error ? e.message : e})`);
    }
  };
  return (
    <div className="janela-fundo" onClick={fechar}>
      <div className="janela janela-regra" role="dialog" aria-label="O que cabe na Mesa" onClick={(e) => e.stopPropagation()}>
        <header className="janela-topo">
          <h2>O que cabe na Mesa</h2>
          <button className="botao-icone" onClick={fechar} title="Fechar (Esc)">
            <Icone nome="x" />
          </button>
        </header>
        <p className="apagado">No modo Mesa só toca o que passa neste filtro, no chat, nas telas e no Discord. O que você ensinou sempre cabe.</p>
        <CampoFiltro filtro={filtro} dica="Quais músicas cabem na sua mesa?" />
        {erro && <p className="janela-erro">{erro}</p>}
        <footer className="janela-regra-acoes">
          <strong>{filtro.fixas.length.toLocaleString("pt-BR")} músicas cabem</strong>
          <button className="botao-texto" onClick={() => filtro.setArvore(filtro.dicionario.ler(REGRA_DE_FABRICA))}>
            Voltar pra de fábrica
          </button>
          <button className="botao destaque" disabled={!api || !filtro.texto || !filtro.fixas.length} onClick={() => void salvar()}>
            Guardar
          </button>
        </footer>
      </div>
    </div>
  );
}
