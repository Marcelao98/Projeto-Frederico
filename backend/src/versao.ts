/** A versão do Freddy (a do package.json: scripts/versao.py muda nos arquivos todos). */

import pacote from "../package.json";

export const VERSAO: string = pacote.version;
export const PROTOCOLO = 1; // versão do protocolo do WebSocket (sobe quando quebrar o contrato)
