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
      regra: salvo.regra?.trim() || MESA_PADRAO.regra,
      correcoes: { ...salvo.correcoes },
    };
  }

  estado(): EstadoDaMesa {
    return this.atual;
  }

  mudar(mudanca: { modo?: Modo; regra?: string }): EstadoDaMesa {
    return this.gravar({
      ...this.atual,
      ...(mudanca.modo !== undefined ? { modo: mudanca.modo } : {}),
      // Regra vazia volta pra de fábrica: "cabe tudo" já é o modo Livre.
      ...(mudanca.regra !== undefined ? { regra: mudanca.regra.trim() || MESA_PADRAO.regra } : {}),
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
