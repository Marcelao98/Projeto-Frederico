/**
 * O SQLite que já vem no Node (node:sqlite, com FTS5): nada pra instalar nem
 * compilar. Carregado por `require` porque o vitest (Vite 5) ainda não conhece
 * esse módulo pelo `import`.
 */

import { createRequire } from "node:module";
import type * as Sqlite from "node:sqlite";

const sqlite = createRequire(import.meta.url)("node:sqlite") as typeof Sqlite;

export const DatabaseSync = sqlite.DatabaseSync;
export type DatabaseSync = Sqlite.DatabaseSync;
