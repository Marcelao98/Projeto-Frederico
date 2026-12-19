/** As músicas pra montar a fila: busca e filtros (Filtros.tsx), no modo Mesa ou Livre. */

import { useMemo, useRef, useState, type ReactNode } from "react";
import { FILTRO_VAZIO, aplicarFiltro, temFiltro } from "../../navegador/filtro";
import { JanelaLinks } from "./JanelaLinks";
import { Filtros } from "./Filtros";
import { clicarNaCaixinha, marcar, type Marcadas } from "./marcadas";
import { BotaoPlaylist } from "./BotaoPlaylist";
import { CartaoMusica } from "../../componentes/CartaoMusica";
import { Icone } from "../../componentes/Icone";
import { rotuloCategoria, type Acervo } from "../../estado/acervo";
import { mesaAtual } from "../../estado/mesa";
import { useArmazem } from "../../estado/useArmazem";
import { useEstadoDoMotor, useMotor } from "../../motor/contexto";
import { MAX_FILA, type Onde } from "../../motor/tipos";
import { MAX_RESULTADOS_DA_BUSCA, sortear } from "../../navegador/busca";
import { musicaDaFaixa, type Faixa, type Musica } from "../../comum/tipos";
import { extrairLinkYoutube, pareceLote } from "../../comum/youtube";

const PAGINA = 80;

