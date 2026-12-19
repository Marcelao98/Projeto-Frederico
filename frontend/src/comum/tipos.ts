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
  /** O que o catálogo sabe dela, pros filtros e pro modo Mesa (vem no GET /acervo). */
  ficha?: Ficha;
}

/** As marcas de uma música no catálogo (os ids de acervo/catalogo/tags.csv e generos.csv). */
export interface Ficha {
  cenas: string[];
  climas: string[];
  lugares: string[];
  ocasioes: string[];
  /** Só as famílias ("trilha-sonora", "sertanejo"). */
  generos: string[];
  energia: number | null; // 1 a 5
  /** Letra cantada (coral não conta). */
  canto: boolean;
  /** Combina com a mesa, sem contar o canto (navegador/imersao.ts). */
  mesa: boolean;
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
