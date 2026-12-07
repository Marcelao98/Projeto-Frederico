/**
 * Os painéis conectados (o app e quantas abas do navegador houver).
 *
 * Todos veem a mesma fila. As mensagens de cada painel saem em ordem: o
 * estado sempre chega antes da resposta do comando que o mudou, então quem
 * fez `await motor.executar(...)` já lê o estado novo.
 */

import type { EstadoMotor, EventoMotor, Motor, Progresso } from "../salas/motor";

/** O pedaço do WebSocket que os painéis usam. */
export interface Conexao {
  readonly readyState: number;
  send(dados: string): void;
}

const ABERTA = 1;

export class Paineis {
  private readonly conexoes = new Set<Conexao>();
  private estadoEnviado: EstadoMotor | null = null;
  private progressoEnviado: Progresso | null = null;
  private agendado = false;

  constructor(private readonly motor: Motor) {
    motor.inscrever(() => this.agendar());
    motor.inscreverProgresso(() => this.agendar());
    motor.aoEvento((e) => this.evento(e));
  }

  get quantos(): number {
    return this.conexoes.size;
  }

  entrar(conexao: Conexao): void {
    this.conexoes.add(conexao);
  }

  sair(conexao: Conexao): void {
    this.conexoes.delete(conexao);
  }

  enviar(mensagem: object, soPara?: Conexao): void {
    const texto = JSON.stringify(mensagem);
    for (const c of soPara ? [soPara] : this.conexoes) if (c.readyState === ABERTA) c.send(texto);
  }

  /** Manda o estado (e o progresso) se mudaram desde o último envio. */
  descarregar(): void {
    this.agendado = false;
    const estado = this.motor.estado();
    if (estado !== this.estadoEnviado) {
      this.estadoEnviado = estado;
      this.enviar({ tipo: "estado", estado });
    }
    const progresso = this.motor.progresso();
    const antes = this.progressoEnviado;
    if (!antes || antes.posicao !== progresso.posicao || antes.duracao !== progresso.duracao) {
      this.progressoEnviado = progresso;
      this.enviar({ tipo: "progresso", posicao: progresso.posicao, duracao: progresso.duracao });
    }
  }

  // Um comando pode mudar o estado várias vezes: junta tudo num envio só.
  private agendar(): void {
    if (this.agendado) return;
    this.agendado = true;
    queueMicrotask(() => {
      if (this.agendado) this.descarregar();
    });
  }

  private evento(evento: EventoMotor): void {
    this.descarregar();
    this.enviar({ tipo: "evento", evento });
  }
}
