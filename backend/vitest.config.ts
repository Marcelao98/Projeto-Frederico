import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// A lógica pura (pedido, busca, fila, motor) é a mesma do painel: um código só,
// lido direto de frontend/src. Ver src/salas/motor.ts.
const painel = fileURLToPath(new URL("../frontend/src", import.meta.url));
const contrato = fileURLToPath(new URL("./src/salas", import.meta.url));

export default defineConfig({
  resolve: { alias: { "@painel": painel, "@contrato": contrato } },
  test: { environment: "node", include: ["src/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 30_000 }, // com o PC cheio, ligar o Freddy de teste passa de 10 s
});
