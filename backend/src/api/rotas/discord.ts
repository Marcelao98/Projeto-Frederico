/** O bot do Discord: token, entrar/sair da call, assobio de teste, ouvir aqui. */

import { ErroDoBot } from "../bot";
import type { Estado } from "../estado";
import { ErroHttp, type Rotas } from "../http";
import { Invalido, booleano, objeto, texto } from "../validar";

async function ou409<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof ErroDoBot) throw new ErroHttp(409, e.message);
    throw e;
  }
}

export function rotasDoDiscord(rotas: Rotas, estado: Estado): void {
  const { bot, segredos } = estado;

  rotas.get("/discord", () => bot.estado());

  rotas.put("/discord/token", async (pedido) => {
    const token = texto(objeto(await pedido.json()), "token", { min: 20, max: 200 });
    if (segredos.doAmbiente) throw new ErroHttp(409, "o token vem da variável FREDDY_DISCORD_TOKEN; troque lá");
    segredos.guardar(token);
    await bot.conectar(token);
    return bot.estado();
  });

  rotas.post("/discord/religar", async () => {
    if (segredos.token() === null) throw new ErroHttp(409, "não tem token guardado");
    await bot.ligar();
    return bot.estado();
  });

  rotas.delete("/discord/token", async () => {
    await bot.desconectar();
    if (!segredos.doAmbiente) segredos.esquecer();
    return bot.estado();
  });

  rotas.post("/discord/entrar", async (pedido) => {
    const canalId = texto(objeto(await pedido.json()), "canalId");
    if (!/^\d{5,25}$/.test(canalId)) throw new Invalido("body.canalId", "não parece um id de canal do Discord");
    await ou409(() => bot.entrar(canalId));
    return bot.estado();
  });

  rotas.post("/discord/sair", async () => {
    await bot.sair();
    return bot.estado();
  });

  // O teste da call: o Frederico assobia só pelo Discord (o PC fica mudo).
  rotas.post("/discord/assobio", async () => {
    await ou409(() => bot.assobiar());
    return bot.estado();
  });

  rotas.put("/discord/ouvir-aqui", async (pedido) => {
    bot.definirOuvirAqui(booleano(objeto(await pedido.json()), "ligado"));
    return bot.estado();
  });
}
