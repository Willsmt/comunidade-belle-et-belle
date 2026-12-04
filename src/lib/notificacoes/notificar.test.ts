// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCreate,
  mockCreateMany,
  mockUpdateMany,
  mockUpsert,
  mockTransaction,
  mockUserFindMany,
} = vi.hoisted(() => ({
  mockUpdateMany: vi.fn(),
  mockUpsert: vi.fn(),
  mockTransaction: vi.fn(),
  mockUserFindMany: vi.fn(),
  mockCreate: vi.fn(),
  mockCreateMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findMany: mockUserFindMany },
    notificacao: {
      create: mockCreate,
      createMany: mockCreateMany,
      updateMany: mockUpdateMany,
      upsert: mockUpsert,
    },
    $transaction: mockTransaction,
  },
}));

import {
  notificar,
  notificarAgrupado,
  notificarClientesAtivas,
  notificarClientesAtivasPorChave,
  notificarGestao,
  notificarVarios,
} from "./notificar";

let mockConsoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  for (const m of [mockCreate, mockCreateMany, mockUpdateMany, mockUpsert, mockUserFindMany]) {
    m.mockReset().mockResolvedValue({});
  }
  mockTransaction.mockReset().mockImplementation((ops: unknown[]) => Promise.all(ops));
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
    link: "/feed/post-1",
    atorId: "u2",
    chaveAgrupamento: "curtida:post-1",
  };

  it("sem ler antes: recomeça a já lida e faz upsert com increment, na mesma transação", async () => {
    await notificarAgrupado(dados);

    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockTransaction.mock.calls[0]![0]).toHaveLength(2);
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: { destinatarioId: "u1", chaveAgrupamento: "curtida:post-1", lidaEm: { not: null } },
      data: { quantidade: 0, lidaEm: null },
    });
    expect(mockUpsert).toHaveBeenCalledWith({
      where: { destinatarioId_chaveAgrupamento: { destinatarioId: "u1", chaveAgrupamento: "curtida:post-1" } },
      create: {
        destinatarioId: "u1",
        tipo: "CURTIDA_NO_POST",
        link: "/feed/post-1",
        atorId: "u2",
        chaveAgrupamento: "curtida:post-1",
      },
      update: { quantidade: { increment: 1 }, atorId: "u2" },
    });
  });

  it("não notifica a própria curtida", async () => {
    await notificarAgrupado({ ...dados, atorId: "u1" });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("falha no banco vira log, sem derrubar quem chamou", async () => {
    mockTransaction.mockRejectedValue(new Error("banco fora"));
    await expect(notificarAgrupado(dados)).resolves.toBeUndefined();
    expect(mockConsoleError).toHaveBeenCalled();
  });

  it("link externo vira log, sem escrever", async () => {
    await notificarAgrupado({ ...dados, link: "https://fora.com" });
    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockConsoleError).toHaveBeenCalled();
  });
});

describe("notificarClientesAtivas", () => {
  it("busca só clientes ativas e notifica todas, menos quem causou", async () => {
    mockUserFindMany.mockResolvedValue([{ id: "c1" }, { id: "autora" }, { id: "c2" }]);
    await notificarClientesAtivas({ tipo: "NOVO_DESAFIO", link: "/cliente/desafios", atorId: "autora" });
    expect(mockUserFindMany).toHaveBeenCalledWith({
      where: { status: "ATIVO", papeis: { some: { papel: "CLIENTE" } } },
      select: { id: true },
    });
    expect(mockCreateMany).toHaveBeenCalledWith({
      data: [
        { destinatarioId: "c1", tipo: "NOVO_DESAFIO", link: "/cliente/desafios", atorId: "autora" },
        { destinatarioId: "c2", tipo: "NOVO_DESAFIO", link: "/cliente/desafios", atorId: "autora" },
      ],
    });
  });

  it("falha na busca vira log, sem derrubar quem chamou", async () => {
    mockUserFindMany.mockRejectedValue(new Error("banco fora"));
    await expect(
      notificarClientesAtivas({ tipo: "NOVO_DESAFIO", link: "/cliente/desafios" }),
    ).resolves.toBeUndefined();
    expect(mockCreateMany).not.toHaveBeenCalled();
    expect(mockConsoleError).toHaveBeenCalled();
  });
});

