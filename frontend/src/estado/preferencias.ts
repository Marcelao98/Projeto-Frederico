/** Preferências da tela, guardadas no navegador. */
import { criarArmazem } from "./armazem";

export const modoAtual = criarArmazem<string>("chat", "freddy.modo");
