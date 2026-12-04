import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";
import { notificarAgrupado } from "./notificar";

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  consoleError.mockRestore();
  await limparBanco();
});

async function criarPessoas(quantas: number) {
  const autora = await prisma.user.create({ data: { email: "autora@x.com", status: "ATIVO" } });
  const atores = await Promise.all(
    Array.from({ length: quantas }, (_, i) =>
      prisma.user.create({ data: { email: `fa${i}@x.com`, status: "ATIVO" } }),
    ),
  );
  return { autora, atores };
}

const curtida = (destinatarioId: string, atorId: string) =>
  notificarAgrupado({
    destinatarioId,
    tipo: "CURTIDA_NO_POST",
    link: "/feed/post-1",
    atorId,
    chaveAgrupamento: "curtida:post-1",
  });

async function notificacoes() {
  return prisma.notificacao.findMany({ select: { quantidade: true, lidaEm: true } });
}

describe("notificarAgrupado sob concorrência (Postgres real)", () => {
  it("curtidas simultâneas na primeira notificação somam todas, sem erro", async () => {
    const { autora, atores } = await criarPessoas(5);

    await Promise.all(atores.map((ator) => curtida(autora.id, ator.id)));

    expect(await notificacoes()).toEqual([{ quantidade: 5, lidaEm: null }]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("curtidas simultâneas depois de lida recomeçam a contagem e somam todas", async () => {
    const { autora, atores } = await criarPessoas(3);
    await curtida(autora.id, atores[0]!.id);
    await prisma.notificacao.updateMany({ data: { quantidade: 7, lidaEm: new Date() } });

    await Promise.all(atores.map((ator) => curtida(autora.id, ator.id)));

    expect(await notificacoes()).toEqual([{ quantidade: 3, lidaEm: null }]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("não lida continua somando a partir do que já tinha", async () => {
    const { autora, atores } = await criarPessoas(2);
    await curtida(autora.id, atores[0]!.id);

    await curtida(autora.id, atores[1]!.id);

    expect(await notificacoes()).toEqual([{ quantidade: 2, lidaEm: null }]);
  });
});
