/**
 * Leva os blocos conferidos (acervo/catalogo/blocos/) pro catálogo (os CSV de música).
 *
 * Pra cada música da lista de um bloco:
 * - sem link nenhum do YouTube (ou ainda não conferida) → vai pro pendentes.csv;
 *   link não oficial (o mais visto dessa gravação) entra marcado oficial=0;
 * - o MusicBrainz achou outro ano → fica o do MusicBrainz (menos na clássica,
 *   em que o ano da lista é o da composição);
 * - o resto entra no catálogo com lote "bloco-NN", as tags da lista
 *   (quem_marcou=claude) e a fonte conferida hoje.
 *
 * Roda de novo sem problema: apaga o que veio de blocos antes e escreve tudo de
 * novo (as faixas do rpg-legado não são tocadas).
 */

import { existsSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { slug } from "@painel/comum/texto";
import { chaveMusica } from "./bloco";
import { PASTA_CATALOGO } from "./compilar";
import { colunasDe, gravar, hoje, ler, type Linha } from "./tabelas";

export const PASTA_BLOCOS = join(PASTA_CATALOGO, "blocos");

export class Relatorio {
  porBloco: Record<string, Record<string, number>> = {};
  pendentes: [artista: string, titulo: string, bloco: string, motivo: string][] = [];
  anosCorrigidos: string[] = [];
  semMusicbrainz = 0;

  conta(bloco: string, chave: string): void {
    const b = (this.porBloco[bloco] ??= {});
    b[chave] = (b[chave] ?? 0) + 1;
  }
}

export function listasDeBlocos(pasta: string = PASTA_BLOCOS): string[] {
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta)
    .filter((n) => /^bloco-\d\d\.csv$/.test(n))
    .sort()
    .map((n) => join(pasta, n));
}

const TABELAS = ["musicas", "artistas", "musica_artista", "musica_genero", "musica_tag", "fontes"] as const;
const soNumeros = (v: string) => /^\d+$/.test(v);

export function importar(pastaCat: string = PASTA_CATALOGO, pastaBlocos: string = join(pastaCat, "blocos"), dia: string = hoje()): Relatorio {
  const rel = new Relatorio();
  const t = Object.fromEntries(TABELAS.map((n) => [n, ler(join(pastaCat, `${n}.csv`))])) as Record<(typeof TABELAS)[number], Linha[]>;
  const cabecalhos = Object.fromEntries(TABELAS.map((n) => [n, colunasDe(join(pastaCat, `${n}.csv`))]));
  // Tira o que veio de blocos numa importação anterior.
  const deBloco = new Set(t.musicas.filter((m) => m.lote.startsWith("bloco-")).map((m) => m.id));
  for (const n of ["musica_artista", "musica_genero", "musica_tag", "fontes"] as const) t[n] = t[n].filter((l) => !deBloco.has(l.musica));
  t.musicas = t.musicas.filter((m) => !deBloco.has(m.id));
  const ids = new Set(t.musicas.map((m) => m.id));
  const artistas = new Map(t.artistas.map((a) => [a.id, a]));

  for (const lista of listasDeBlocos(pastaBlocos)) {
    const bloco = basename(lista, ".csv");
    const base = lista.slice(0, -".csv".length);
    const porChave = (arquivo: string) => new Map(ler(arquivo).map((l) => [chaveMusica(l.artista, l.titulo), l]));
    const mb = porChave(`${base}.musicbrainz.csv`);
    const yt = porChave(`${base}.youtube.csv`);
    for (const l of ler(lista)) {
      const k = chaveMusica(l.artista, l.titulo);
      rel.conta(bloco, "na lista");
      const v = yt.get(k);
      if (!v || !v.endereco) {
        rel.pendentes.push([l.artista, l.titulo, bloco, v ? v.motivo : "ainda não conferida no YouTube"]);
        rel.conta(bloco, "pendente");
        continue;
      }
      let ano = l.ano;
      const g = mb.get(k);
      if (!g || !g.ano_mb) rel.semMusicbrainz += 1;
      else if (g.confere === "NÃO" && !l.nota.includes("ano =") && soNumeros(g.ano_mb) && soNumeros(ano) && Number(g.ano_mb) < Number(ano)) {
        // Só corrige pra TRÁS: o MusicBrainz com ano mais novo quase sempre é relançamento.
        rel.anosCorrigidos.push(`${l.artista} - ${l.titulo}: ${ano} → ${g.ano_mb}`);
        ano = g.ano_mb;
      }
      const baseId = slug(`${l.artista} ${l.titulo}`).slice(0, 80);
      let mid = baseId;
      for (let n = 2; ids.has(mid); n++) mid = `${baseId}-${n}`;
      ids.add(mid);
      t.musicas.push({
        id: mid, titulo: l.titulo, ano, duracao: g?.duracao || v.duracao || "", idioma: l.idioma,
        obra: "", energia: l.energia, animacao: l.animacao, tem_voz: l.tem_voz,
        canta_junto: l.canta_junto, ao_vivo: l.ao_vivo, explicita: l.explicita,
        popularidade: l.popularidade, essencial: l.essencial,
        mbid: g?.mbid ?? "", isrc: "", lote: bloco,
        revisar: v.motivo.startsWith("não confirmado") ? "1" : "0", nome_original: "",
      }); // prettier-ignore
      const nomes = [l.artista, ...l.feat.split(",").map((f) => f.trim()).filter(Boolean)];
      const vistos = new Set<string>();
      nomes.forEach((nome, i) => {
        const aid = slug(nome);
        if (!aid || vistos.has(aid)) return;
        vistos.add(aid);
        if (!artistas.has(aid)) artistas.set(aid, { id: aid, nome, tipo: "", pais: "", regiao: "", ano_inicio: "", mbid: "" });
        t.musica_artista.push({ musica: mid, artista: aid, papel: i === 0 ? "principal" : "feat" });
      });
      t.musica_genero.push({ musica: mid, genero: l.genero, peso: "1.0" });
      if (l.genero2 && l.genero2 !== l.genero) t.musica_genero.push({ musica: mid, genero: l.genero2, peso: "0.6" });
      const marcas = new Map<string, string>();
      l.climas.split("|").filter(Boolean).forEach((c, i) => marcas.has(c) || marcas.set(c, i === 0 ? "1.0" : "0.8"));
      for (const col of ["ocasioes", "temas", "instrumentos"]) {
        for (const x of l[col].split("|").filter(Boolean)) if (!marcas.has(x)) marcas.set(x, "0.9");
      }
      for (const [tag, peso] of marcas) t.musica_tag.push({ musica: mid, tag, peso, quem_marcou: "claude" });
      t.fontes.push({ musica: mid, tipo: "youtube", endereco: v.endereco, oficial: v.oficial === "1" ? "1" : "0", viva: "1", conferida_em: dia });
      rel.conta(bloco, "entrou");
      if (v.oficial !== "1") rel.conta(bloco, "fonte não oficial");
    }
  }

  t.artistas = [...artistas.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const n of TABELAS) gravar(join(pastaCat, `${n}.csv`), cabecalhos[n], t[n]);
  const colunas = ["artista", "titulo", "bloco", "motivo"];
  gravar(join(pastaBlocos, "pendentes.csv"), colunas, rel.pendentes.map((p) => Object.fromEntries(colunas.map((c, i) => [c, p[i]]))));
  return rel;
}