describe("notificarClientesAtivasPorChave", () => {
  const base = {
    tipo: "DESAFIO_ENCERRADO" as const,
    link: "/cliente/desafios",
    chaveAgrupamento: "desafio-encerrado:d1",
  };

  it("reaviva quem já tem a chave e cria só pra quem não tem, numa transação", async () => {
    mockUserFindMany.mockResolvedValue([{ id: "c1" }, { id: "c2" }]);

    await notificarClientesAtivasPorChave(base);

    expect(mockUserFindMany).toHaveBeenCalledWith({
      where: { status: "ATIVO", papeis: { some: { papel: "CLIENTE" } } },
      select: { id: true },
    });
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: { destinatarioId: { in: ["c1", "c2"] }, chaveAgrupamento: "desafio-encerrado:d1" },
      data: {
        tipo: "DESAFIO_ENCERRADO",
        link: "/cliente/desafios",
        quantidade: 1,
        lidaEm: null,
        atualizadoEm: expect.any(Date),
      },
    });
    expect(mockCreateMany).toHaveBeenCalledWith({
      data: [
        { destinatarioId: "c1", tipo: "DESAFIO_ENCERRADO", link: "/cliente/desafios", chaveAgrupamento: "desafio-encerrado:d1" },
        { destinatarioId: "c2", tipo: "DESAFIO_ENCERRADO", link: "/cliente/desafios", chaveAgrupamento: "desafio-encerrado:d1" },
      ],
      skipDuplicates: true,
    });
  });

  it("sem clientes ativas, não escreve nada", async () => {
    mockUserFindMany.mockResolvedValue([]);

    await notificarClientesAtivasPorChave(base);

    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("link externo vira log e não grava nada", async () => {
    await expect(
      notificarClientesAtivasPorChave({ ...base, link: "https://fora.exemplo" }),
    ).resolves.toBeUndefined();
    expect(mockUserFindMany).not.toHaveBeenCalled();
    expect(mockConsoleError).toHaveBeenCalled();
  });

  it("falha na escrita vira log, sem derrubar quem chamou", async () => {
    mockUserFindMany.mockResolvedValue([{ id: "c1" }]);
    mockTransaction.mockRejectedValue(new Error("banco fora"));

    await expect(notificarClientesAtivasPorChave(base)).resolves.toBeUndefined();
    expect(mockConsoleError).toHaveBeenCalled();
  });
});

describe("notificarGestao", () => {
  it("busca GESTORA e ADMIN ativas e notifica todas, menos quem causou", async () => {
    mockUserFindMany.mockResolvedValue([{ id: "patty" }, { id: "admin" }, { id: "cliente-1" }]);
    await notificarGestao({
      tipo: "FOTO_AGUARDANDO_APROVACAO",
      link: "/painel/aprovacoes",
      atorId: "cliente-1",
    });
    expect(mockUserFindMany).toHaveBeenCalledWith({
      where: { status: "ATIVO", papeis: { some: { papel: { in: ["GESTORA", "ADMIN"] } } } },
      select: { id: true },
    });
    expect(mockCreateMany).toHaveBeenCalledWith({
      data: [
        { destinatarioId: "patty", tipo: "FOTO_AGUARDANDO_APROVACAO", link: "/painel/aprovacoes", atorId: "cliente-1" },
        { destinatarioId: "admin", tipo: "FOTO_AGUARDANDO_APROVACAO", link: "/painel/aprovacoes", atorId: "cliente-1" },
      ],
    });
  });
});
