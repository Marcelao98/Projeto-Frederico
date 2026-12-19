/**
 * Modo Coleções: as pastas da campanha, os álbuns e as playlists num lugar só.
 * À esquerda o que existe; à direita o que está aberto.
 */

import { useState } from "react";
import { Icone } from "../../componentes/Icone";
import { useAviso } from "../../componentes/useAviso";
import type { PlaylistSalva } from "../../comum/guardados";
import { musicaDaFaixa } from "../../comum/tipos";
import { normalizar } from "../../comum/texto";
import { acervoAtual, type Acervo } from "../../estado/acervo";
import { colecoes, criarColecao } from "../../estado/colecoes";
import { criarAlbum, playlists } from "../../estado/playlists";
import { useArmazem } from "../../estado/useArmazem";
import { EditorDePlaylist } from "../playlist/EditorDePlaylist";
import { PaginaDaColecao } from "./PaginaDaColecao";
import "../playlist/playlist.css";
import "./colecoes.css";

export type Aberto = { tipo: "colecao" | "lista"; id: string } | null;
const OBRAS_MOSTRADAS = 8;

export function ModoColecoes({ acervo }: { acervo: Acervo }) {
  const pastas = useArmazem(colecoes);
  const listas = useArmazem(playlists);
  const [aberto, setAberto] = useState<Aberto>(null);
  const [criando, setCriando] = useState<"colecao" | "album" | null>(null);
  const [busca, setBusca] = useState("");
  const { avisar, aviso } = useAviso();

  const alvo = normalizar(busca);
  const bate = (x: { nome: string }) => normalizar(x.nome).includes(alvo);
  const albuns = listas.filter((p) => p.tipo === "album" && bate(p));
  const soltas = listas.filter((p) => p.tipo !== "album" && bate(p));
  const existe = aberto && (aberto.tipo === "colecao" ? pastas : listas).some((x) => x.id === aberto.id);

  const abrirNovo = (novo: Aberto) => {
    setCriando(null);
    setAberto(novo);
  };
  const linha = (tipo: "colecao" | "lista", id: string, nome: string, detalhe: string) => (
    <li key={id}>
      <button
        className={`colecoes-item ${aberto?.id === id ? "ativo" : ""}`}
        aria-current={aberto?.id === id ? "true" : undefined}
        onClick={() => abrirNovo({ tipo, id })}
      >
        <Icone nome={tipo === "colecao" ? "pasta" : "lista"} tamanho={16} />
        <span>{nome}</span>
        <small>{detalhe}</small>
      </button>
    </li>
  );
  const daLista = (p: PlaylistSalva) => linha("lista", p.id, p.nome, String(p.musicas.length));

  return (
    <section className="modo modo-colecoes">
      <header className="modo-topo">
        <div>
          <h1>Coleções</h1>
          <p>Junta álbuns, playlists e músicas soltas de uma campanha, com anotações.</p>
        </div>
      </header>
      <div className="playlist-grade colecoes-grade">
        <section className="painel colecoes-lista" aria-label="O que está guardado">
          <div className="grupo-botoes">
            <button className="botao" aria-expanded={criando === "colecao"} onClick={() => setCriando(criando === "colecao" ? null : "colecao")}>
              <Icone nome="mais" tamanho={15} /> Nova coleção
            </button>
            <button className="botao" aria-expanded={criando === "album"} onClick={() => setCriando(criando === "album" ? null : "album")}>
              <Icone nome="mais" tamanho={15} /> Novo álbum
            </button>
          </div>
          {criando === "colecao" && (
            <NovaColecao
              criar={(nome) => {
                const c = criarColecao(nome);
                if (c) abrirNovo({ tipo: "colecao", id: c.id });
              }}
            />
          )}
          {criando === "album" && (
            <NovoAlbum
              acervo={acervo}
              pronto={(p, frase) => {
                avisar(frase);
                abrirNovo({ tipo: "lista", id: p.id });
              }}
            />
          )}
          {pastas.length + listas.length > 8 && (
            <div className="campo-busca">
              <Icone nome="busca" tamanho={14} />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Achar pelo nome" aria-label="Achar pelo nome" />
            </div>
          )}
          <div className="colecoes-rolagem">
            <Grupo titulo="Coleções" vazio="Cria uma pra cada campanha: ela junta o que você já tem.">
              {pastas.filter(bate).map((c) => linha("colecao", c.id, c.nome, String(c.playlists.filter((id) => listas.some((p) => p.id === id)).length + c.musicas.length)))}
            </Grupo>
            <Grupo titulo="Álbuns" vazio="Um jogo, um filme ou um artista inteiro, num clique.">
              {albuns.map(daLista)}
            </Grupo>
            <Grupo titulo="Playlists" vazio="As que você salva na tela Playlist aparecem aqui.">
              {soltas.map(daLista)}
            </Grupo>
          </div>
        </section>

        <section className="painel painel-fila" aria-label="Aberto">
          {aberto && existe ? (
            aberto.tipo === "colecao" ? (
              <PaginaDaColecao key={aberto.id} id={aberto.id} abrir={setAberto} avisar={avisar} />
            ) : (
              <EditorDePlaylist key={aberto.id} id={aberto.id} fechar={() => setAberto(null)} avisar={avisar} podeExcluir />
            )
          ) : (
            <p className="vazio">Escolhe ao lado, ou cria uma coleção.</p>
          )}
        </section>
      </div>
      {aviso}
    </section>
  );
}

