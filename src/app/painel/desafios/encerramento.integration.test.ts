import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { encerrarDesafio, reabrirDesafio } from "./actions";

afterEach(async () => {
  await limparBanco();
});

async function avisosDeEncerramento() {
  return prisma.notificacao.findMany({
    where: { tipo: "DESAFIO_ENCERRADO" },
    orderBy: { destinatarioId: "asc" },
    select: {
      destinatarioId: true,
      chaveAgrupamento: true,
      quantidade: true,
      lidaEm: true,
      atualizadoEm: true,
    },
  });
}

describe("encerrar → reabrir → encerrar (Postgres real)", () => {
  it("deixa uma notificação DESAFIO_ENCERRADO por cliente, de novo não lida, e reabre o aviso da jornada", async () => {
    const gestora = await prisma.user.create({
      data: { email: "gestora@x.com", status: "ATIVO", papeis: { create: { papel: "GESTORA" } } },
    });
    mockAuth.mockResolvedValue({ user: { id: gestora.id, status: "ATIVO", papeis: ["GESTORA"] } });

    const [ana, bia] = await Promise.all(
      ["ana", "bia"].map((nome) =>
        prisma.user.create({
          data: { email: `${nome}@x.com`, status: "ATIVO", papeis: { create: { papel: "CLIENTE" } } },
        }),
      ),
    );
    const desafio = await prisma.desafio.create({
      data: {
        titulo: "Glow Up",
        dataInicio: new Date("2026-11-01"),
        dataFim: new Date("2026-11-30"),
        ativo: true,
      },
    });
    const chave = `desafio-encerrado:${desafio.id}`;

    await encerrarDesafio(desafio.id);
    // Fora de uma requisição o agendarNotificacao roda na hora, sem esperar.
    await vi.waitFor(async () => expect(await avisosDeEncerramento()).toHaveLength(2));

    // Ana leu o aviso e fechou o card de encerramento.
    const primeiroAviso = await prisma.notificacao.findUniqueOrThrow({
      where: { destinatarioId_chaveAgrupamento: { destinatarioId: ana.id, chaveAgrupamento: chave } },
    });
    await prisma.notificacao.update({
      where: { id: primeiroAviso.id },
      data: { lidaEm: new Date() },
    });
    await prisma.jornadaDesafio.create({
      data: { desafioId: desafio.id, clienteId: ana.id, avisoEncerramentoVisto: true },
    });

    await reabrirDesafio(desafio.id);
    expect(
      await prisma.jornadaDesafio.findUniqueOrThrow({
        where: { desafioId_clienteId: { desafioId: desafio.id, clienteId: ana.id } },
        select: { avisoEncerramentoVisto: true },
      }),
    ).toEqual({ avisoEncerramentoVisto: false });

    // Carla foi aprovada enquanto o desafio estava reaberto.
    const carla = await prisma.user.create({
      data: { email: "carla@x.com", status: "ATIVO", papeis: { create: { papel: "CLIENTE" } } },
    });

    await encerrarDesafio(desafio.id);

    await vi.waitFor(async () => {
      const avisos = await avisosDeEncerramento();
      expect(avisos.map((aviso) => aviso.destinatarioId)).toEqual(
        [ana.id, bia.id, carla.id].sort(),
      );
      for (const aviso of avisos) {
        expect(aviso).toMatchObject({ chaveAgrupamento: chave, quantidade: 1, lidaEm: null });
      }
      const avisoDaAna = avisos.find((aviso) => aviso.destinatarioId === ana.id);
      // Subiu pro topo: a lista de notificações ordena por atualizadoEm.
      expect(avisoDaAna!.atualizadoEm.getTime()).toBeGreaterThan(
        primeiroAviso.atualizadoEm.getTime(),
      );
    });
  });
});
