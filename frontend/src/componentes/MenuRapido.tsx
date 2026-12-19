/**
 * O menu do botão direito, igual ao menu rápido do KOFstation: abre do lado da
 * tela, setas escolhem, esquerda e direita ajustam, Enter confirma, Esc ou o
 * botão direito de novo fecham. Numa música, as ações dela vêm primeiro.
 */

import { useEffect, useRef, useState } from "react";
import type { Musica } from "../comum/tipos";
import { freddy } from "../api/freddy";
import { acervoAtual } from "../estado/acervo";
import { cabeHoje, mesaAtual } from "../estado/mesa";
import { menuDoSistema, menuRapido, type MenuAberto } from "../estado/menuRapido";
import { playlists } from "../estado/playlists";
import { modoAtual } from "../estado/preferencias";
import { temaAtual } from "../estado/temas";
import { useArmazem } from "../estado/useArmazem";
import { MODOS } from "../modos/registro";
import { useEstadoDoMotor, useMotor } from "../motor/contexto";
import { Icone } from "./Icone";
import { guardarEmNova } from "../estado/guardarMusicas";
import { itensDaMusica, itensDePlaylist, itensGerais, type ItemDoMenu, type PecasDoMenu } from "./itensDoMenu";
import "./menuRapido.css";

const fechar = () => menuRapido.escrever(null);

export function MenuRapido() {
  const aberto = useArmazem(menuRapido);
  const [aviso, setAviso] = useState("");
  const prazo = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const direito = (e: MouseEvent) => {
      if (menuDoSistema(e.target)) return;
      e.preventDefault();
      menuRapido.escrever((m) => (m ? null : {}));
    };
    window.addEventListener("contextmenu", direito);
    return () => {
      window.removeEventListener("contextmenu", direito);
      clearTimeout(prazo.current);
    };
  }, []);

  const avisar = (texto: string) => {
    setAviso(texto);
    clearTimeout(prazo.current);
    prazo.current = setTimeout(() => setAviso(""), 2600);
  };

  return (
    <>
      {aberto && <Painel aberto={aberto} avisar={avisar} />}
      <div className={`aviso-flutuante aviso-do-menu ${aviso ? "visivel" : ""}`} role="status">
        {aviso}
      </div>
    </>
  );
}

