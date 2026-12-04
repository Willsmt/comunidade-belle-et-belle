vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererAcessoPainelOuRedirecionar: vi.fn(),
}));

import { afterEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { limparBanco } from "@/test-utils/db";
import { listarDesafios } from "./queries";

afterEach(async () => {
  await limparBanco();
});

describe("listarDesafios (Postgres real)", () => {
  it("lista desafios com a contagem de categorias, mais recentes primeiro", async () => {
    const antigo = await prisma.desafio.create({
      data: {
        titulo: "Edição 1",
        dataInicio: new Date("2026-01-01"),
        dataFim: new Date("2026-01-30"),
        ativo: false,
      },
    });
    const recente = await prisma.desafio.create({
      data: {
        titulo: "Edição 2",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
      },
    });
    const categoria = await prisma.categoriaDesafio.create({
      data: { desafioId: recente.id, nome: "Pele", cor: "#f5c" },
    });
    await prisma.itemDesafio.create({
      data: { categoriaId: categoria.id, descricao: "Hidratar", pontos: 5 },
    });

    const resultado = await listarDesafios();

    expect(resultado.map((d) => d.id)).toEqual([recente.id, antigo.id]);
    expect(resultado[0]?._count.categorias).toBe(1);
    expect(resultado[1]?._count.categorias).toBe(0);
  });

  it("conta comprovações pendentes de item e de surpresa do desafio ativo", async () => {
    const cliente = await prisma.user.create({
      data: { email: "c@x.com", status: "ATIVO" },
    });
    const ativo = await prisma.desafio.create({
      data: {
        titulo: "Ativo",
        dataInicio: new Date("2026-11-01"),
        dataFim: new Date("2026-11-30"),
        ativo: true,
      },
    });
    const encerrado = await prisma.desafio.create({
      data: {
        titulo: "Encerrado",
        dataInicio: new Date("2026-10-01"),
        dataFim: new Date("2026-10-30"),
        ativo: false,
      },
    });
    for (const desafio of [ativo, encerrado]) {
      const categoria = await prisma.categoriaDesafio.create({
        data: { desafioId: desafio.id, nome: "Treino", cor: "#f5c" },
      });
      const item = await prisma.itemDesafio.create({
        data: { categoriaId: categoria.id, descricao: "Academia", pontos: 10, exigeFoto: true },
      });
      await prisma.marcacaoItem.createMany({
        data: [
          { itemId: item.id, clienteId: cliente.id, data: new Date("2026-11-02"), validado: false },
          { itemId: item.id, clienteId: cliente.id, data: new Date("2026-11-03"), validado: false },
          { itemId: item.id, clienteId: cliente.id, data: new Date("2026-11-04"), validado: true },
        ],
      });
      const surpresa = await prisma.desafioSurpresa.create({
        data: { desafioId: desafio.id, titulo: "Corrida", pontos: 50 },
      });
      await prisma.participacaoSurpresa.create({
        data: { desafioSurpresaId: surpresa.id, clienteId: cliente.id, validado: false },
      });
    }

    const resultado = await listarDesafios();

    expect(resultado.map((d) => [d.titulo, d.comprovacoesPendentes])).toEqual([
      ["Ativo", 3],
      ["Encerrado", 0],
    ]);
  });
});
