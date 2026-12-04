// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFindMany, mockAuth } = vi.hoisted(() => ({ mockFindMany: vi.fn(), mockAuth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { notificacao: { findMany: mockFindMany } } }));
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`NEXT_REDIRECT:${destino}`);
  },
}));

import { LIMITE_NOTIFICACOES, listarNotificacoes } from "./queries";

describe("listarNotificacoes", () => {
  beforeEach(() => {
    mockFindMany.mockReset().mockResolvedValue([]);
    mockAuth.mockReset();
  });

  it("lista só as da sessão, mais recentes primeiro, com desempate e limite", async () => {
    mockAuth.mockResolvedValue({ user: { id: "u1", status: "ATIVO", papeis: ["CLIENTE"] } });
    await listarNotificacoes();
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { destinatarioId: "u1" },
        orderBy: [{ atualizadoEm: "desc" }, { id: "desc" }],
        take: LIMITE_NOTIFICACOES,
      }),
    );
  });

  it.each([
    ["sem sessão", null],
    ["conta PENDENTE", { user: { id: "u1", status: "PENDENTE", papeis: [] } }],
    ["conta SUSPENSO", { user: { id: "u1", status: "SUSPENSO", papeis: ["CLIENTE"] } }],
  ])("%s: redireciona antes de consultar o banco", async (_quem, sessao) => {
    mockAuth.mockResolvedValue(sessao);
    await expect(listarNotificacoes()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(mockFindMany).not.toHaveBeenCalled();
  });
});
