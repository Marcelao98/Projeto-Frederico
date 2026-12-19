import { useEffect, useMemo, useState } from "react";
import { BarraDoPlayer } from "./componentes/BarraDoPlayer";
import { Calopsita } from "./componentes/Calopsita";
import { Icone } from "./componentes/Icone";
import { acervoAtual } from "./estado/acervo";
import { discord, freddy } from "./api/freddy";
import { JanelaDiscord } from "./componentes/JanelaDiscord";
import { SeletorDeModo } from "./componentes/SeletorDeModo";
import { MenuRapido } from "./componentes/MenuRapido";
import { acervoNoModo, mesaAtual } from "./estado/mesa";
import { modoAtual } from "./estado/preferencias";
import { TEMAS, proximoTema, temaAtual } from "./estado/temas";
import { useArmazem } from "./estado/useArmazem";
import { useConexao, useEstadoDoMotor, useMotor } from "./motor/contexto";
import { MODOS } from "./modos/registro";

function digitando(alvo: EventTarget | null) {
  return alvo instanceof HTMLElement && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));
}

export function App() {
  const motor = useMotor();
  const acervo = useArmazem(acervoAtual);
  const mesa = useArmazem(mesaAtual);
  const noModo = useMemo(() => acervoNoModo(acervo, mesa), [acervo, mesa]);
  const { tocando, situacao } = useEstadoDoMotor();
  const idDoModo = useArmazem(modoAtual);
  const tema = useArmazem(temaAtual);
  const modo = MODOS.find((m) => m.id === idDoModo) ?? MODOS[0];

  useEffect(() => {
    document.title = tocando ? `${situacao === "pausado" ? "Pausado: " : ""}${tocando.titulo} · Freddy` : "Freddy";
  }, [tocando, situacao]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.altKey && /^[1-9]$/.test(e.key)) {
        const m = MODOS[Number(e.key) - 1];
        if (m) {
          e.preventDefault();
          modoAtual.escrever(m.id);
        }
        return;
      }
      if (digitando(e.target)) return;
      if (e.code === "Space") {
        e.preventDefault();
        void motor.executar({ tipo: "alternar_pausa" });
      } else if (e.key === "/") {
        e.preventDefault();
        modoAtual.escrever("chat");
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [motor]);

  const [mostrarAjuda, setMostrarAjuda] = useState(false);

  return (
    <div className="app">
      <aside className="lateral">
        <div className="marca">
          <button
            className="marca-ave"
            onClick={() => temaAtual.escrever(proximoTema(tema))}
            title="Trocar o tema"
            aria-label="Trocar o tema"
          >
            <Calopsita tamanho={36} />
          </button>
          <div>
            <div className="marca-nome">Freddy</div>
            <div className="marca-sub">o som da mesa</div>
          </div>
        </div>

        <SeletorDeModo />

        <nav className="navegacao" aria-label="Modos">
          {MODOS.map((m, i) => (
            <button
              key={m.id}
              className={`item-nav ${m.id === modo.id ? "ativo" : ""} ${m.emBreve ? "em-breve" : ""}`}
              onClick={() => modoAtual.escrever(m.id)}
              aria-current={m.id === modo.id ? "page" : undefined}
              aria-label={m.emBreve ? `${m.nome} (em breve)` : m.nome}
              title={`${m.descricao} (Alt+${i + 1})`}
            >
              <Icone nome={m.icone} />
              <span className="item-nav-nome">{m.nome}</span>
              {m.emBreve && <span className="selo">breve</span>}
            </button>
          ))}
        </nav>

        <div className="saidas">
          <div className="rotulo">Saída do som</div>
          <OrigemDoSom />
          <div className="saida" title="Chega na Fase 4 (mixer)">
            <Icone nome="mic" tamanho={16} /> Mic virtual <span className="selo">breve</span>
          </div>
          <SaidaDiscord />
        </div>

        <div className="temas">
          <div className="rotulo">Tema</div>
          <div className="temas-grade" role="radiogroup" aria-label="Tema">
            {TEMAS.map((t) => (
              <button
                key={t.id}
                role="radio"
                aria-checked={t.id === tema}
                aria-label={t.nome}
                className={`tema ${t.id === tema ? "ativo" : ""}`}
                onClick={() => temaAtual.escrever(t.id)}
                title={`${t.nome}: ${t.descricao}`}
              >
                {/* O data-tema aqui pinta só esta bolinha com as cores do tema dela. */}
                <span data-tema={t.id} className="tema-cores" />
              </button>
            ))}
          </div>
          <div className="tema-nome">{TEMAS.find((t) => t.id === tema)?.nome}</div>
        </div>

        <button className="botao-texto atalhos-teclado" onClick={() => setMostrarAjuda(!mostrarAjuda)}>
          Atalhos de teclado
        </button>
        {mostrarAjuda && (
          <dl className="lista-atalhos">
            <dt>Espaço</dt>
            <dd>pausa / continua</dd>
            <dt>/</dt>
            <dd>vai pro chat</dd>
            <dt>Alt+1…{MODOS.length}</dt>
            <dd>troca de modo</dd>
            <dt>↑ ↓</dt>
            <dd>pedidos anteriores (chat)</dd>
            <dt>Alt+↑ ↓</dt>
            <dd>move na fila</dd>
            <dt>Botão direito</dt>
            <dd>menu rápido</dd>
          </dl>
        )}
      </aside>

      <main className="principal">
        <modo.Componente acervo={modo.mostraTudo ? acervo : noModo} />
      </main>

      <BarraDoPlayer />
      <MenuRapido />
    </div>
  );
}

