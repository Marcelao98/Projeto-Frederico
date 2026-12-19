/** Os itens do menu do botão direito. Sem tela aqui: dá pra testar cada ação. */

import type { Musica } from "../comum/tipos";
import type { MenuAberto } from "../estado/menuRapido";
import { adicionarNaPlaylist, salvarPlaylist, type PlaylistSalva } from "../estado/playlists";
import { TEMAS, temaAtual } from "../estado/temas";
import { MAX_FILA, type Motor, type Onde } from "../motor/tipos";
import type { NomeIcone } from "./Icone";

export interface ItemDoMenu {
  nome: string;
  icone: NomeIcone;
  /** Clique ou Enter. */
  fazer?: () => void;
  /** Continua aberto depois de `fazer`. */
  fica?: boolean;
  /** O valor mostrado à direita e as setas que mudam ele. */
  valor?: string;
  ajustar?: (direcao: 1 | -1) => void;
}

export interface PecasDoMenu {
  motor: Motor;
  avisar: (texto: string) => void;
  /** Mostra a lista de playlists pra guardar a música. */
  escolherPlaylist: (musica: Musica) => void;
  copiar: (texto: string) => Promise<void>;
  /** O modo Mesa: a música cabe? (null = não é do acervo), e a correção do mestre. */
  mesa: { cabe: (musica: Musica) => boolean | null; corrigir: (musica: Musica, cabe: boolean) => Promise<void> };
}

async function por(musica: Musica, onde: Onde, { motor, avisar }: PecasDoMenu) {
  const r = await motor.executar({ tipo: "adicionar", musicas: [musica], onde });
  if (!r.entraram) avisar(`A fila está cheia (${MAX_FILA}). Tira alguma ou limpa a fila.`);
  else if (onde === "proxima") avisar(`${musica.titulo} toca a seguir`);
  else if (onde === "fim" && !r.comecou) avisar(`${musica.titulo} na fila (posição ${r.posicao})`);
}

export function itensDaMusica({ musica, tocar, extras = [] }: MenuAberto, pecas: PecasDoMenu): ItemDoMenu[] {
  if (!musica) return [];
  return [
    { nome: "Tocar agora", icone: "tocar", fazer: tocar ?? (() => void por(musica, "agora", pecas)) },
    { nome: "Tocar a seguir", icone: "aSeguir", fazer: () => void por(musica, "proxima", pecas) },
    { nome: "Pôr no fim da fila", icone: "mais", fazer: () => void por(musica, "fim", pecas) },
    { nome: "Guardar numa playlist", icone: "pasta", fica: true, fazer: () => pecas.escolherPlaylist(musica) },
    {
      nome: "Copiar o link",
      icone: "copiar",
      fazer: () =>
        void pecas.copiar(musica.link).then(
          () => pecas.avisar("Link copiado"),
          () => pecas.avisar("Não consegui copiar o link"),
        ),
    },
    ...daMesa(musica, pecas),
    ...extras,
  ];
}

function daMesa(musica: Musica, { mesa, avisar }: PecasDoMenu): ItemDoMenu[] {
  const cabe = mesa.cabe(musica);
  if (cabe === null) return [];
  return [
    {
      nome: cabe ? "Não cabe na mesa" : "Cabe na mesa",
      icone: cabe ? "x" : "mais",
      fazer: () =>
        void mesa.corrigir(musica, !cabe).then(
          () => avisar(cabe ? `"${musica.titulo}" não toca mais no modo Mesa` : `"${musica.titulo}" agora toca no modo Mesa`),
          () => avisar("Não consegui guardar"),
        ),
    },
  ];
}

export function itensGerais(pecas: PecasDoMenu): ItemDoMenu[] {
  const { motor } = pecas;
  const { tocando, proximas, situacao, repetir, volume } = motor.estado();
  const pausada = situacao === "pausado";
  const tema = Math.max(0, TEMAS.findIndex((t) => t.id === temaAtual.ler()));
  const itens: ItemDoMenu[] = [];
  if (tocando) {
    const alternarRepetir = () => void motor.executar({ tipo: "repetir" });
    itens.push(
      {
        nome: pausada ? "Continuar" : "Pausar",
        icone: pausada ? "tocar" : "pausar",
        fazer: () => void motor.executar({ tipo: "alternar_pausa" }),
      },
      { nome: "Pular", icone: "pular", fazer: () => void motor.executar({ tipo: "pular" }) },
      {
        nome: "Repetir esta",
        icone: "repetir",
        valor: repetir ? "ligado" : "desligado",
        ajustar: alternarRepetir,
        fazer: alternarRepetir,
        fica: true,
      },
      { nome: "Guardar a que toca", icone: "pasta", fica: true, fazer: () => pecas.escolherPlaylist(tocando) },
    );
  }
  if (proximas.length > 1) {
    itens.push({ nome: "Embaralhar a fila", icone: "embaralhar", fazer: () => void motor.executar({ tipo: "embaralhar" }) });
  }
  itens.push(
    {
      nome: "Volume",
      icone: volume ? "volume" : "mudo",
      valor: `${volume}%`,
      ajustar: (d) => void motor.executar({ tipo: "volume", delta: d * 10 }),
    },
    {
      nome: "Tema",
      icone: "tema",
      valor: TEMAS[tema].nome,
      ajustar: (d) => temaAtual.escrever(TEMAS[(tema + d + TEMAS.length) % TEMAS.length].id),
    },
  );
  return itens;
}

/** As playlists salvas, cada uma guarda a música nela. */
export function itensDePlaylist(musica: Musica, salvas: PlaylistSalva[], avisar: (t: string) => void): ItemDoMenu[] {
  return salvas.map((p) => ({
    nome: p.nome,
    icone: "pasta" as const,
    valor: String(p.musicas.length),
    fazer: () => {
      const r = adicionarNaPlaylist(p.id, musica);
      avisar(r === "ja_estava" ? `"${musica.titulo}" já está em "${p.nome}"` : `"${musica.titulo}" entrou em "${p.nome}"`);
    },
  }));
}

/** Cria a playlist com a música; se o nome já existe, põe na que existe (não troca o que tem lá). */
export function guardarEmNova(nome: string, musica: Musica, salvas: PlaylistSalva[], avisar: (t: string) => void) {
  const limpo = nome.trim();
  if (!limpo) return;
  const existente = salvas.find((p) => p.nome.trim().toLowerCase() === limpo.toLowerCase());
  if (existente) return itensDePlaylist(musica, [existente], avisar)[0].fazer?.();
  salvarPlaylist(limpo, [musica]);
  avisar(`Playlist "${limpo}" criada com "${musica.titulo}"`);
}
