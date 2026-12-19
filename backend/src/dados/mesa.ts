/** O modo Mesa ou Livre e as correções do mestre (mesa.json na pasta dele). A regra: frontend/src/navegador/imersao.ts. */

import { MESA_PADRAO, type EstadoDaMesa, type Modo } from "@painel/navegador/imersao";
import { registro, textoDoErro } from "../registro";
import { gravarJson, lerJson } from "./arquivos";

const log = registro("freddy.mesa");

export class ModoDaMesa {
  private atual: EstadoDaMesa;
  /** Avisa os painéis (api/servidor.ts). */
  aoMudar: () => void = () => {};

  constructor(readonly arquivo: string) {
    let salvo: Partial<EstadoDaMesa> = {};
    try {
      salvo = lerJson<Partial<EstadoDaMesa>>(arquivo, {});
    } catch (e) {
      log.aviso(`Não li o ${arquivo} (${textoDoErro(e)}): começo no modo Mesa.`);
    }
    this.atual = {
      modo: salvo.modo === "livre" ? "livre" : MESA_PADRAO.modo,
      aceitaCanto: salvo.aceitaCanto === true,
      correcoes: { ...salvo.correcoes },
    };
  }

  estado(): EstadoDaMesa {
    return this.atual;
  }

  mudar(mudanca: { modo?: Modo; aceitaCanto?: boolean }): EstadoDaMesa {
    return this.gravar({
      ...this.atual,
      ...(mudanca.modo !== undefined ? { modo: mudanca.modo } : {}),
      ...(mudanca.aceitaCanto !== undefined ? { aceitaCanto: mudanca.aceitaCanto } : {}),
    });
  }

  /** O mestre diz se essa música cabe na mesa; null volta pra regra. */
  corrigir(id: string, cabe: boolean | null): EstadoDaMesa {
    const { [id]: _, ...correcoes } = this.atual.correcoes;
    return this.gravar({ ...this.atual, correcoes: cabe === null ? correcoes : { ...correcoes, [id]: cabe } });
  }

  private gravar(novo: EstadoDaMesa): EstadoDaMesa {
    gravarJson(this.arquivo, novo);
    this.atual = novo;
    this.aoMudar();
    return novo;
  }
}
