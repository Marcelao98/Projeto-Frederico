/**
 * Ler muitos links (ou playlists) do YouTube de uma vez, pra janela de colar
 * links: título, duração, o que é repetido e o que não abre.
 *
 * NUNCA roda o yt-dlp vídeo por vídeo: com uns 20 seguidos o YouTube acha que
 * é robô e para de entregar o áudio, no meio da sessão. Cada link é conferido
 * pela consulta pública de título (leve), e só os que existem vão na chamada em
 * grupo, que traz a duração (um quebrado no começo derruba o grupo inteiro).
 */

import { MAX_POR_LOTE, linkDeWatch, linksDoTexto, videoId, type ItemDoLote, type Lote } from "@painel/comum/youtube";
import { motivoEmPortugues, type VideoDoLote, type YoutubeDados } from "./youtube";

const POR_CHAMADA = 50;
const AO_MESMO_TEMPO = 6;
const FORA_DO_AR = /^\[(private|deleted|unavailable) video\]$/i;

const linkDe = (id: string) => linkDeWatch(`https://youtu.be/${id}`);

export async function lerLote(texto: string, youtube: YoutubeDados, max = MAX_POR_LOTE): Promise<Lote> {
  const { videos, playlists, estranhos } = linksDoTexto(texto);
  const ids = [...videos];
  const lidos = new Map<string, VideoDoLote>();
  const erros: ItemDoLote[] = estranhos.map((link) => erro(link, "não é um vídeo do YouTube"));

  for (const playlist of playlists) {
    try {
      // Um a mais que o limite, pra saber se a playlist passou dele.
      const daPlaylist = await youtube.playlist(playlist, max + 1);
      for (const v of daPlaylist) lidos.set(v.id, v);
      ids.push(...daPlaylist.map((v) => v.id));
      if (!daPlaylist.length) erros.push(erro(`https://www.youtube.com/playlist?list=${playlist}`, "playlist vazia ou privada"));
    } catch (e) {
      erros.push(erro(`https://www.youtube.com/playlist?list=${playlist}`, `não li a playlist: ${motivoEmPortugues(e)}`));
    }
  }

  const unicos = [...new Set(ids)];
  const entram = new Set(unicos.slice(0, max));
  const motivos = new Map<string, string>();
  const faltam = [...entram].filter((id) => !lidos.has(id));

  const fila = [...faltam];
  const conferir = async () => {
    for (let id = fila.shift(); id !== undefined; id = fila.shift()) {
      try {
        const r = await youtube.conferir(id);
        if ("titulo" in r) lidos.set(id, { id, titulo: r.titulo, duracaoSegundos: null });
        else motivos.set(id, r.motivo);
      } catch (e) {
        motivos.set(id, motivoEmPortugues(e));
      }
    }
  };
  await Promise.all(Array.from({ length: AO_MESMO_TEMPO }, conferir));

  const vivos = faltam.filter((id) => lidos.has(id));
  for (let i = 0; i < vivos.length; i += POR_CHAMADA) {
    const grupo = vivos.slice(i, i + POR_CHAMADA);
    // Sem o grupo, as músicas entram do mesmo jeito: só ficam sem a duração.
    for (const v of await youtube.varios(grupo).catch(() => [])) if (grupo.includes(v.id)) lidos.set(v.id, v);
  }

  const vistos = new Set<string>();
  const itens: ItemDoLote[] = [];
  for (const id of ids) {
    if (!entram.has(id)) continue;
    const v = lidos.get(id);
    if (!v || FORA_DO_AR.test(v.titulo)) {
      if (!vistos.has(id)) itens.push(erro(linkDe(id), v ? "o vídeo é privado ou foi removido" : motivos.get(id)!));
    } else {
      itens.push({ link: linkDe(id), titulo: v.titulo, duracaoSegundos: v.duracaoSegundos, situacao: vistos.has(id) ? "repetida" : "ok" });
    }
    vistos.add(id);
  }
  return { itens: [...itens, ...erros], cortadas: unicos.length - entram.size };
}

function erro(link: string, motivo: string): ItemDoLote {
  return { link, titulo: videoId(link) === link ? link : `Vídeo ${videoId(link)}`, duracaoSegundos: null, situacao: "erro", motivo };
}
