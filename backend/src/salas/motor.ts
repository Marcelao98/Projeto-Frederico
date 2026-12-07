/**
 * O motor de som: guarda a fila e manda o Reprodutor tocar.
 *
 * É o MESMO código do painel (frontend/src/navegador/motorLocal.ts), não uma
 * cópia: o motor não sabe se o Reprodutor é o player do YouTube no navegador
 * ou a Mesa do backend. Por isso não existe mais "porta fiel" pra manter em
 * dia. Os casos de casos_contrato.json continuam rodando dos dois lados.
 * Não sabe nada de rede: quem fala com o painel é o api/.
 */

export { MotorLocal as Motor } from "@painel/navegador/motorLocal";
export { novoUid } from "@painel/navegador/fila";
export type { OuvinteReprodutor, Reprodutor } from "@painel/navegador/reprodutor";
export { MAX_FILA } from "@painel/motor/tipos";
export type {
  Comando,
  EstadoMotor,
  EventoMotor,
  ItemDaFila,
  NomeComando,
  Onde,
  Progresso,
  Resultado,
} from "@painel/motor/tipos";