function Painel({ aberto, avisar }: { aberto: MenuAberto; avisar: (t: string) => void }) {
  const motor = useMotor();
  useEstadoDoMotor(); // redesenha quando o volume, a pausa ou a fila mudam
  useArmazem(temaAtual);
  const modo = useArmazem(modoAtual);
  const salvas = useArmazem(playlists);
  const [guardando, setGuardando] = useState<Musica | null>(null);
  const [nova, setNova] = useState("");
  const painel = useRef<HTMLDivElement>(null);

  const pecas: PecasDoMenu = {
    motor,
    avisar,
    escolherPlaylist: setGuardando,
    copiar: async (texto) => navigator.clipboard.writeText(texto),
    mesa: {
      cabe: (m) => cabeHoje(m, acervoAtual.ler(), mesaAtual.ler()),
      corrigir: async (m, cabe) => {
        const api = freddy.ler();
        if (!api || !m.faixaId) throw new Error("sem o Freddy");
        mesaAtual.escrever(await api.corrigirNaMesa(m.faixaId, cabe));
      },
    },
  };
  const irPara: ItemDoMenu[] = MODOS.filter((m) => !m.emBreve && m.id !== modo).map((m) => ({
    nome: `Ir pra ${m.nome}`,
    icone: m.icone,
    fazer: () => modoAtual.escrever(m.id),
  }));
  const grupos = guardando
    ? [{ titulo: "Guardar em", itens: itensDePlaylist(guardando, salvas, avisar) }]
    : [
        { titulo: aberto.musica?.titulo ?? "", itens: itensDaMusica(aberto, pecas) },
        { titulo: "Som", itens: itensGerais(pecas) },
        { titulo: "Telas", itens: irPara },
      ].filter((g) => g.itens.length);
  const itens = grupos.flatMap((g) => g.itens);

  const botoes = () => [...(painel.current?.querySelectorAll<HTMLElement>("[data-item]") ?? [])];

  // Ao abrir (e ao trocar de lista) o primeiro item fica escolhido; ao fechar, o foco volta pra onde estava.
  useEffect(() => {
    const antes = document.activeElement;
    return () => {
      if (antes instanceof HTMLElement) antes.focus();
    };
  }, []);
  useEffect(() => {
    (botoes()[0] ?? painel.current?.querySelector("input"))?.focus();
  }, [guardando]);

  const usar = (item: ItemDoMenu) => {
    if (item.fazer) item.fazer();
    else return item.ajustar?.(1);
    if (!item.fica) fechar();
  };

  // Antes de todo mundo: com o menu aberto, espaço não pausa a música e as setas não mexem na fila.
  const tecla = useRef<(e: KeyboardEvent) => void>(() => {});
  tecla.current = (e) => {
    if (e.key === "Escape") {
      if (guardando) setGuardando(null);
      else fechar();
    } else if (e.target instanceof HTMLInputElement) return e.stopPropagation();
    else {
      const lista = botoes();
      const i = lista.indexOf(document.activeElement as HTMLElement);
      const andar = (d: number) => lista[(i + d + lista.length) % lista.length]?.focus();
      if (e.key === "ArrowDown") andar(1);
      else if (e.key === "ArrowUp") andar(i < 0 ? 0 : -1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") itens[i]?.ajustar?.(e.key === "ArrowLeft" ? -1 : 1);
      else if (e.key === "Enter" || e.key === " ") {
        if (itens[i]) usar(itens[i]);
      } else if (e.key === "Tab") return e.stopPropagation();
    }
    e.preventDefault();
    e.stopPropagation();
  };
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => tecla.current(e);
    window.addEventListener("keydown", ouvir, true);
    return () => window.removeEventListener("keydown", ouvir, true);
  }, []);

  return (
    <>
      <div className="menu-rapido-fundo" onClick={fechar} />
      <div className="menu-rapido" role="menu" aria-label="Menu rápido" ref={painel}>
        {grupos.map((g) => (
          <div key={g.titulo} role="group" aria-label={g.titulo}>
            <div className="menu-rapido-titulo" title={g.titulo}>
              {g.titulo}
            </div>
            {g.itens.map((item, n) => (
              <div key={`${item.nome}-${n}`} className="menu-rapido-linha">
                <button role="menuitem" data-item className="menu-rapido-item" onClick={() => usar(item)}>
                  <Icone nome={item.icone} tamanho={16} />
                  <span>{item.nome}</span>
                  {!item.ajustar && item.valor && <small>{item.valor}</small>}
                </button>
                {item.ajustar && (
                  <span className="menu-rapido-ajuste">
                    <button tabIndex={-1} onClick={() => item.ajustar?.(-1)} aria-label={`${item.nome}: anterior`}>
                      ‹
                    </button>
                    <b>{item.valor}</b>
                    <button tabIndex={-1} onClick={() => item.ajustar?.(1)} aria-label={`${item.nome}: próximo`}>
                      ›
                    </button>
                  </span>
                )}
              </div>
            ))}
          </div>
        ))}
        {guardando && (
          <form
            className="menu-rapido-nova"
            onSubmit={(e) => {
              e.preventDefault();
              const r = guardarEmNova(nova, [guardando]);
              if (!r) return;
              avisar(r.frase);
              fechar();
            }}
          >
            <input value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Nova playlist…" aria-label="Nome da nova playlist" />
          </form>
        )}
        <p className="menu-rapido-dica">{guardando ? "Esc volta" : "Setas escolhem e ajustam · Enter confirma · Esc fecha"}</p>
      </div>
    </>
  );
}