export function PainelAcervo({
  acervo,
  avisar,
  editando,
  editar,
}: {
  acervo: Acervo;
  avisar: (texto: string) => void;
  editando: string | null;
  editar: (id: string) => void;
}) {
  const motor = useMotor();
  const { tocando } = useEstadoDoMotor();
  const [busca, setBusca] = useState("");
  const { modo } = useArmazem(mesaAtual);
  const [escolhido, setFiltro] = useState(FILTRO_VAZIO);
  // Gênero e ocasião só existem no modo Livre: na Mesa eles deixariam a lista vazia.
  const filtro = useMemo(() => (modo === "mesa" ? { ...escolhido, generos: [], ocasioes: [] } : escolhido), [modo, escolhido]);
  const [limite, setLimite] = useState(PAGINA);
  // As marcadas ficam ao trocar de filtro: dá pra juntar de vários lugares antes de mandar.
  const [marcadas, setMarcadas] = useState<Marcadas<Faixa>>(new Map());
  const ultima = useRef<string | null>(null);
  /** O texto da janela de colar links (null = fechada). */
  const [colando, setColando] = useState<string | null>(null);

  const link = extrairLinkYoutube(busca);
  const achadas = useMemo(() => (busca.trim() && !link ? acervo.buscar(busca) : acervo.faixas), [acervo, busca, link]);
  const { faixas: resultado, contagens } = useMemo(() => aplicarFiltro(achadas, filtro), [achadas, filtro]);

  const filtrando = Boolean(busca.trim()) || temFiltro(filtro);

  const escolhidas = [...marcadas.values()].map(musicaDaFaixa);
  const todasMarcadas = resultado.length > 0 && resultado.every((f) => marcadas.has(f.id));

  function clicarCaixinha(id: string, shift: boolean) {
    setMarcadas(clicarNaCaixinha(marcadas, resultado, id, { shift, ultima: ultima.current }));
    ultima.current = id;
  }

  async function porMarcadas() {
    if (await por(escolhidas, "fim")) setMarcadas(new Map());
  }

  /** Devolve se entraram todas (a tela já avisou o que aconteceu). */
  async function por(musicas: Musica[], onde: Onde): Promise<boolean> {
    const r = await motor.executar({ tipo: "adicionar", musicas, onde });
    if (!r.entraram) avisar(`A fila está cheia (${MAX_FILA}). Tira alguma ou limpa a fila.`);
    else if (r.entraram < musicas.length) avisar(`Entraram ${r.entraram} de ${musicas.length}: a fila encheu.`);
    else if (musicas.length > 1) avisar(`${r.entraram} músicas na fila`);
    else if (onde === "proxima") avisar(`${musicas[0].titulo} toca a seguir`);
    else if (!r.comecou) avisar(`${musicas[0].titulo} na fila (posição ${r.posicao})`);
    return r.entraram === musicas.length;
  }

  function limparFiltros() {
    setBusca("");
    setFiltro(FILTRO_VAZIO);
    setLimite(PAGINA);
  }

  return (
    <section className="painel painel-acervo" aria-label="Acervo">
      <header className="painel-topo">
        <h2>Acervo</h2>
        <span className="contagem-grande">
          {resultado.length} de {acervo.faixas.length}
        </span>
      </header>

      <div className="campo-busca-linha">
        <div className="campo-busca">
          <Icone nome="busca" tamanho={16} />
          <input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setLimite(PAGINA);
            }}
            onPaste={(e) => {
              const colado = e.clipboardData.getData("text");
              if (!pareceLote(colado)) return; // um link só continua aqui mesmo
              e.preventDefault();
              setColando(colado);
            }}
            placeholder='Busca ("chefe sem elden ring") ou cola um link'
            aria-label="Buscar no acervo"
            spellCheck={false}
          />
          {busca && (
            <button className="botao-icone pequeno" onClick={() => setBusca("")} title="Limpar busca">
              <Icone nome="x" tamanho={14} />
            </button>
          )}
        </div>
        <button className="botao" onClick={() => setColando("")} title="Vários links, ou uma playlist do YouTube">
          <Icone nome="mais" tamanho={15} /> Colar links
        </button>
      </div>
      {colando !== null && (
        <JanelaLinks textoInicial={colando} fechar={() => setColando(null)} porNaFila={(m) => por(m, "fim")} avisar={avisar} editar={editar} />
      )}

      <Filtros
        filtro={filtro}
        contagens={contagens}
        nomes={acervo.nomesDosFiltros}
        mudar={(novo) => {
          setFiltro(novo);
          setLimite(PAGINA);
        }}
      />

      <div className="acervo-acoes">
        <label className="marcar" title="Só as que o filtro mostra. Shift na caixinha marca o intervalo.">
          <input
            type="checkbox"
            checked={todasMarcadas}
            disabled={!resultado.length}
            onChange={() => setMarcadas(marcar(marcadas, resultado, !todasMarcadas))}
          />
          Marcar todas ({resultado.length.toLocaleString("pt-BR")})
        </label>
        {filtrando && (
          <button className="botao-texto" onClick={limparFiltros}>
            Limpar busca e filtros
          </button>
        )}
        <div className="grupo-botoes">
          <button
            className="botao"
            disabled={!resultado.length}
            onClick={() => void por(sortear(resultado, MAX_RESULTADOS_DA_BUSCA).map(musicaDaFaixa), "fim")}
            title="Sorteia até 15 das que aparecem e põe na fila"
          >
            <Icone nome="embaralhar" tamanho={15} /> Sortear 15
          </button>
        </div>
      </div>

      {marcadas.size > 0 && (
        <div className="barra-marcadas" role="group" aria-label="Músicas marcadas">
          <strong>
            {marcadas.size.toLocaleString("pt-BR")} marcada{marcadas.size === 1 ? "" : "s"}
          </strong>
          <button className="botao destaque" onClick={() => void porMarcadas()}>
            <Icone nome="mais" tamanho={15} /> Pôr na fila
          </button>
          <BotaoPlaylist musicas={escolhidas} rotulo="Guardar numa playlist" avisar={avisar} editando={editando} editar={editar} />
          <button className="botao-texto" onClick={() => setMarcadas(new Map())}>
            Desmarcar
          </button>
        </div>
      )}

      <ul className="lista-acervo">
        {link && (
          <li>
            <CartaoMusica
              musica={{ titulo: "Link colado", link }}
              detalhe={link}
              acoes={<AcoesDeMusica por={(onde) => void por([{ titulo: "Link do YouTube", link }], onde)} />}
            />
          </li>
        )}
        {resultado.slice(0, limite).map((f) => (
          <li key={f.id} className={marcadas.has(f.id) ? "marcada" : ""}>
            <input
              type="checkbox"
              className="caixinha"
              checked={marcadas.has(f.id)}
              onChange={(e) => clicarCaixinha(f.id, (e.nativeEvent as MouseEvent).shiftKey)}
              aria-label={`Marcar ${f.nome}`}
            />
            <CartaoMusica
              musica={musicaDaFaixa(f)}
              ativo={tocando?.faixaId === f.id}
              detalhe={<Detalhe faixa={f} />}
              acoes={
                <AcoesDeMusica por={(onde) => void por([musicaDaFaixa(f)], onde)}>
                  <BotaoPlaylist musicas={[musicaDaFaixa(f)]} avisar={avisar} editando={editando} editar={editar} />
                </AcoesDeMusica>
              }
            />
          </li>
        ))}
        {!resultado.length && !link && (
          <li className="vazio">Nada com esses filtros. Tenta tirar um clima ou trocar a busca.</li>
        )}
      </ul>
      {resultado.length > limite && (
        <button className="botao mostrar-mais" onClick={() => setLimite(limite + PAGINA)}>
          Mostrar mais ({resultado.length - limite})
        </button>
      )}
    </section>
  );
}

function Detalhe({ faixa }: { faixa: Faixa }) {
  const cats = faixa.categorias ?? [];
  return (
    <>
      {faixa.origem.nome}
      {cats.length > 0 && (
        <span className="mini-tags">
          {cats.slice(0, 3).map((c) => (
            <span key={c} className="mini-tag">
              {rotuloCategoria(c)}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

function AcoesDeMusica({ por, children }: { por: (onde: Onde) => void; children?: ReactNode }) {
  return (
    <>
      {children}
      <button className="botao-icone pequeno" onClick={() => por("agora")} title="Tocar agora">
        <Icone nome="tocar" tamanho={14} />
      </button>
      <button className="botao-icone pequeno" onClick={() => por("proxima")} title="Tocar a seguir">
        <Icone nome="aSeguir" tamanho={15} />
      </button>
      <button className="botao-icone pequeno destaque" onClick={() => por("fim")} title="Pôr no fim da fila">
        <Icone nome="mais" tamanho={16} />
      </button>
    </>
  );
}

