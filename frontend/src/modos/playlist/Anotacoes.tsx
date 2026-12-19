/**
 * As anotações de uma música: a nota geral e as marcas de tempo. Com a música
 * tocando, "Marcar aqui" pega o tempo de agora; clicar no tempo de uma marca
 * pula pra ela. Grava sozinho.
 */

import { useEffect, useRef, useState } from "react";
import { Icone } from "../../componentes/Icone";
import { formatarTempo } from "../../componentes/tempo";
import type { Marca, NotasDaMusica } from "../../comum/guardados";
import type { Musica } from "../../comum/tipos";
import { videoId } from "../../comum/youtube";
import { useEstadoDoMotor, useMotor, useProgresso } from "../../motor/contexto";
import { novoUid } from "../../navegador/fila";
import { MAX_DA_MARCA, MAX_DA_NOTA, MAX_MARCAS, SEM_NOTAS, lerTempo, marcaAtual, porMarca, temNotas, tirarMarca } from "../../navegador/notas";
import { tocarNoPonto } from "./tocarNoPonto";
import "./anotacoes.css";

const ESPERA_PRA_GRAVAR_MS = 600;

/** O botão que abre as anotações; aceso quando a música tem alguma. */
export function BotaoDeNotas({ notas, aberto, clicar }: { notas?: NotasDaMusica; aberto: boolean; clicar: () => void }) {
  const tem = temNotas(notas);
  return (
    <button
      className={`botao-icone pequeno ${tem || aberto ? "ligado" : ""}`}
      aria-expanded={aberto}
      onClick={clicar}
      title={tem ? `Anotações (${notas!.marcas.length} marca${notas!.marcas.length === 1 ? "" : "s"})` : "Anotar"}
    >
      <Icone nome="nota" tamanho={14} />
    </button>
  );
}

export function Anotacoes({
  musica,
  notas = SEM_NOTAS,
  mudar,
  avisar,
}: {
  musica: Musica;
  notas?: NotasDaMusica;
  /** Recebe a mudança, e não o resultado: duas seguidas não se atropelam. */
  mudar: (mudanca: (atual: NotasDaMusica) => NotasDaMusica) => void;
  avisar: (t: string) => void;
}) {
  const motor = useMotor();
  const { tocando } = useEstadoDoMotor();
  const tocaEsta = tocando !== null && videoId(tocando.link) === videoId(musica.link);
  const [nova, setNova] = useState<string | null>(null);

  const marcar = (inicio: number) => {
    const marca = { id: novoUid(), inicio, texto: "" };
    mudar((n) => porMarca(n, marca));
    setNova(marca.id);
  };
  const pular = (m: Marca) =>
    void tocarNoPonto(motor, musica, m.inicio).then((ok) => !ok && avisar(`Não consegui ir pra ${formatarTempo(m.inicio)}`));

  return (
    <div className="anotacoes">
      <CampoQueGrava
        valor={notas.geral ?? ""}
        gravar={(geral) => mudar((n) => ({ ...n, geral }))}
        max={MAX_DA_NOTA}
        rotulo="Nota geral"
        dica="Nota geral (ex.: usar quando entrarem na cripta)"
        linhas={2}
      />
      <MarcasNoTempo
        marcas={notas.marcas}
        tocaEsta={tocaEsta}
        linha={(m, atual) => (
          <li key={m.id} className={atual ? "atual" : ""}>
            <TempoDaMarca marca={m} pular={() => pular(m)} mudar={(inicio) => mudar((n) => porMarca(n, { ...m, inicio }))} />
            <CampoQueGrava
              valor={m.texto}
              gravar={(texto) => mudar((n) => porMarca(n, { ...(n.marcas.find((x) => x.id === m.id) ?? m), texto }))}
              max={MAX_DA_MARCA}
              rotulo={`Marca em ${formatarTempo(m.inicio)}`}
              dica="O que acontece aqui"
              foco={nova === m.id}
            />
            <button className="botao-icone pequeno" onClick={() => mudar((n) => tirarMarca(n, m.id))} title="Apagar a marca">
              <Icone nome="x" tamanho={13} />
            </button>
          </li>
        )}
      />
      <div className="anotacoes-acoes">
        {notas.marcas.length >= MAX_MARCAS ? (
          <span className="apagado">Chegou no limite de {MAX_MARCAS} marcas.</span>
        ) : tocaEsta ? (
          <MarcarAqui marcar={marcar} />
        ) : (
          <button className="botao" onClick={() => marcar(0)} title="Com a música tocando, o botão marca o tempo de agora">
            <Icone nome="mais" tamanho={14} /> Nova marca
          </button>
        )}
      </div>
    </div>
  );
}

