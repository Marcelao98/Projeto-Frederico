/**
 * O que a API precisa do bot do Discord. O bot de verdade mora em
 * integracoes/discord/; os testes usam um falso com este mesmo formato.
 */

import type { Segredos } from "../dados/segredos";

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

/**
 * Enquanto o bot do Discord não foi portado pro backend novo: o painel
 * funciona inteiro, e a janela do Discord diz que essa parte ainda não chegou.
 */
export class BotAusente implements Bot {
  aoMudar = () => {};
  private erro: string | null = null;

  constructor(private readonly segredos: Segredos) {}

  estado() {
    return {
      configurado: this.segredos.token() !== null,
      doAmbiente: this.segredos.doAmbiente,
      situacao: this.erro ? "erro" : "desligado",
      erro: this.erro,
      bot: null,
      convite: null,
      servidores: [],
      canal: null,
      ouvirAqui: true,
      podeTocar: false,
      transmissao: null,
    };
  }

  async ligar(): Promise<void> {}

  async conectar(): Promise<void> {
    this.erro = "o bot do Discord ainda não funciona no backend novo (TypeScript); use o backend Python por enquanto";
    this.aoMudar();
  }

  async desconectar(): Promise<void> {
    this.erro = null;
  }

  async entrar(): Promise<void> {
    throw new ErroDoBot("o bot não está conectado");
  }

  async sair(): Promise<void> {}

  async assobiar(): Promise<void> {
    throw new ErroDoBot("o bot não está em nenhuma call: entra num canal primeiro");
  }

  definirOuvirAqui(): void {}

  diagnostico() {
    return { bot: "desligado", canal: null, transmissao: null, mesa: null, motor: { situacao: "parado", titulo: null } };
  }
}
