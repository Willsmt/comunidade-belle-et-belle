// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreate, mockCreateMany, mockFindUnique, mockUpdate } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockCreateMany: vi.fn(),
  mockFindUnique: vi.fn(),
  mockUpdate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    notificacao: {
      create: mockCreate,
      createMany: mockCreateMany,
      findUnique: mockFindUnique,
      update: mockUpdate,
    },
  },
}));

import { notificar, notificarAgrupado, notificarVarios } from "./notificar";

let mockConsoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  for (const m of [mockCreate, mockCreateMany, mockFindUnique, mockUpdate]) {
    m.mockReset().mockResolvedValue({});
  }
  mockConsoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  mockConsoleError.mockRestore();
});

describe("notificar", () => {
  it("cria a notificação pro destinatário", async () => {
    await notificar({
      destinatarioId: "u1",
      tipo: "COMENTARIO_NO_POST",
      link: "/feed#post-1",
      atorId: "u2",
    });
    expect(mockCreate).toHaveBeenCalledWith({
      data: { destinatarioId: "u1", tipo: "COMENTARIO_NO_POST", link: "/feed#post-1", atorId: "u2" },
    });
  });

  it("não notifica a própria ação", async () => {
    await notificar({ destinatarioId: "u1", tipo: "COMENTARIO_NO_POST", link: "/feed", atorId: "u1" });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "feed"])(
    "recusa link que não é rota interna (%s) sem lançar",
    async (link) => {
      await expect(
        notificar({ destinatarioId: "u1", tipo: "NOVO_DESAFIO", link }),
      ).resolves.toBeUndefined();
      expect(mockCreate).not.toHaveBeenCalled();
      expect(mockConsoleError).toHaveBeenCalled();
    },
  );

  it("falha no banco vira log, sem derrubar quem chamou", async () => {
    mockCreate.mockRejectedValue(new Error("banco fora"));
    await expect(
      notificar({ destinatarioId: "u1", tipo: "PLANO_RECEBIDO", link: "/cliente/planos" }),
    ).resolves.toBeUndefined();
    expect(mockConsoleError).toHaveBeenCalled();
  });
});

describe("notificarVarios", () => {
  it("remove duplicados e quem causou, num único createMany", async () => {
    await notificarVarios(["u1", "u2", "u1", "autora"], {
      tipo: "POST_EM_DESTAQUE",
      link: "/feed",
      atorId: "autora",
    });
    expect(mockCreateMany).toHaveBeenCalledTimes(1);
    expect(mockCreateMany).toHaveBeenCalledWith({
      data: [
        { destinatarioId: "u1", tipo: "POST_EM_DESTAQUE", link: "/feed", atorId: "autora" },
        { destinatarioId: "u2", tipo: "POST_EM_DESTAQUE", link: "/feed", atorId: "autora" },
      ],
    });
  });

  it("sem destinatários não toca no banco", async () => {
    await notificarVarios(["autora"], { tipo: "NOVO_DESAFIO", link: "/cliente/desafios", atorId: "autora" });
    await notificarVarios([], { tipo: "NOVO_DESAFIO", link: "/cliente/desafios" });
    expect(mockCreateMany).not.toHaveBeenCalled();
  });
});

describe("notificarAgrupado", () => {
  const dados = {
    destinatarioId: "u1",
    tipo: "CURTIDA_NO_POST" as const,
    link: "/feed#post-1",
    atorId: "u2",
    chaveAgrupamento: "curtida:post-1",
  };
  const chave = { destinatarioId_chaveAgrupamento: { destinatarioId: "u1", chaveAgrupamento: "curtida:post-1" } };

  it("cria quando ainda não existe", async () => {
    mockFindUnique.mockResolvedValue(null);
    await notificarAgrupado(dados);
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        destinatarioId: "u1",
        tipo: "CURTIDA_NO_POST",
        link: "/feed#post-1",
        atorId: "u2",
        chaveAgrupamento: "curtida:post-1",
      },
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("incrementa e troca o ator quando a existente não foi lida", async () => {
    mockFindUnique.mockResolvedValue({ lidaEm: null });
    await notificarAgrupado(dados);
    expect(mockUpdate).toHaveBeenCalledWith({
      where: chave,
      data: { quantidade: { increment: 1 }, atorId: "u2" },
    });
  });

  it("recomeça em 1 e volta a ficar não lida quando a existente já foi lida", async () => {
    mockFindUnique.mockResolvedValue({ lidaEm: new Date() });
    await notificarAgrupado(dados);
    expect(mockUpdate).toHaveBeenCalledWith({
      where: chave,
      data: { quantidade: 1, lidaEm: null, atorId: "u2" },
    });
  });

  it("não notifica a própria curtida", async () => {
    await notificarAgrupado({ ...dados, atorId: "u1" });
    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });
});