function Grupo({ titulo, vazio, children }: { titulo: string; vazio: string; children: JSX.Element[] }) {
  return (
    <div role="group" aria-label={titulo}>
      <div className="rotulo">{titulo}</div>
      {children.length ? <ul>{children}</ul> : <p className="apagado">{vazio}</p>}
    </div>
  );
}

function NovaColecao({ criar }: { criar: (nome: string) => void }) {
  const [nome, setNome] = useState("");
  return (
    <form
      className="salvar-playlist"
      onSubmit={(e) => {
        e.preventDefault();
        criar(nome);
      }}
    >
      <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (ex.: Campanha do Lich)" aria-label="Nome da coleção" />
      <button className="botao destaque" disabled={!nome.trim()}>
        Criar
      </button>
    </form>
  );
}

/** O álbum nasce pronto da obra escolhida, ou vazio com o nome digitado. */
function NovoAlbum({ acervo, pronto }: { acervo: Acervo; pronto: (p: PlaylistSalva, frase: string) => void }) {
  const [texto, setTexto] = useState("");
  const alvo = normalizar(texto);
  const obras = alvo ? acervo.origens.filter((o) => normalizar(o.nome).includes(alvo)).slice(0, OBRAS_MOSTRADAS) : [];
  // Fora do modo atual também existe: diz, em vez de parecer que não tem.
  const foraDoModo = alvo && !obras.length && acervoAtual.ler().origens.some((o) => normalizar(o.nome).includes(alvo));

  function criar(nome: string, comMusicas: boolean) {
    const musicas = comMusicas ? acervo.faixas.filter((f) => f.origem.nome === nome).map(musicaDaFaixa) : [];
    const { playlist, jaTinha } = criarAlbum(nome, musicas);
    const n = playlist.musicas.length;
    pronto(playlist, jaTinha ? `Você já tem "${playlist.nome}"` : `Álbum "${playlist.nome}" criado com ${n} música${n === 1 ? "" : "s"}`);
  }

  return (
    <div className="novo-album">
      <div className="campo-busca">
        <Icone nome="busca" tamanho={14} />
        <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Jogo, filme, anime ou artista" aria-label="De onde é o álbum" spellCheck={false} />
      </div>
      {foraDoModo && <p className="apagado">Isso está fora do modo Mesa. No modo Livre dá pra criar.</p>}
      <div className="filtro-opcoes">
        {obras.map((o) => (
          <button key={o.nome} className="chip pequeno" onClick={() => criar(o.nome, true)}>
            {o.nome} <span className="contagem">{o.quantas}</span>
          </button>
        ))}
        {texto.trim() && (
          <button className="chip pequeno" onClick={() => criar(texto.trim(), false)}>
            <Icone nome="mais" tamanho={12} /> Vazio: "{texto.trim()}"
          </button>
        )}
      </div>
    </div>
  );
}
