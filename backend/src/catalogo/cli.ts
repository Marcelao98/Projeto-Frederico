/**
 * Compila (ou só confere) o catálogo pelo terminal, de dentro de backend/:
 *
 *     npm run catalogo -- --conferir     só confere as regras dos CSV
 *     npm run catalogo                   compila o catalogo.db
 *
 * Fica num arquivo à parte: o compilar.ts vai dentro do app e não pode sair
 * rodando sozinho.
 */

import { linhaDeComando } from "./compilar";

process.exit(linhaDeComando(process.argv.slice(2)));
