import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, mockDesafioFindFirst, mockObterDesempenho } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockDesafioFindFirst: vi.fn(),
  mockObterDesempenho: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    desafio: { findFirst: mockDesafioFindFirst },
    jornadaDesafio: { findUnique: vi.fn().mockResolvedValue(null) },
  },
}));
vi.mock("@/lib/storage/jornada-desafio", () => ({
  gerarUrlAssinada: vi.fn(),
}));
vi.mock("./desempenho", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./desempenho")>()),
  obterDesempenhoNoDesafio: mockObterDesempenho,
}));

import { GET } from "./route";

describe("GET /cliente/desafios/poster", () => {
  beforeEach(() => {
    mockAuth.mockReset();
    mockDesafioFindFirst.mockReset();
  });

  it("retorna 401 sem sessão", async () => {
    mockAuth.mockResolvedValue(null);

    const resposta = await GET();

    expect(resposta.status).toBe(401);
    expect(mockDesafioFindFirst).not.toHaveBeenCalled();
  });

  it("retorna 404 quando não há desafio encerrado", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue(null);

    const resposta = await GET();

    expect(resposta.status).toBe(404);
  });

  it("retorna 200 com image/png e o desempenho do desafio do pôster", async () => {
    const desafio = {
      id: "d1",
      titulo: "Glow Up",
      dataInicio: new Date("2026-07-01"),
      dataFim: new Date("2026-07-30"),
      ativo: false,
    };
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue(desafio);
    mockObterDesempenho.mockResolvedValue({
      pontos: 412,
      posicao: { lugar: 2, de: 27 },
      diasAtivos: 26,
      totalDias: 30,
      itensFeitos: 104,
      emblemas: [
        { nome: "Campeã da Semana", icone: "Trophy", vezes: 2 },
        { nome: "Hidratação Impecável d…", icone: null, vezes: 1 },
        { nome: "Maratonista da Autoest…", icone: "Heart", vezes: 1 },
        { nome: "Combo Perfeito", icone: "Sparkles", vezes: 1 },
      ],
      emblemasRestantes: 3,
    });

    const resposta = await GET();
    const bytes = new Uint8Array(await resposta.arrayBuffer());

    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("content-type")).toBe("image/png");
    expect([...bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(mockObterDesempenho).toHaveBeenCalledWith(desafio, "cliente-1");
  }, 30000);
});
