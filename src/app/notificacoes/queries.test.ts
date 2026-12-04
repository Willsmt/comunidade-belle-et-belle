// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

const { mockFindMany } = vi.hoisted(() => ({ mockFindMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { notificacao: { findMany: mockFindMany } } }));

import { LIMITE_NOTIFICACOES, listarNotificacoes } from "./queries";

describe("listarNotificacoes", () => {
  it("lista só as da destinatária, mais recentes primeiro, com desempate e limite", async () => {
    mockFindMany.mockResolvedValue([]);
    await listarNotificacoes("u1");
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { destinatarioId: "u1" },
        orderBy: [{ atualizadoEm: "desc" }, { id: "desc" }],
        take: LIMITE_NOTIFICACOES,
      }),
    );
  });
});
