/** Uma lista de coisas com id num JSON da pasta do mestre, da mais recente pra mais velha. */

import { gravarJson, lerJson } from "./arquivos";

export class Guardados<T extends { id: string }> {
  constructor(
    readonly arquivo: string,
    /** O nome da lista dentro do arquivo: { "playlists": [...] }. */
    private readonly chave: string,
    /** O que vem de fábrica, enquanto o mestre não mexeu (o arquivo não existe). */
    private readonly deFabrica: () => T[] = () => [],
  ) {}

  listar(): T[] {
    return lerJson<Record<string, T[]>>(this.arquivo, {})[this.chave] ?? this.deFabrica();
  }

  /** Cria ou substitui (pelo id) e põe no topo da lista. */
  salvar(item: T): T {
    this.gravar([item, ...this.listar().filter((x) => x.id !== item.id)]);
    return item;
  }

  excluir(id: string): boolean {
    const lista = this.listar();
    const restantes = lista.filter((x) => x.id !== id);
    if (restantes.length === lista.length) return false;
    this.gravar(restantes);
    return true;
  }

  protected gravar(lista: T[]): void {
    gravarJson(this.arquivo, { [this.chave]: lista });
  }
}
