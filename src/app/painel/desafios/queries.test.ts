vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererAcessoPainelOuRedirecionar: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFindManyDesafio, mockMarcacaoCount, mockParticipacaoCount } = vi.hoisted(() => ({
  mockFindManyDesafio: vi.fn(),
  mockMarcacaoCount: vi.fn(),
  mockParticipacaoCount: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    desafio: { findMany: mockFindManyDesafio },
    marcacaoItem: { count: mockMarcacaoCount },
    participacaoSurpresa: { count: mockParticipacaoCount },
  },
}));

import { listarDesafios } from "./queries";

describe("listarDesafios", () => {
  beforeEach(() => {
    mockFindManyDesafio.mockReset();
    mockMarcacaoCount.mockReset().mockResolvedValue(0);
    mockParticipacaoCount.mockReset().mockResolvedValue(0);
  });

  it("busca desafios com contagem de categorias, mais recentes primeiro", async () => {
    mockFindManyDesafio.mockResolvedValue([]);

    await listarDesafios();

    expect(mockFindManyDesafio).toHaveBeenCalledWith({
      orderBy: { dataInicio: "desc" },
      include: {
        _count: { select: { categorias: true } },
      },
    });
  });

  it("conta as comprovações pendentes (item + surpresa) só do desafio ativo", async () => {
    mockFindManyDesafio.mockResolvedValue([
      { id: "d2", ativo: true },
      { id: "d1", ativo: false },
    ]);
    mockMarcacaoCount.mockResolvedValue(2);
    mockParticipacaoCount.mockResolvedValue(1);

    const resultado = await listarDesafios();

    expect(resultado.map((d) => [d.id, d.comprovacoesPendentes])).toEqual([
      ["d2", 3],
      ["d1", 0],
    ]);
    expect(mockMarcacaoCount).toHaveBeenCalledTimes(1);
    expect(mockMarcacaoCount).toHaveBeenCalledWith({
      where: { validado: false, item: { categoria: { desafioId: "d2" } } },
    });
    expect(mockParticipacaoCount).toHaveBeenCalledWith({
      where: { validado: false, desafioSurpresa: { desafioId: "d2" } },
    });
  });
});
