import { describe, expect, it } from "vitest";
import { lerLote } from "./lote";
import type { YoutubeDados } from "./youtube";

const id = (n: number) => `video${String(n).padStart(6, "0")}`;
const link = (n: number) => `https://youtu.be/${id(n)}`;

/** Um YouTube em que os vídeos `quebrados` não abrem. */
function falso(quebrados: string[] = [], lista: string[] = []) {
  const chamadas: string[] = [];
  const v = (x: string) => ({ id: x, titulo: `Título ${x}`, duracaoSegundos: 100 });
  const youtube: YoutubeDados = {
    info: async () => {
      chamadas.push("info"); // o yt-dlp vídeo por vídeo: nunca
      throw new Error("não usa");
    },
    conferir: async (x) => (quebrados.includes(x) ? { motivo: "o vídeo não existe mais" } : { titulo: `Título ${x}` }),
    buscar: async () => Promise.reject(new Error("não usa")),
    varios: async (ids) => {
      chamadas.push(`varios ${ids.length}`);
      return ids.filter((x) => !quebrados.includes(x)).map(v);
    },
    playlist: async (_, max) => lista.slice(0, max).map(v),
  };
  return { youtube, chamadas };
}
const contar = (itens: { situacao: string }[], s: string) => itens.filter((i) => i.situacao === s).length;

describe("colar vários links", () => {
  it("20 links, um quebrado e um repetido: entram 18", async () => {
    const links = [...Array.from({ length: 19 }, (_, i) => link(i)), link(3)];
    const { youtube, chamadas } = falso([id(7)]);
    const { itens, cortadas } = await lerLote(links.join("\n"), youtube);
    expect([contar(itens, "ok"), contar(itens, "repetida"), contar(itens, "erro"), cortadas]).toEqual([18, 1, 1, 0]);
    expect(itens.find((i) => i.situacao === "erro")?.motivo).toBe("o vídeo não existe mais");
    expect(itens[0]).toEqual({ link: `https://www.youtube.com/watch?v=${id(0)}`, titulo: `Título ${id(0)}`, duracaoSegundos: 100, situacao: "ok" });
    expect(chamadas).toEqual(["varios 18"]); // uma chamada só, e sem o quebrado
  });

  it("playlist grande: corta em 200 e diz quantas passaram; em grupos de 50", async () => {
    const { youtube, chamadas } = falso([], Array.from({ length: 300 }, (_, i) => id(i)));
    const r = await lerLote("https://www.youtube.com/playlist?list=PLabcdefghij", youtube);
    expect([r.itens.length, r.cortadas]).toEqual([200, 1]);
    expect(chamadas).toEqual([]); // a playlist já veio com título e duração
    await lerLote(Array.from({ length: 120 }, (_, i) => link(i)).join(" "), youtube);
    expect(chamadas).toEqual(["varios 50", "varios 50", "varios 20"]);
  });

  it("vídeo removido da playlist, link de outro site e o YouTube fora do ar", async () => {
    const { youtube } = falso();
    youtube.playlist = async () => [{ id: id(1), titulo: "[Private video]", duracaoSegundos: null }];
    const r = await lerLote("https://www.youtube.com/playlist?list=PLabcdefghij https://open.spotify.com/x", youtube);
    expect(r.itens.map((i) => i.motivo)).toEqual(["o vídeo é privado ou foi removido", "não é um vídeo do YouTube"]);
    youtube.varios = async () => Promise.reject(new Error("name or service not known"));
    expect((await lerLote(link(1), youtube)).itens[0]).toMatchObject({ situacao: "ok", duracaoSegundos: null }); // sem o grupo, entra sem duração
    youtube.conferir = async () => Promise.reject(new Error("fetch failed"));
    expect((await lerLote(link(1), youtube)).itens[0].motivo).toBe("sem internet");
  });
});
