import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockAuth,
  mockUpsert,
  mockFindUniqueConsentimento,
  mockFindUniqueUser,
  mockNotificarGestao,
  tarefasAgendadas,
} = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockUpsert: vi.fn(),
  mockFindUniqueConsentimento: vi.fn(),
  mockFindUniqueUser: vi.fn(),
  mockNotificarGestao: vi.fn(),
  tarefasAgendadas: [] as Array<() => Promise<unknown>>,
}));

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    consentimento: { upsert: mockUpsert, findUnique: mockFindUniqueConsentimento },
    user: { findUnique: mockFindUniqueUser },
  },
}));
vi.mock("@/lib/notificacoes/agendar", () => ({
  agendarNotificacao: (tarefa: () => Promise<unknown>) => {
    tarefasAgendadas.push(tarefa);
  },
}));
vi.mock("@/lib/notificacoes/notificar", () => ({
  notificarGestao: mockNotificarGestao,
}));

import { aceitarTermo } from "./actions";
import { VERSAO_TERMO_ATUAL } from "@/lib/consentimento/versao-termo";

async function executarTarefasAgendadas() {
  for (const tarefa of tarefasAgendadas.splice(0)) await tarefa();
}

describe("aceitarTermo", () => {
  beforeEach(() => {
    mockAuth.mockReset();
    mockUpsert.mockReset();
    mockFindUniqueConsentimento.mockReset().mockResolvedValue(null);
    mockFindUniqueUser.mockReset();
    mockNotificarGestao.mockReset().mockResolvedValue(undefined);
    tarefasAgendadas.length = 0;
  });

  it("lança erro se não houver sessão válida", async () => {
    mockAuth.mockResolvedValue(null);
    await expect(aceitarTermo()).rejects.toThrow("Sessão inválida");
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("grava o consentimento pro usuário da sessão, ignorando qualquer input externo", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } });
    mockUpsert.mockResolvedValue({});

    const resultado = await aceitarTermo();

    expect(mockUpsert).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      create: { userId: "user-1", versaoTermo: VERSAO_TERMO_ATUAL },
      update: { versaoTermo: VERSAO_TERMO_ATUAL, aceitoEm: expect.any(Date) },
    });
    expect(resultado).toEqual({ ok: true });
  });

  // /bem-vinda e /aguardando-aprovacao não passam pelos gates estritos
  // (requererSessao/requererPapel exigem ATIVO): aceitarTermo usa auth() direto.
  it.each(["PENDENTE", "SUSPENSO"])("não depende do gate estrito: funciona com conta %s", async (status) => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", status } });
    mockUpsert.mockResolvedValue({});

    await expect(aceitarTermo()).resolves.toEqual({ ok: true });
  });

  it("primeiro aceite de conta pendente avisa a gestão, só depois da resposta", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } });
    mockUpsert.mockResolvedValue({});
    mockFindUniqueUser.mockResolvedValue({ status: "PENDENTE" });

    await aceitarTermo();
    expect(mockNotificarGestao).not.toHaveBeenCalled();

    await executarTarefasAgendadas();
    expect(mockNotificarGestao).toHaveBeenCalledWith({
      tipo: "CONTA_AGUARDANDO_APROVACAO",
      link: "/painel/aprovacoes",
      atorId: "user-1",
    });
  });

  it("conta ATIVO aceitando uma versão nova do termo não avisa a gestão", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } });
    mockUpsert.mockResolvedValue({});
    mockFindUniqueConsentimento.mockResolvedValue({ userId: "user-1" });
    mockFindUniqueUser.mockResolvedValue({ status: "ATIVO" });

    await aceitarTermo();
    await executarTarefasAgendadas();

    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(mockNotificarGestao).not.toHaveBeenCalled();
  });

  it("conta PENDENTE que já tinha aceitado o termo não avisa a gestão de novo", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } });
    mockUpsert.mockResolvedValue({});
    mockFindUniqueConsentimento.mockResolvedValue({ userId: "user-1" });
    mockFindUniqueUser.mockResolvedValue({ status: "PENDENTE" });

    await aceitarTermo();
    await executarTarefasAgendadas();

    expect(mockNotificarGestao).not.toHaveBeenCalled();
  });

  it("primeiro aceite de conta que já não está pendente não avisa", async () => {
    mockAuth.mockResolvedValue({ user: { id: "admin-1" } });
    mockUpsert.mockResolvedValue({});
    mockFindUniqueUser.mockResolvedValue({ status: "ATIVO" });

    await aceitarTermo();
    await executarTarefasAgendadas();

    expect(mockNotificarGestao).not.toHaveBeenCalled();
  });
});
