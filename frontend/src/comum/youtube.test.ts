import { describe, expect, it } from "vitest";
import { linksDoTexto, pareceLote } from "./youtube";

const A = "aaaaaaaaaa1";
const B = "bbbbbbbbbb2";

describe("links de um texto colado", () => {
  it("acha os vídeos em qualquer formato, na ordem, com os repetidos", () => {
    const t = `1. https://www.youtube.com/watch?v=${A}\nhttps://youtu.be/${B}?si=xyz, music.youtube.com/watch?v=${A}&feature=share\nhttps://www.youtube.com/shorts/${B} https://www.youtube.com/watch?app=desktop&v=${A}`;
    expect(linksDoTexto(t)).toEqual({ videos: [A, B, A, B, A], playlists: [], estranhos: [] });
    expect(pareceLote(t)).toBe(true);
  });

  it("playlist: pelo endereço dela, ou o de um vídeo dela colado sozinho", () => {
    const lista = "PLabcdefghij";
    expect(linksDoTexto(`https://www.youtube.com/playlist?list=${lista}`).playlists).toEqual([lista]);
    expect(linksDoTexto(`https://www.youtube.com/watch?v=${A}&list=${lista}&index=3`)).toEqual({ videos: [], playlists: [lista], estranhos: [] });
    expect(linksDoTexto(`https://www.youtube.com/watch?v=${A}&list=${lista} https://youtu.be/${B}`).videos).toEqual([A, B]);
    expect(linksDoTexto(`https://www.youtube.com/watch?v=${A}&list=RD${A}`)).toEqual({ videos: [A], playlists: [], estranhos: [] }); // mix
  });

  it("separa o que não é vídeo do YouTube; texto comum não é link", () => {
    expect(linksDoTexto("https://open.spotify.com/track/1 https://youtu.be/curto").estranhos).toHaveLength(2);
    expect(linksDoTexto("toca calmo e hollow knight")).toEqual({ videos: [], playlists: [], estranhos: [] });
    expect(pareceLote(`https://youtu.be/${A}`)).toBe(false);
  });
});
