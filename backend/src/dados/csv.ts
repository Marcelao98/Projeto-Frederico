/**
 * CSV: ler e escrever do jeito que o LibreOffice e o Excel fazem (aspas
 * dobradas, campo com quebra de linha entre aspas). Serve pra planilha do
 * acervo e pros CSV do catálogo.
 */

/** As linhas do texto, cada uma com seus campos. Linha em branco não entra. */
export function lerCsv(texto: string, delimitador: string): string[][] {
  const linhas: string[][] = [];
  let campos: string[] = [];
  let campo = "";
  let entreAspas = false;
  let teveAspas = false;

  const fecharLinha = () => {
    campos.push(campo);
    if (campos.length > 1 || campos[0] !== "" || teveAspas) linhas.push(campos);
    campos = [];
    campo = "";
    teveAspas = false;
  };

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreAspas) {
      if (c !== '"') campo += c;
      else if (texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else entreAspas = false;
    } else if (c === '"' && campo === "") {
      entreAspas = true;
      teveAspas = true;
    } else if (c === delimitador) {
      campos.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fecharLinha();
    } else campo += c;
  }
  if (campo !== "" || campos.length) fecharLinha();
  return linhas;
}

export interface Tabela {
  colunas: string[];
  linhas: Record<string, string>[];
}

/** A primeira linha dá o nome das colunas; coluna que falta numa linha vira "". */
export function lerTabela(texto: string, delimitador: string): Tabela {
  const [colunas = [], ...resto] = lerCsv(texto, delimitador);
  const linhas = resto.map((campos) => {
    const linha: Record<string, string> = {};
    colunas.forEach((coluna, i) => (linha[coluna] = campos[i] ?? ""));
    return linha;
  });
  return { colunas, linhas };
}

/** Uma linha de CSV: só põe aspas no campo que precisa. */
export function linhaDeCsv(campos: string[], delimitador: string, fim = "\r\n"): string {
  const precisaDeAspas = (c: string) => c.includes(delimitador) || c.includes('"') || c.includes("\n") || c.includes("\r");
  return campos.map((c) => (precisaDeAspas(c) ? `"${c.replaceAll('"', '""')}"` : c)).join(delimitador) + fim;
}
