/**
 * O filtro do Freddy: um campo só. Digita, ele sugere o tema, e cada um vira
 * uma etiqueta. Quem quiser escreve a expressão inteira, ou abre a lista de
 * todos os temas. Serve pra qualquer lista de músicas (useFiltro.ts).
 */

import { useId, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { acrescentar, escrever, tirar, type No } from "../../navegador/expressao";
import { combinaCom, juntar, parentesesAbertos, separar, textoDoTema } from "../../navegador/montarFiltro";
import { chaveDoTema, GRUPOS_DE_TEMAS, type Tema } from "../../navegador/temas";
import { Icone } from "../Icone";
import { Etiquetas } from "./Etiquetas";
import { TodosOsTemas } from "./TodosOsTemas";
import type { EstadoDoFiltro } from "./useFiltro";
import "./filtro.css";

const MAX_SUGESTOES = 8;
const NOME_DO_GRUPO = Object.fromEntries(GRUPOS_DE_TEMAS) as Record<string, string>;
const n = (q: number) => q.toLocaleString("pt-BR");

export function CampoFiltro({
  filtro,
  dica = "O que você quer ouvir? Ex.: combate, floresta, triste",
  aoColar,
  aoDigitar,
  foco,
}: {
  filtro: EstadoDoFiltro;
  dica?: string;
  aoColar?: (e: ClipboardEvent<HTMLInputElement>) => void;
  /** O texto cru, pra quem trata outra coisa no mesmo campo. Devolve true se cuidou dele (um link). */
  aoDigitar?: (texto: string) => boolean;
  foco?: boolean;
}) {
  const { dicionario, arvore, contas, fixas, setArvore, setPrevia } = filtro;
  const [texto, setTexto] = useState("");
  const [aberto, setAberto] = useState(false);
  const [escolhida, setEscolhida] = useState(0);
  const [todos, setTodos] = useState(false);
  const [escrevendo, setEscrevendo] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const idDaLista = useId();

  const opcoes = useMemo(() => verOpcoes(texto), [texto, dicionario, contas]); // eslint-disable-line react-hooks/exhaustive-deps
  const sugestoes = useMemo(() => (arvore ? combinaCom(arvore, fixas.length, contas, dicionario) : []), [arvore, fixas, contas, dicionario]);

  /** Os temas que combinam com o pedaço digitado; null = procurar o texto como está. */
  function verOpcoes(digitado: string): { cabeca: string; pedaco: string; lista: (Tema | null)[] } {
    const { cabeca, pedaco } = separar(digitado, dicionario);
    if (!pedaco.trim()) return { cabeca, pedaco, lista: [] };
    const livre = /(?:^|[\s(])ou\s+$/iu.test(cabeca); // com "ou" vale a conta de todas, não a do que sobrou
    const temas = dicionario.procurar(pedaco, { contas: livre ? undefined : contas }).filter((t) => t.quantas > 0).slice(0, MAX_SUGESTOES);
    const alvo = chaveDoTema(pedaco);
    const bate = temas[0] && (temas[0].chave.startsWith(alvo) || temas[0].chave.includes(` ${alvo}`));
    return { cabeca, pedaco, lista: bate ? [...temas, null] : [null, ...temas] };
  }
  const comEssa = (o: ReturnType<typeof verOpcoes>, i: number, cru: string) => {
    const tema = o.lista[i];
    return tema ? o.cabeca + textoDoTema(tema) : cru;
  };

  function digitar(novo: string) {
    setTexto(novo);
    setEscolhida(0);
    setAberto(true);
    if (aoDigitar?.(novo)) return setPrevia("");
    setPrevia(comEssa(verOpcoes(novo), 0, novo));
  }
  function acender(i: number) {
    setEscolhida(i);
    setPrevia(comEssa(opcoes, i, texto));
  }
  function confirmar(i = escolhida) {
    const inteiro = comEssa(opcoes, i, texto);
    if (parentesesAbertos(inteiro)) return digitar(`${inteiro} `); // ainda falta fechar: continua escrevendo
    mudar(juntar(arvore, inteiro, dicionario));
  }
  function mudar(nova: No | null) {
    setArvore(nova);
    setTexto("");
    setPrevia("");
    setAberto(false);
    if (escrevendo !== null) setEscrevendo(escrever(nova));
    campo.current?.focus();
  }

  const lista = aberto && !aoDigitar?.(texto) ? opcoes.lista : [];
  return (
    <div className="filtro">
      <div className="filtro-linha">
        <div className="filtro-campo" onClick={(e) => e.target === e.currentTarget && campo.current?.focus()}>
          <Icone nome="busca" tamanho={16} />
          {arvore && <Etiquetas arvore={arvore} mudar={mudar} dicionario={dicionario} />}
          <input
            ref={campo}
            autoFocus={foco}
            value={texto}
            onChange={(e) => digitar(e.target.value)}
            onPaste={aoColar}
            onFocus={() => setAberto(true)}
            onBlur={() => setAberto(false)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                if (!lista.length) return;
                e.preventDefault();
                acender((escolhida + (e.key === "ArrowDown" ? 1 : lista.length - 1)) % lista.length);
              } else if ((e.key === "Enter" || (e.key === "Tab" && lista[escolhida])) && texto.trim() && !aoDigitar?.(texto)) {
                e.preventDefault();
                confirmar();
              } else if (e.key === "Escape" && texto) {
                e.stopPropagation();
                digitar("");
              } else if (e.key === "Backspace" && !texto && arvore) {
                mudar(tirar(arvore, ultimoCaminho(arvore)));
              }
            }}
            placeholder={arvore ? "e… (ou, sem)" : dica}
            aria-label="Filtrar músicas"
            role="combobox"
            aria-expanded={lista.length > 0}
            aria-controls={idDaLista}
            spellCheck={false}
            autoComplete="off"
          />
          {(arvore || texto) && (
            <button className="botao-icone pequeno" onClick={() => mudar(null)} title="Limpar o filtro">
              <Icone nome="x" tamanho={14} />
            </button>
          )}
        </div>
        {lista.length > 0 && (
          <ul className="filtro-sugestoes" id={idDaLista} role="listbox" onMouseDown={(e) => e.preventDefault()}>
            {lista.map((t, i) => (
              <li
                key={t?.chave ?? " texto"}
                role="option"
                aria-selected={i === escolhida}
                className={i === escolhida ? "acesa" : ""}
                onMouseMove={() => i !== escolhida && acender(i)}
                onClick={() => confirmar(i)}
              >
                {t ? (
                  <>
                    <span>{t.nome}</span>
                    <small>{NOME_DO_GRUPO[t.grupo]}</small>
                    <small className="filtro-conta">{n(t.quantas)}</small>
                  </>
                ) : (
                  <>
                    <span>Procurar “{texto.trim()}”</span>
                    <small>no nome da música e de onde ela é</small>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="filtro-ajuda">
        {sugestoes.length > 0 && !texto && (
          <span className="filtro-combina" role="group" aria-label="Combina com">
            <span className="apagado">Combina com:</span>
            {sugestoes.map((t) => (
              <button key={t.chave} className="chip pequeno" onClick={() => mudar(acrescentar(arvore, { op: "termo", texto: t.nome }, "e"))}>
                {t.nome}
                <span className="contagem">{n(t.quantas)}</span>
              </button>
            ))}
          </span>
        )}
        <button className="botao-texto" aria-expanded={todos} onClick={() => setTodos(!todos)}>
          {todos ? "Fechar os temas" : "Ver todos os temas"}
        </button>
        <button className="botao-texto" aria-expanded={escrevendo !== null} onClick={() => setEscrevendo(escrevendo === null ? escrever(arvore) : null)}>
          {escrevendo === null ? "Escrever o filtro" : "Fechar o texto"}
        </button>
      </div>

      {escrevendo !== null && (
        <label className="filtro-texto">
          <textarea
            rows={2}
            value={escrevendo}
            onChange={(e) => {
              setEscrevendo(e.target.value);
              setArvore(dicionario.ler(e.target.value));
            }}
            placeholder="(combate ou chefe) e floresta sem coral"
            aria-label="O filtro em texto"
            spellCheck={false}
          />
          <small>
            Usa <b>e</b>, <b>ou</b>, <b>sem</b> e parênteses. Também dá: <code>de:zelda</code> (jogo, filme ou artista) e <code>nome:main</code>.
          </small>
        </label>
      )}
      {todos && <TodosOsTemas filtro={filtro} por={(t, como) => mudar(acrescentar(arvore, { op: "termo", texto: t.nome }, como))} />}
    </div>
  );
}

/** Backspace no campo vazio tira a última etiqueta, mesmo dentro de parênteses. */
function ultimoCaminho(no: No): number[] {
  if (no.op === "termo") return [];
  if (no.op === "sem") return ultimoCaminho(no.filho);
  return [no.filhos.length - 1, ...ultimoCaminho(no.filhos.at(-1)!)];
}