const TEXTO_DA_CONEXAO = {
  conectado: "",
  conectando: "conectando…",
  reconectando: "reconectando…",
} as const;

/** "Este computador": o som sai pelo Freddy; a luz diz se ele está conectado. */
function OrigemDoSom() {
  const conexao = useConexao();
  return (
    <div className="saida ativa" title="O som sai pelo Freddy, nesta caixa de som">
      <Icone nome="volume" tamanho={16} />
      <span className="saida-nome">
        Este computador
        <small>{conexao === "conectado" ? "pelo Freddy" : TEXTO_DA_CONEXAO[conexao]}</small>
      </span>
      <span className={`luz ${conexao === "conectado" ? "" : "apagada"}`} />
    </div>
  );
}

/** A linha "Discord" da barra lateral: mostra onde o bot está e abre a janela. */
function SaidaDiscord() {
  const estado = useArmazem(discord);
  const api = useArmazem(freddy);
  const [aberta, setAberta] = useState(false);
  const detalhe = !estado || estado.situacao === "desligado"
      ? estado?.configurado ? "bot desligado" : "configurar"
      : estado.situacao === "conectando"
        ? "conectando…"
        : estado.situacao === "erro"
          ? "deu erro"
          : estado.canal
            ? `#${estado.canal.nome}`
            : "fora da call";
  return (
    <>
      <button className={`saida ${estado?.canal ? "ativa" : ""}`} onClick={() => setAberta(true)} title="Tocar no Discord">
        <Icone nome="discord" tamanho={16} />
        <span className="saida-nome">
          Discord
          <small>{detalhe}</small>
        </span>
        {estado?.canal && <span className="luz" />}
        {estado?.situacao === "erro" && <span className="luz apagada" />}
      </button>
      {estado?.canal && estado.podeTocar && api && (
        <label className="marcar so-na-call" title="Muta este PC: a música sai só pela call">
          <input
            type="checkbox"
            checked={!estado.ouvirAqui}
            onChange={(e) => void api.ouvirAqui(!e.target.checked).then((novo) => discord.escrever(novo)).catch(() => {})}
          />
          Só no Discord (mutar aqui)
        </label>
      )}
      {aberta && <JanelaDiscord fechar={() => setAberta(false)} />}
    </>
  );
}
