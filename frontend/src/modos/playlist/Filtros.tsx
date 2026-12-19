/**
 * Os filtros da tela de músicas: o que está acontecendo na cena, e (em "Mais
 * filtros") clima, lugar, energia, canto e de onde é. No modo Livre, as
 * primeiras perguntas são o gênero e a ocasião. As contas: navegador/filtro.ts.
 */

import { useState } from "react";
import { freddy } from "../../api/freddy";
import { Icone } from "../../componentes/Icone";
import { normalizar } from "../../comum/texto";
import { mesaAtual } from "../../estado/mesa";
import { useArmazem } from "../../estado/useArmazem";
import {
  CENAS,
  ENERGIAS,
  FILTRO_VAZIO,
  GRUPOS,
  alternarOpcao,
  temFiltro,
  type Filtro,
  type Grupo,
  type ResultadoDoFiltro,
} from "../../navegador/filtro";
import "./filtros.css";

const ORIGENS_MOSTRADAS = 10;
const NOMES_FIXOS: Record<string, string> = Object.fromEntries([...CENAS, ...ENERGIAS]);
type Opcoes = (readonly [id: string, nome: string])[];

export function Filtros({
  filtro,
  mudar,
  contagens,
  nomes,
}: {
  filtro: Filtro;
  mudar: (novo: Filtro) => void;
  contagens: ResultadoDoFiltro["contagens"];
  nomes: Record<string, string>;
}) {
  const api = useArmazem(freddy);
  const mesa = useArmazem(mesaAtual);
  const naMesa = mesa.modo === "mesa";
  const [aberto, setAberto] = useState(false);

  const nomeDe = (grupo: Grupo, id: string) => (grupo === "origens" ? id : (NOMES_FIXOS[id] ?? nomes[id] ?? id));
  /** As opções que existem no que está na tela, da mais usada pra menos (a ligada nunca some). */
  const presentes = (grupo: Grupo): Opcoes =>
    [...new Set([...contagens[grupo].keys(), ...filtro[grupo]])]
      .sort((a, b) => (contagens[grupo].get(b) ?? 0) - (contagens[grupo].get(a) ?? 0))
      .map((id) => [id, nomeDe(grupo, id)] as const);
  const opcoes = (grupo: Grupo, titulo: string, lista: Opcoes) => (
    <Opcoes
      titulo={titulo}
      lista={lista}
      ligadas={filtro[grupo]}
      contagens={contagens[grupo]}
      clicar={(id) => mudar(alternarOpcao(filtro, grupo, id))}
    />
  );

  const ligadas = GRUPOS.flatMap((grupo) => filtro[grupo].map((id) => ({ grupo, id })));
  return (
    <div className="filtros">
      {temFiltro(filtro) && (
        <div className="filtros-ligados" role="group" aria-label="Filtros ligados">
          {ligadas.map(({ grupo, id }) => (
            <button key={`${grupo}-${id}`} className="chip pequeno ligado" onClick={() => mudar(alternarOpcao(filtro, grupo, id))} title="Tirar este filtro">
              {nomeDe(grupo, id)} <Icone nome="x" tamanho={12} />
            </button>
          ))}
          {filtro.semCanto && (
            <button className="chip pequeno ligado" onClick={() => mudar({ ...filtro, semCanto: false })} title="Tirar este filtro">
              Sem canto <Icone nome="x" tamanho={12} />
            </button>
          )}
          <button className="botao-texto" onClick={() => mudar(FILTRO_VAZIO)}>
            Limpar tudo
          </button>
        </div>
      )}

      {naMesa ? (
        opcoes("cenas", "O que está acontecendo?", [...CENAS])
      ) : (
        <>
          {opcoes("generos", "Que música?", presentes("generos"))}
          {opcoes("ocasioes", "Pra quê?", presentes("ocasioes"))}
        </>
      )}

      <button className="botao-texto mais-filtros" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        {aberto ? "Menos filtros" : naMesa ? "Mais filtros: clima, lugar, energia, de onde" : "Mais filtros: cena, clima, lugar, energia, de onde"}
      </button>
      {aberto && (
        <div className="filtros-mais">
          {!naMesa && opcoes("cenas", "Cena de RPG", [...CENAS])}
          {opcoes("climas", "Clima", presentes("climas"))}
          {opcoes("lugares", "Lugar", presentes("lugares"))}
          {opcoes("energia", "Energia", [...ENERGIAS])}
          <DeOnde filtro={filtro} contagens={contagens.origens} mudar={mudar} />
          {naMesa ? (
            <label className="marcar" title="Coral já entra; isto libera também as músicas com letra">
              <input
                type="checkbox"
                checked={mesa.aceitaCanto}
                onChange={(e) => void api?.mudarMesa({ aceitaCanto: e.target.checked }).then((m) => mesaAtual.escrever(m)).catch(() => {})}
              />
              Aceitar música com letra cantada no modo Mesa
            </label>
          ) : (
            <label className="marcar">
              <input type="checkbox" checked={filtro.semCanto} onChange={(e) => mudar({ ...filtro, semCanto: e.target.checked })} />
              Só sem letra cantada
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function Opcoes({
  titulo,
  lista,
  ligadas,
  contagens,
  clicar,
}: {
  titulo: string;
  lista: Opcoes;
  ligadas: string[];
  contagens: Map<string, number>;
  clicar: (id: string) => void;
}) {
  if (!lista.length) return null;
  return (
    <div className="filtro-grupo" role="group" aria-label={titulo}>
      <div className="rotulo">{titulo}</div>
      <div className="filtro-opcoes">
        {lista.map(([id, nome]) => {
          const ligada = ligadas.includes(id);
          const quantas = contagens.get(id) ?? 0;
          return (
            <button
              key={id}
              className={`chip pequeno ${ligada ? "ligado" : ""}`}
              aria-pressed={ligada}
              disabled={!quantas && !ligada}
              onClick={() => clicar(id)}
            >
              {nome}
              <span className="contagem">{quantas.toLocaleString("pt-BR")}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Jogo, filme, anime ou artista: são mais de mil, então é um campo de busca. */
function DeOnde({ filtro, contagens, mudar }: { filtro: Filtro; contagens: Map<string, number>; mudar: (f: Filtro) => void }) {
  const [texto, setTexto] = useState("");
  const alvo = normalizar(texto);
  const lista: Opcoes = alvo
    ? [...contagens]
        .filter(([nome]) => normalizar(nome).includes(alvo))
        .sort((a, b) => b[1] - a[1])
        .slice(0, ORIGENS_MOSTRADAS)
        .map(([nome]) => [nome, nome] as const)
    : [];
  return (
    <div className="filtro-grupo">
      <div className="rotulo">De onde</div>
      <div className="campo-busca">
        <Icone nome="busca" tamanho={14} />
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Jogo, filme, anime ou artista" aria-label="De onde é a música" spellCheck={false} />
      </div>
      {alvo && !lista.length && <span className="apagado">Nada com esse nome nestes filtros.</span>}
      <Opcoes
        titulo=""
        lista={lista}
        ligadas={filtro.origens}
        contagens={contagens}
        clicar={(id) => {
          setTexto("");
          mudar(alternarOpcao(filtro, "origens", id));
        }}
      />
    </div>
  );
}
