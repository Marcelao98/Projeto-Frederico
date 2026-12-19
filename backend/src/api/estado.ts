/** As peças do Freddy que as rotas usam (o `app.state` de antes). */

import type { Colecao } from "@painel/comum/guardados";
import type { FiltroSalvo } from "@painel/navegador/filtros";
import type { YoutubeDados } from "../audio/fontes/youtube";
import type { Biblioteca } from "../catalogo/biblioteca";
import type { CatalogoDoApp } from "../catalogo/servico";
import type { Config } from "../config";
import type { Acervo } from "../dados/acervo";
import type { Guardados } from "../dados/guardados";
import type { ModoDaMesa } from "../dados/mesa";
import type { Playlists } from "../dados/playlists";
import type { Segredos } from "../dados/segredos";
import type { Motor, Reprodutor } from "../salas/motor";
import type { Bot } from "./bot";
import type { Paineis } from "./paineis";

export interface Estado {
  config: Config;
  acervo: Acervo;
  catalogo: CatalogoDoApp;
  mesa: ModoDaMesa;
  playlists: Playlists;
  colecoes: Guardados<Colecao>;
  filtros: Guardados<FiltroSalvo>;
  biblioteca: Biblioteca;
  youtube: YoutubeDados;
  segredos: Segredos;
  reprodutor: Reprodutor & { fechar?: () => void | Promise<void> };
  motor: Motor;
  paineis: Paineis;
  bot: Bot;
  /** Abre o link no navegador do sistema; false se não conseguiu. */
  abrirLink: (url: string) => boolean;
  /** A versão do yt-dlp em uso (null se não tem). */
  versaoDoYtdlp: () => string | null;
}

export const somDe = (estado: Estado) => (estado.config.semSom ? "simulado" : "local");
