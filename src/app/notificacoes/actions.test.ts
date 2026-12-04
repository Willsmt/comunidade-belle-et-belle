// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/actions/executar-action";

const {
  mockRequererSessao,
  mockCount,
  mockFindFirst,
  mockUpdate,
  mockUpdateMany,
  mockRedirect,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockRequererSessao: vi.fn(),
  mockCount: vi.fn(),
  mockFindFirst: vi.fn(),
  mockUpdate: vi.fn(),
  mockUpdateMany: vi.fn(),
  mockRedirect: vi.fn((destino: string) => {
    throw new Error(`NEXT_REDIRECT:${destino}`);
  }),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/requerer-acesso-painel", () => ({ requererSessao: mockRequererSessao }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    notificacao: {
      count: mockCount,
      findFirst: mockFindFirst,
      update: mockUpdate,
      updateMany: mockUpdateMany,
    },
  },
}));
vi.mock("next/navigation", () => ({ redirect: mockRedirect }));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));

import { abrirNotificacao, contarNotificacoesNaoLidas, marcarTodasComoLidas } from "./actions";

const sessao = { user: { id: "u1" } };

beforeEach(() => {
  for (const m of [mockRequererSessao, mockCount, mockFindFirst, mockUpdate, mockUpdateMany, mockRevalidatePath]) {
    m.mockReset();
  }
  mockRedirect.mockClear();
});

describe("contarNotificacoesNaoLidas", () => {
  it("conta só as não lidas da usuária da sessão", async () => {
    mockRequererSessao.mockResolvedValue(sessao);
    mockCount.mockResolvedValue(4);
    await expect(contarNotificacoesNaoLidas()).resolves.toBe(4);
    expect(mockCount).toHaveBeenCalledWith({ where: { destinatarioId: "u1", lidaEm: null } });
  });

  it("sem sessão ativa devolve 0 sem consultar o banco", async () => {
    mockRequererSessao.mockRejectedValue(new AppError("Acesso negado"));
    await expect(contarNotificacoesNaoLidas()).resolves.toBe(0);
    expect(mockCount).not.toHaveBeenCalled();
  });
});

describe("abrirNotificacao", () => {
  it("marca como lida e redireciona pro link", async () => {
    mockRequererSessao.mockResolvedValue(sessao);
    mockFindFirst.mockResolvedValue({ id: "n1", link: "/feed#post-p1", lidaEm: null });
    mockUpdate.mockResolvedValue({});

    await expect(abrirNotificacao("n1")).rejects.toThrow("NEXT_REDIRECT:/feed#post-p1");
    expect(mockFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "n1", destinatarioId: "u1" } }),
    );
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "n1" },
      data: { lidaEm: expect.any(Date) },
    });
  });

  it("já lida: só redireciona, sem escrever", async () => {
    mockRequererSessao.mockResolvedValue(sessao);
    mockFindFirst.mockResolvedValue({ id: "n1", link: "/cliente/planos", lidaEm: new Date() });

    await expect(abrirNotificacao("n1")).rejects.toThrow("NEXT_REDIRECT:/cliente/planos");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("notificação de outra pessoa (ou inexistente) volta pra lista sem marcar nada", async () => {
    mockRequererSessao.mockResolvedValue(sessao);
    mockFindFirst.mockResolvedValue(null);

    await expect(abrirNotificacao("n-de-outra")).rejects.toThrow("NEXT_REDIRECT:/notificacoes");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it.each(["https://evil.com", "//evil.com", "/\\evil.com"])(
    "link gravado fora do padrão (%s) não vira redirect externo",
    async (link) => {
      mockRequererSessao.mockResolvedValue(sessao);
      mockFindFirst.mockResolvedValue({ id: "n1", link, lidaEm: new Date() });

      await expect(abrirNotificacao("n1")).rejects.toThrow("NEXT_REDIRECT:/notificacoes");
    },
  );
});

describe("marcarTodasComoLidas", () => {
  it("marca só as não lidas da usuária da sessão", async () => {
    mockRequererSessao.mockResolvedValue(sessao);
    mockUpdateMany.mockResolvedValue({ count: 3 });

    await marcarTodasComoLidas();

    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: { destinatarioId: "u1", lidaEm: null },
      data: { lidaEm: expect.any(Date) },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/notificacoes");
  });
});
