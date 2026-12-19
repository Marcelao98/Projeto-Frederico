/** O formato do acervo: o mesmo de acervo/musicas.json. */

export interface Origem {
  nome: string;
  tipo: string; // "jogo", "anime", "visual novel", "outro"...
}

export interface Faixa {
  id: string;
  nome: string;
  link: string;
  escopo: "faixa_individual" | "album_completo" | string;
  origem: Origem;
  temas: string[];
  categorias?: string[];
  comentario_pessoal?: string;
  /** O que o catálogo sabe dela, pros filtros (vem no GET /acervo). */
  ficha?: Ficha;
}

/** O que o catálogo sabe de uma música além dos temas dela. */
export interface Ficha {
  energia: number | null; // 1 a 5
  /** Letra cantada (coral não conta). */
  canto: boolean;
  /** Os temas do catálogo que não estão na lista de temas da faixa (as do acervo antigo). */
  marcas: string[];
  /** O mestre ensinou essa música: o catálogo não sabe nada dela, e ela sempre cabe na mesa. */
  ensinada?: true;
}

export interface VocabularioBruto {
  categorias: Record<string, { palavras?: string[]; temas?: string[] }>;
}

/** O que vai pra fila: um link e um título. A faixa do acervo, se veio de lá. */
export interface Musica {
  titulo: string;
  link: string;
  faixaId?: string;
  origem?: string;
  duracaoSegundos?: number;
}

export function musicaDaFaixa(faixa: Faixa): Musica {
  return { titulo: faixa.nome, link: faixa.link, faixaId: faixa.id, origem: faixa.origem.nome };
}