/** Só este pedaço acompanha o tempo (2x por segundo). */
function MarcarAqui({ marcar }: { marcar: (inicio: number) => void }) {
  const { posicao } = useProgresso();
  return (
    <button className="botao destaque" onClick={() => marcar(Math.floor(posicao))}>
      <Icone nome="mais" tamanho={14} /> Marcar aqui ({formatarTempo(posicao)})
    </button>
  );
}

function MarcasNoTempo({ marcas, tocaEsta, linha }: { marcas: Marca[]; tocaEsta: boolean; linha: (m: Marca, atual: boolean) => JSX.Element }) {
  const { posicao } = useProgresso();
  const atual = tocaEsta ? marcaAtual(marcas, posicao) : null;
  return marcas.length ? <ol className="marcas">{marcas.map((m) => linha(m, m === atual))}</ol> : null;
}

/** O tempo pula pra marca; o lápis deixa digitar outro tempo. */
function TempoDaMarca({ marca, pular, mudar }: { marca: Marca; pular: () => void; mudar: (inicio: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  if (texto === null) {
    return (
      <>
        <button className="marca-tempo" onClick={pular} title="Ir pra este ponto">
          {formatarTempo(marca.inicio)}
        </button>
        <button className="botao-icone pequeno" onClick={() => setTexto(formatarTempo(marca.inicio))} title="Mudar o tempo">
          <Icone nome="editar" tamanho={12} />
        </button>
      </>
    );
  }
  const gravar = () => {
    const inicio = lerTempo(texto);
    if (inicio !== null) mudar(inicio);
    setTexto(null);
  };
  return (
    <input
      autoFocus
      className="marca-tempo-campo"
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={gravar}
      onKeyDown={(e) => {
        if (e.key === "Enter") gravar();
        if (e.key === "Escape") setTexto(null);
      }}
      aria-label="Tempo da marca (minuto:segundo)"
    />
  );
}

/** Grava pouco depois de parar de digitar, ao sair do campo e ao fechar as anotações. */
function CampoQueGrava({
  valor,
  gravar,
  max,
  rotulo,
  dica,
  linhas,
  foco,
}: {
  valor: string;
  gravar: (v: string) => void;
  max: number;
  rotulo: string;
  dica: string;
  linhas?: number;
  foco?: boolean;
}) {
  const [texto, setTexto] = useState(valor);
  // O que foi digitado e ainda não foi gravado (null = nada).
  const pendente = useRef<string | null>(null);
  const prazo = useRef<ReturnType<typeof setTimeout>>();
  const gravarAgora = useRef(() => {});
  gravarAgora.current = () => {
    clearTimeout(prazo.current);
    if (pendente.current === null) return;
    const novo = pendente.current;
    pendente.current = null;
    gravar(novo);
  };
  useEffect(() => () => gravarAgora.current(), []);
  useEffect(() => {
    if (pendente.current === null) setTexto(valor);
  }, [valor]);

  const comum = {
    value: texto,
    maxLength: max,
    placeholder: dica,
    "aria-label": rotulo,
    onChange: (e: { target: { value: string } }) => {
      setTexto(e.target.value);
      pendente.current = e.target.value;
      clearTimeout(prazo.current);
      prazo.current = setTimeout(() => gravarAgora.current(), ESPERA_PRA_GRAVAR_MS);
    },
    onBlur: () => gravarAgora.current(),
  };
  return linhas ? (
    <textarea {...comum} rows={linhas} />
  ) : (
    <input {...comum} autoFocus={foco} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
  );
}
