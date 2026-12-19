import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// O visual: as cores dos temas e o básico primeiro; cada tela importa o
// CSS dela; o das telas menores por último, por cima de tudo.
import "./estilo/temas.css";
import "./estilo/base.css";
import { App } from "./App";
import { acervoAtual, montarAcervo } from "./estado/acervo";
import { ApiFreddy, VERSAO_DO_PAINEL, discord, esperarFreddy, freddy, versoesBatem, type EstadoDiscord } from "./api/freddy";
import { usarColecoesDoFreddy } from "./estado/colecoes";
import { filtrosSalvos } from "./estado/filtros";
import { mesaAtual } from "./estado/mesa";
import { definirAvisoDeFalha, usarPlaylistsDoFreddy } from "./estado/playlists";
import { aplicarTema, temaAtual } from "./estado/temas";
import { falaDoEvento } from "./modos/chat/conversa";
import { registrar } from "./modos/chat/historico";
import { ligarNarrador } from "./modos/chat/narrador";
import { ProvedorDoMotor } from "./motor/contexto";
import type { EstadoDaMesa } from "./navegador/imersao";
import { MotorRemoto } from "./api/motorRemoto";
import { TelaDeAbertura } from "./componentes/TelaDeAbertura";
import "./estilo/telas-menores.css";

aplicarTema(temaAtual.ler());
temaAtual.inscrever(() => aplicarTema(temaAtual.ler()));

/**
 * O painel é a tela do Freddy: a fila, o som, o acervo e o catálogo moram no
 * backend (o que vem junto no app). Não existe modo sem ele: enquanto o
 * Freddy não responde, a tela diz que está ligando; se ele não ligar, diz o
 * que fazer, em vez de mostrar um acervo pela metade.
 */
async function iniciar() {
  const raiz = createRoot(document.getElementById("raiz")!);
  raiz.render(<TelaDeAbertura situacao="ligando" />);

  const api = new ApiFreddy();
  const saude = await esperarFreddy(api);
  if (!saude) {
    raiz.render(<TelaDeAbertura situacao="sem-freddy" />);
    return;
  }
  if (!versoesBatem(saude)) {
    raiz.render(<TelaDeAbertura situacao="versao-diferente" painel={VERSAO_DO_PAINEL} backend={saude.versao} />);
    return;
  }

  // O acervo vem do Freddy antes de abrir: nada de mostrar uma lista pela metade.
  let acervo;
  try {
    acervo = await api.acervo();
  } catch (e) {
    console.error("O acervo do Freddy não veio.", e);
    raiz.render(<TelaDeAbertura situacao="sem-freddy" />);
    return;
  }
  acervoAtual.escrever(montarAcervo(acervo.musicas, acervo.vocabulario, acervo.grupos));
  filtrosSalvos.escrever(acervo.filtros);
  mesaAtual.escrever(acervo.mesa);

  const motor = new MotorRemoto(api.urlDoMotor);
  freddy.escrever(api);
  // O bot do Discord: o Freddy manda o estado ao conectar e a cada mudança.
  motor.aoMensagem("discord", (d) => discord.escrever(d as EstadoDiscord));
  // O modo Mesa ou Livre: também muda pelo Discord ou por outro painel.
  motor.aoMensagem("mesa", (m) => mesaAtual.escrever(m as EstadoDaMesa));
  definirAvisoDeFalha((e) =>
    registrar("freddy", { texto: `Não consegui guardar no Freddy (${e instanceof Error ? e.message : e})` }),
  );
  usarColecoesDoFreddy(api).catch((e) => console.warn("Coleções do Freddy não vieram.", e));
  usarPlaylistsDoFreddy(api).catch((e) => console.warn("Playlists do Freddy não vieram.", e));

  // O Freddy avisa no chat quando a fila anda sozinha.
  motor.aoEvento((evento) => registrar("freddy", falaDoEvento(evento)));
  // E o que mudou fora do chat (Playlist, barra do player, outra aba), em letra miúda.
  ligarNarrador(motor, (texto) => registrar("freddy", { texto }, true));

  raiz.render(
    <StrictMode>
      <ProvedorDoMotor motor={motor}>
        <App />
      </ProvedorDoMotor>
    </StrictMode>,
  );
}

void iniciar();
