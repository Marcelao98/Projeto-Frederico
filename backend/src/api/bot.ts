/**
 * O que a API precisa do bot do Discord. O bot de verdade mora em
 * integracoes/discord/; os testes usam um falso com este mesmo formato.
 */

/** O bot não conseguiu fazer o que pediram; a mensagem vai pro painel. */
export class ErroDoBot extends Error {}

export interface Bot {
  /** Chamado a cada mudança (o servidor avisa os painéis). */
  aoMudar: () => void;
  /** O mesmo formato de EstadoDiscord (frontend/src/api/freddy.ts). */
  estado(): unknown;
  /** Ao subir o Freddy: conecta sozinho se já tem token guardado. */
  ligar(): Promise<void>;
  conectar(token: string): Promise<void>;
  desconectar(): Promise<void>;
  /** Ids do Discord são texto: passam do maior número inteiro que o JavaScript guarda. */
  entrar(canalId: string): Promise<void>;
  sair(): Promise<void>;
  assobiar(): Promise<void>;
  definirOuvirAqui(ligado: boolean): void;
  diagnostico(): unknown;
}
