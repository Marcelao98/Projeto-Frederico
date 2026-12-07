/**
 * O token do bot do Discord, guardado na pasta do mestre (nunca no git).
 *
 * O painel manda o token uma vez (como no Kenku FM) e ele fica em
 * discord.json, legível só pelo dono do arquivo. A variável de ambiente
 * FREDDY_DISCORD_TOKEN, se existir, ganha (e aí o painel não apaga).
 */

import { chmodSync, rmSync } from "node:fs";
import { gravarJson, lerJson } from "./arquivos";

export const VARIAVEL = "FREDDY_DISCORD_TOKEN";

export class Segredos {
  constructor(readonly arquivo: string) {}

  get doAmbiente(): boolean {
    return Boolean(process.env[VARIAVEL]);
  }

  token(): string | null {
    if (this.doAmbiente) return process.env[VARIAVEL]!.trim();
    return lerJson<{ token?: string }>(this.arquivo, {}).token || null;
  }

  guardar(token: string): void {
    gravarJson(this.arquivo, { token: token.trim() });
    try {
      chmodSync(this.arquivo, 0o600); // só o dono lê (no Windows não faz nada)
    } catch {
      // sem permissão de mudar: o arquivo já está na pasta do mestre
    }
  }

  esquecer(): void {
    rmSync(this.arquivo, { force: true });
  }
}
