import { Calopsita } from "./Calopsita";
import "./telaDeAbertura.css";

/** O que a tela mostra antes do painel abrir (o painel só abre com o Freddy). */
export type SituacaoDaAbertura = "ligando" | "sem-freddy" | "versao-diferente";

const PASTA_DO_LOG = navigator.userAgent.includes("Windows")
  ? "%APPDATA%\\Freddy\\freddy.log"
  : navigator.userAgent.includes("Mac")
    ? "~/Library/Application Support/Freddy/freddy.log"
    : "~/.local/share/Freddy/freddy.log";

export function TelaDeAbertura({
  situacao,
  painel,
  backend,
}: {
  situacao: SituacaoDaAbertura;
  painel?: string;
  backend?: string;
}) {
  return (
    <div className="tela-abertura" role={situacao === "ligando" ? "status" : "alert"}>
      <Calopsita tamanho={140} />
      {situacao === "ligando" && (
        <>
          <h2>Ligando o Freddy…</h2>
          <p>Ele leva uns segundos pra acordar.</p>
        </>
      )}
      {situacao === "sem-freddy" && (
        <>
          <h2>O Freddy não ligou 😕</h2>
          <p>Feche o app e abra de novo.</p>
          <p className="tela-abertura-miudo">
            Se continuar, o motivo fica escrito em <code>{PASTA_DO_LOG}</code>.
          </p>
          <BotaoTentarDeNovo />
        </>
      )}
      {situacao === "versao-diferente" && (
        <>
          <h2>Tem outro Freddy ligado</h2>
          <p>
            Este app é a versão <strong>{painel}</strong>, mas quem respondeu foi um Freddy <strong>{backend}</strong>.
          </p>
          <p>Feche o outro Freddy (outro app aberto ou o freddy.sh) e abra este de novo.</p>
          <BotaoTentarDeNovo />
        </>
      )}
    </div>
  );
}

function BotaoTentarDeNovo() {
  return (
    <button className="botao destaque" onClick={() => location.reload()}>
      Tentar de novo
    </button>
  );
}
