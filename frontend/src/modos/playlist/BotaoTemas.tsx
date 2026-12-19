/** Pôr e tirar temas das músicas marcadas. Tema que não existe nasce aqui, e já vale no filtro e no chat. */

import { useMemo, useState } from "react";
import { freddy } from "../../api/freddy";
import { Icone } from "../../componentes/Icone";
import type { Faixa } from "../../comum/tipos";
import { acervoAtual, recarregarAcervo } from "../../estado/acervo";
import { useArmazem } from "../../estado/useArmazem";
import { chaveDoTema } from "../../navegador/temas";
import "./botaoTemas.css";

const SUGERIDOS = 6;

export function BotaoTemas({ ids, avisar }: { ids: string[]; avisar: (t: string) => void }) {
  const api = useArmazem(freddy);
  const acervo = useArmazem(acervoAtual);
  const [aberto, setAberto] = useState(false);
  const [novo, setNovo] = useState("");
  const [gravando, setGravando] = useState(false);
  const faixas = useMemo(() => ids.map((id) => acervo.porId(id)).filter((f): f is Faixa => f !== undefined), [ids, acervo]);
  const usados = useMemo(() => {
    const contas = new Map<string, { nome: string; quantas: number }>();
    for (const f of faixas) for (const t of f.temas) contas.set(chaveDoTema(t), { nome: t, quantas: (contas.get(chaveDoTema(t))?.quantas ?? 0) + 1 });
    return [...contas.values()].sort((a, b) => b.quantas - a.quantas || a.nome.localeCompare(b.nome));
  }, [faixas]);
  const sugeridos = novo.trim() ? acervo.dicionario.procurar(novo, { maximo: SUGERIDOS }).filter((t) => t.grupo !== "de" && t.grupo !== "tipo") : [];

  async function mudar(por: string[], tirar: string[]) {
    if (!api || gravando) return;
    setGravando(true);
    try {
      const { mudaram } = await api.mudarTemas(ids, por, tirar);
      await recarregarAcervo(api);
      const quantas = `${mudaram} música${mudaram === 1 ? "" : "s"}`;
      avisar(por.length ? `"${por[0]}" em ${quantas}` : `"${tirar[0]}" saiu de ${quantas}`);
      setNovo("");
    } catch (e) {
      avisar(`Não consegui guardar (${e instanceof Error ? e.message : e})`);
    } finally {
      setGravando(false);
    }
  }

  return (
    <>
      <button className={`botao ${aberto ? "ligado" : ""}`} aria-expanded={aberto} onClick={() => setAberto(!aberto)} disabled={!api}>
        <Icone nome="editar" tamanho={14} /> Temas
      </button>
      {aberto && (
        <div className="temas-das-marcadas" role="group" aria-label="Temas das marcadas">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (novo.trim()) void mudar([novo.trim()], []);
            }}
          >
            <input autoFocus value={novo} maxLength={60} onChange={(e) => setNovo(e.target.value)} placeholder="Tema novo ou que já existe" aria-label="Tema pra pôr" spellCheck={false} />
            <button className="botao destaque" disabled={!novo.trim() || gravando}>
              Pôr em {ids.length.toLocaleString("pt-BR")}
            </button>
          </form>
          {sugeridos.length > 0 && (
            <div className="temas-linha">
              {sugeridos.map((t) => (
                <button key={t.chave} className="chip pequeno" disabled={gravando} onClick={() => void mudar([t.nome], [])}>
                  {t.nome}
                </button>
              ))}
            </div>
          )}
          <div className="temas-linha temas-usados">
            {usados.map((t) => (
              <span key={t.nome} className="etiqueta">
                <span className="etiqueta-nome">
                  {t.nome.replace(/^rpg: /, "")} <small>{t.quantas}</small>
                </span>
                <button className="etiqueta-tirar" disabled={gravando} onClick={() => void mudar([], [t.nome])} title={`Tirar ${t.nome} das marcadas`}>
                  <Icone nome="x" tamanho={11} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
