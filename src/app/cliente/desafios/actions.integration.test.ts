import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { salvarReflexao } from "./actions";

afterEach(async () => {
  await limparBanco();
});

function formulario(campos: Record<string, string>) {
  const formData = new FormData();
  for (const [chave, valor] of Object.entries(campos)) formData.set(chave, valor);
  return formData;
}

async function criarCenario() {
  const cliente = await prisma.user.create({
    data: { email: "cliente@x.com", status: "ATIVO", name: "Cliente" },
  });
  mockAuth.mockResolvedValue({ user: { id: cliente.id, status: "ATIVO", papeis: ["CLIENTE"] } });
  const desafio = await prisma.desafio.create({
    data: {
      titulo: "Glow Up",
      dataInicio: new Date("2026-07-01"),
      dataFim: new Date("2026-07-30"),
      ativo: false,
    },
  });
  return { cliente, desafio };
}

function lerJornada(desafioId: string, clienteId: string) {
  return prisma.jornadaDesafio.findUnique({
    where: { desafioId_clienteId: { desafioId, clienteId } },
  });
}

describe("salvarReflexao (Postgres real)", () => {
  it("grava as respostas até 280 caracteres, com quebra de linha normalizada", async () => {
    const { cliente, desafio } = await criarCenario();
    const limite = "a".repeat(280);

    await salvarReflexao(
      formulario({ reflexaoMudou: limite, reflexaoOrgulho: "linha 1\r\nlinha 2" }),
    );

    const jornada = await lerJornada(desafio.id, cliente.id);
    expect(jornada?.reflexaoMudou).toBe(limite);
    expect(jornada?.reflexaoOrgulho).toBe("linha 1\nlinha 2");
    expect(jornada?.reflexaoContinuar).toBeNull();
  });

  it("rejeita acima do limite sem tocar na reflexão antiga, e salva depois de encurtar", async () => {
    const { cliente, desafio } = await criarCenario();
    const antiga = "b".repeat(400);
    await prisma.jornadaDesafio.create({
      data: {
        desafioId: desafio.id,
        clienteId: cliente.id,
        reflexaoMudou: antiga,
        reflexaoOrgulho: "Orgulho",
      },
    });

    await expect(
      salvarReflexao(formulario({ reflexaoMudou: antiga, reflexaoOrgulho: "Novo orgulho" })),
    ).rejects.toThrow("passou de 280 caracteres");

    const intacta = await lerJornada(desafio.id, cliente.id);
    expect(intacta?.reflexaoMudou).toBe(antiga);
    expect(intacta?.reflexaoOrgulho).toBe("Orgulho");

    await salvarReflexao(
      formulario({ reflexaoMudou: antiga.slice(0, 280), reflexaoOrgulho: "Novo orgulho" }),
    );

    const atualizada = await lerJornada(desafio.id, cliente.id);
    expect(atualizada?.reflexaoMudou).toBe(antiga.slice(0, 280));
    expect(atualizada?.reflexaoOrgulho).toBe("Novo orgulho");
  });
});
