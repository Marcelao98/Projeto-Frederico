/**
 * Playlists e álbuns salvos, num JSON na pasta do mestre (ver config.pastaPadrao).
 * O formato é o de frontend/src/comum/guardados.ts.
 */

import { copyFileSync, existsSync } from "node:fs";
import type { PlaylistSalva } from "@painel/comum/guardados";
import { Guardados } from "./guardados";

export type { PlaylistSalva };

export class Playlists extends Guardados<PlaylistSalva> {
  /** Como as playlists estavam antes da 0.9.0 (álbuns e anotações) gravar pela primeira vez. */
  readonly copia: string;

  constructor(arquivo: string) {
    super(arquivo, "playlists");
    this.copia = arquivo.replace(/\.json$/, "") + ".antes-da-0.9.0.json";
  }

  protected override gravar(lista: PlaylistSalva[]): void {
    if (existsSync(this.arquivo) && !existsSync(this.copia)) copyFileSync(this.arquivo, this.copia);
    super.gravar(lista);
  }
}

/** minúsculas, sem acento e sem pontuação: "Sessão 12 — a cripta" → "sessao 12 a cripta". */
function limpo(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/[^\p{L}\p{N}_ ]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

export function mesmoNome(a: string, b: string): boolean {
  return limpo(a) === limpo(b);
}

/**
 * Nome igual ganha; senão as que começam com o texto; senão as que têm
 * todas as palavras (igual ao acharPlaylist do painel).
 */
export function acharPlaylist(texto: string, lista: PlaylistSalva[]): PlaylistSalva[] {
  const alvo = limpo(texto);
  if (!alvo) return [];
  const iguais = lista.filter((p) => limpo(p.nome) === alvo);
  if (iguais.length) return iguais;
  const comecam = lista.filter((p) => limpo(p.nome).startsWith(alvo));
  if (comecam.length) return comecam;
  const palavras = alvo.split(" ");
  return lista.filter((p) => palavras.every((w) => ` ${limpo(p.nome)} `.includes(` ${w}`)));
}
