// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockMarcacoes, mockParticipacoes } = vi.hoisted(() => ({
  mockMarcacoes: vi.fn(),
  mockParticipacoes: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    marcacaoItem: { findMany: mockMarcacoes },
    participacaoSurpresa: { findMany: mockParticipacoes },
  },
}));

import { calcularPontuacao, comPosicoes } from "./pontuacao";

const marcacao = (clienteId: string, pontos: number) => ({ clienteId, item: { pontos } });
const surpresa = (clienteId: string, pontos: number) => ({ clienteId, desafioSurpresa: { pontos } });

beforeEach(() => {
  mockMarcacoes.mockReset().mockResolvedValue([]);
  mockParticipacoes.mockReset().mockResolvedValue([]);
});

describe("calcularPontuacao", () => {
  it("geral: soma marcações validadas e desafio surpresa validado", async () => {
    mockMarcacoes.mockResolvedValue([marcacao("ana", 10), marcacao("bia", 15), marcacao("ana", 10)]);
    mockParticipacoes.mockResolvedValue([surpresa("ana", 5)]);

    await expect(calcularPontuacao("d1")).resolves.toEqual([
      { clienteId: "ana", pontos: 25 },
      { clienteId: "bia", pontos: 15 },
    ]);
    expect(mockMarcacoes).toHaveBeenCalledWith(
      expect.objectContaining({ where: { validado: true, item: { categoria: { desafioId: "d1" } } } }),
    );
    expect(mockParticipacoes).toHaveBeenCalledWith(
      expect.objectContaining({ where: { validado: true, desafioSurpresa: { desafioId: "d1" } } }),
    );
  });

  it("surpresa pode virar o primeiro lugar no geral (o caso do bug do emblema)", async () => {
    mockMarcacoes.mockResolvedValue([marcacao("ana", 20), marcacao("bia", 15)]);
    mockParticipacoes.mockResolvedValue([surpresa("bia", 10)]);

    const [primeira] = await calcularPontuacao("d1");
    expect(primeira).toEqual({ clienteId: "bia", pontos: 25 });
  });

  it("semanal: filtra a data e não conta desafio surpresa", async () => {
    const inicio = new Date("2026-12-07");
    const fim = new Date("2026-12-13");
    mockMarcacoes.mockResolvedValue([marcacao("ana", 10)]);

    await expect(calcularPontuacao("d1", { inicio, fim })).resolves.toEqual([
      { clienteId: "ana", pontos: 10 },
    ]);
    expect(mockMarcacoes).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ data: { gte: inicio, lte: fim } }),
      }),
    );
    expect(mockParticipacoes).not.toHaveBeenCalled();
  });

  it("empate em pontos sai em ordem determinística", async () => {
    mockMarcacoes.mockResolvedValue([marcacao("carla", 10), marcacao("ana", 10), marcacao("bia", 10)]);

    const ordem = (await calcularPontuacao("d1")).map((linha) => linha.clienteId);
    expect(ordem).toEqual(["ana", "bia", "carla"]);
  });
});

describe("comPosicoes", () => {
  it("empate divide a posição e pula as seguintes", () => {
    expect(
      comPosicoes([
        { clienteId: "a", pontos: 30 },
        { clienteId: "b", pontos: 30 },
        { clienteId: "c", pontos: 20 },
        { clienteId: "d", pontos: 10 },
        { clienteId: "e", pontos: 10 },
      ]).map((linha) => linha.posicao),
    ).toEqual([1, 1, 3, 4, 4]);
  });

  it("lista vazia continua vazia", () => {
    expect(comPosicoes([])).toEqual([]);
  });
});
