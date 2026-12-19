/**
 * Colar vários links, ou uma playlist do YouTube: mostra o que tem (título,
 * duração, repetidas e as que não abrem) antes de pôr na fila ou guardar.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { freddy } from "../../api/freddy";
import { Icone } from "../../componentes/Icone";
import { formatarTempo } from "../../componentes/tempo";
import { musicaDaFaixa, type Musica } from "../../comum/tipos";
import { MAX_POR_LOTE, linksDoTexto, videoId, type ItemDoLote, type Lote } from "../../comum/youtube";
import { acervoAtual } from "../../estado/acervo";
import { useArmazem } from "../../estado/useArmazem";
import { BotaoPlaylist } from "./BotaoPlaylist";
import { clicarNaCaixinha, marcar, type Marcadas } from "./marcadas";
import "./janelaLinks.css";

type Linha = ItemDoLote & { id: string };

export function JanelaLinks({
  textoInicial,
  fechar,
  porNaFila,
  avisar,
  editar,
}: {
  textoInicial: string;
  fechar: () => void;
  /** Devolve se entraram todas. */
  porNaFila: (musicas: Musica[]) => Promise<boolean>;
  avisar: (t: string) => void;
  editar: (id: string) => void;
}) {
  const api = useArmazem(freddy);
  const acervo = useArmazem(acervoAtual);
  const [texto, setTexto] = useState(textoInicial);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState("");
  const [lote, setLote] = useState<Lote | null>(null);
  const [marcadas, setMarcadas] = useState<Marcadas<Linha>>(new Map());
  const ultima = useRef<string | null>(null);
  const pedido = useRef(0);

  const achados = useMemo(() => linksDoTexto(texto), [texto]);
  const temLink = achados.videos.length + achados.playlists.length > 0;
  const linhas: Linha[] = useMemo(() => (lote?.itens ?? []).map((item, i) => ({ ...item, id: String(i) })), [lote]);
  const prontas = linhas.filter((l) => l.situacao === "ok");
  const contar = (s: ItemDoLote["situacao"]) => linhas.filter((l) => l.situacao === s).length;

  // A música que já é do acervo entra como a do acervo (nome, franquia e cenas).
  const doAcervo = useMemo(() => {
    const querem = new Set(linhas.map((l) => videoId(l.link)));
    return new Map(acervo.faixas.filter((f) => querem.has(videoId(f.link))).map((f) => [videoId(f.link), f]));
  }, [acervo, linhas]);
  const musicas = [...marcadas.values()].map((l): Musica => {
    const faixa = doAcervo.get(videoId(l.link));
    const duracao = l.duracaoSegundos === null ? {} : { duracaoSegundos: l.duracaoSegundos };
    return { ...(faixa ? musicaDaFaixa(faixa) : { titulo: l.titulo, link: l.link }), ...duracao };
  });

  async function ler(oQue: string) {
    if (!api) return;
    const este = ++pedido.current;
    setLendo(true);
    setErro("");
    setLote(null);
    try {
      const novo = await api.lerLinks(oQue);
      if (este !== pedido.current) return; // a pessoa já pediu outro, ou fechou
      const itens = novo.itens.map((item, i) => ({ ...item, id: String(i) }));
      ultima.current = null;
      setLote(novo);
      setMarcadas(marcar(new Map(), itens.filter((i) => i.situacao === "ok"), true));
    } catch (e) {
      if (este === pedido.current) setErro(`Não consegui ler (${e instanceof Error && e.name !== "AbortError" ? e.message : "demorou demais"})`);
    } finally {
      if (este === pedido.current) setLendo(false);
    }
  }

  useEffect(() => {
    if (textoInicial) void ler(textoInicial);
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", aoTeclar);
    return () => {
      pedido.current++;
      window.removeEventListener("keydown", aoTeclar);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="janela-fundo" onClick={fechar}>
      <div className="janela janela-links" role="dialog" aria-label="Colar links" onClick={(e) => e.stopPropagation()}>
        <header className="janela-topo">
          <h2>Colar links do YouTube</h2>
          <button className="botao-icone" onClick={fechar} title="Fechar (Esc)">
            <Icone nome="x" />
          </button>
        </header>
        <textarea
          autoFocus
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={"Um link por linha, ou o link de uma playlist\nhttps://www.youtube.com/watch?v=…"}
          aria-label="Links"
          rows={lote ? 3 : 7}
          spellCheck={false}
        />
        <div className="janela-links-acoes">
          <span className="apagado">
            {temLink
              ? [achados.videos.length ? `${achados.videos.length} vídeo${achados.videos.length > 1 ? "s" : ""}` : "", achados.playlists.length ? `${achados.playlists.length} playlist${achados.playlists.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" e ")
              : `Até ${MAX_POR_LOTE} músicas de uma vez.`}
          </span>
          <button className="botao" disabled={!temLink || lendo || !api} onClick={() => void ler(texto)}>
            {lendo ? "Lendo…" : "Ver o que tem"}
          </button>
        </div>
        {erro && <p className="janela-erro">{erro}</p>}
        {lote && (
          <>
            <div className="janela-links-resumo" role="status">
              <label className="marcar">
                <input
                  type="checkbox"
                  disabled={!prontas.length}
                  checked={prontas.length > 0 && prontas.every((l) => marcadas.has(l.id))}
                  onChange={(e) => setMarcadas(marcar(marcadas, prontas, e.target.checked))}
                />
                {prontas.length} pronta{prontas.length === 1 ? "" : "s"}
              </label>
              {contar("repetida") > 0 && <span>{contar("repetida")} repetida{contar("repetida") > 1 ? "s" : ""}</span>}
              {contar("erro") > 0 && <span className="janela-erro">{contar("erro")} com problema</span>}
              {lote.cortadas > 0 && <span>Passou de {MAX_POR_LOTE}: ficaram as primeiras.</span>}
            </div>
            <ul className="janela-links-lista">
              {linhas.map((l) => (
                <li key={l.id} className={l.situacao}>
                  <input
                    type="checkbox"
                    className="caixinha"
                    disabled={l.situacao !== "ok"}
                    checked={marcadas.has(l.id)}
                    onChange={(e) => {
                      setMarcadas(clicarNaCaixinha(marcadas, prontas, l.id, { shift: (e.nativeEvent as MouseEvent).shiftKey, ultima: ultima.current }));
                      ultima.current = l.id;
                    }}
                    aria-label={`Marcar ${l.titulo}`}
                  />
                  <span className="janela-links-titulo" title={l.titulo}>
                    {l.titulo}
                  </span>
                  <small>
                    {l.situacao === "erro" ? l.motivo : l.situacao === "repetida" ? "repetida" : doAcervo.has(videoId(l.link)) ? "já é do acervo" : ""}
                  </small>
                  <time>{l.duracaoSegundos ? formatarTempo(l.duracaoSegundos) : ""}</time>
                </li>
              ))}
            </ul>
            <div className="janela-links-acoes">
              <BotaoPlaylist
                musicas={musicas}
                rotulo="Guardar numa playlist"
                desligado={!musicas.length}
                avisar={avisar}
                editando={null}
                editar={(id) => {
                  editar(id);
                  fechar();
                }}
              />
              <button className="botao destaque" disabled={!musicas.length} onClick={() => void porNaFila(musicas).then((todas) => todas && fechar())}>
                <Icone nome="mais" tamanho={15} /> Pôr {musicas.length} na fila
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
