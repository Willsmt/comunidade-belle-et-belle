import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/actions/executar-action";

const {
  mockRequererAcessoPainel,
  mockFindFirst,
  mockCreate,
  mockUpdate,
  mockVerificarConquistaRankingGeral,
  mockVerificarConquistasRankingSemanal,
  mockRevalidatePath,
  mockTransaction,
  mockDeleteMany,
  mockCreateMany,
  mockCalcularPontuacao,
  mockFindUnique,
} = vi.hoisted(() => ({
  mockRequererAcessoPainel: vi.fn(),
  mockFindFirst: vi.fn(),
  mockCreate: vi.fn(),
  mockUpdate: vi.fn(),
  mockVerificarConquistaRankingGeral: vi.fn(),
  mockVerificarConquistasRankingSemanal: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockTransaction: vi.fn(),
  mockDeleteMany: vi.fn(),
  mockCreateMany: vi.fn(),
  mockCalcularPontuacao: vi.fn(),
  mockFindUnique: vi.fn(),
}));

vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererAcessoPainel: mockRequererAcessoPainel,
}));
const {
  tarefasAgendadas,
  mockNotificar,
  mockNotificarClientesAtivas,
  mockNotificarClientesAtivasPorChave,
  mockNotificarGestao,
  mockJornadaUpdateMany,
} = vi.hoisted(() => ({
  tarefasAgendadas: [] as Array<() => Promise<unknown>>,
  mockNotificar: vi.fn(),
  mockNotificarClientesAtivas: vi.fn(),
  mockNotificarClientesAtivasPorChave: vi.fn(),
  mockNotificarGestao: vi.fn(),
  mockJornadaUpdateMany: vi.fn(),
}));

vi.mock("@/lib/notificacoes/agendar", () => ({
  agendarNotificacao: (tarefa: () => Promise<unknown>) => {
    tarefasAgendadas.push(tarefa);
  },
}));
vi.mock("@/lib/notificacoes/notificar", () => ({
  notificar: mockNotificar,
  notificarAgrupado: vi.fn(),
  notificarClientesAtivas: mockNotificarClientesAtivas,
  notificarClientesAtivasPorChave: mockNotificarClientesAtivasPorChave,
  notificarGestao: mockNotificarGestao,
}));

// Simula o "depois da resposta": roda o que a action agendou.
async function executarTarefasAgendadas() {
  for (const tarefa of tarefasAgendadas.splice(0)) await tarefa();
}

beforeEach(() => {
  tarefasAgendadas.length = 0;
  mockNotificar.mockReset().mockResolvedValue(undefined);
  mockNotificarClientesAtivas.mockReset().mockResolvedValue(undefined);
  mockNotificarClientesAtivasPorChave.mockReset().mockResolvedValue(undefined);
  mockJornadaUpdateMany.mockReset().mockResolvedValue({ count: 0 });
  mockNotificarGestao.mockReset().mockResolvedValue(undefined);
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    desafio: {
      findFirst: mockFindFirst,
      findUnique: mockFindUnique,
      create: mockCreate,
      update: mockUpdate,
    },
    resultadoDesafio: { deleteMany: mockDeleteMany, createMany: mockCreateMany },
    jornadaDesafio: { updateMany: mockJornadaUpdateMany },
    $transaction: mockTransaction,
  },
}));
vi.mock("@/lib/desafios/conquistas", () => ({
  verificarConquistaRankingGeral: mockVerificarConquistaRankingGeral,
  verificarConquistasRankingSemanal: mockVerificarConquistasRankingSemanal,
}));
vi.mock("@/lib/desafios/pontuacao", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/desafios/pontuacao")>()),
  calcularPontuacao: mockCalcularPontuacao,
}));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));

beforeEach(() => {
  mockTransaction.mockReset().mockImplementation((ops: unknown[]) => Promise.all(ops));
  mockDeleteMany.mockReset().mockResolvedValue({ count: 0 });
  mockCreateMany.mockReset().mockResolvedValue({ count: 0 });
  mockCalcularPontuacao.mockReset().mockResolvedValue([]);
  mockFindUnique.mockReset().mockResolvedValue({ ativo: true });
});

import { criarDesafio, encerrarDesafio, reabrirDesafio } from "./actions";

function buildFormData(campos: Record<string, string>) {
  const formData = new FormData();
  for (const [chave, valor] of Object.entries(campos)) {
    formData.set(chave, valor);
  }
  return formData;
}

describe("criarDesafio", () => {
  beforeEach(() => {
    mockRequererAcessoPainel.mockReset();
    mockFindFirst.mockReset();
    mockCreate.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("exige acesso ao painel", async () => {
    mockRequererAcessoPainel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(
      criarDesafio(
        buildFormData({ titulo: "Glow Up", dataInicio: "2026-09-01", dataFim: "2026-09-30" }),
      ),
    ).rejects.toThrow("Acesso negado");
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("rejeita sem título", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });

    await expect(
      criarDesafio(buildFormData({ dataInicio: "2026-09-01", dataFim: "2026-09-30" })),
    ).rejects.toThrow("Informe o título do desafio");
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("rejeita sem data de início", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });

    await expect(
      criarDesafio(buildFormData({ titulo: "Glow Up", dataFim: "2026-09-30" })),
    ).rejects.toThrow("Informe a data de início");
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("rejeita sem data de fim", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });

    await expect(
      criarDesafio(buildFormData({ titulo: "Glow Up", dataInicio: "2026-09-01" })),
    ).rejects.toThrow("Informe a data de fim");
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("rejeita se já existir um desafio ativo", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue({ id: "d1", titulo: "Edição anterior" });

    await expect(
      criarDesafio(
        buildFormData({ titulo: "Glow Up", dataInicio: "2026-09-01", dataFim: "2026-09-30" }),
      ),
    ).rejects.toThrow("Já existe um desafio ativo (Edição anterior)");
    expect(mockCreate).not.toHaveBeenCalled();
  });


  it("[notificação] rejeita se já existir um desafio ativo", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue({ id: "d1", titulo: "Edição anterior" });

    await expect(
      criarDesafio(
        buildFormData({ titulo: "Glow Up", dataInicio: "2026-09-01", dataFim: "2026-09-30" }),
      ),
    ).rejects.toThrow("Já existe um desafio ativo (Edição anterior)");
    expect(mockCreate).not.toHaveBeenCalled();

    await executarTarefasAgendadas();
    expect(mockNotificar).not.toHaveBeenCalled();
    expect(mockNotificarClientesAtivas).not.toHaveBeenCalled();
  });
  it("cria o desafio com os campos informados", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue(null);
    mockCreate.mockResolvedValue({});

    await criarDesafio(
      buildFormData({
        titulo: "Glow Up",
        fraseMotivacional: "Você é capaz",
        dataInicio: "2026-09-01",
        dataFim: "2026-09-30",
      }),
    );

    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        titulo: "Glow Up",
        fraseMotivacional: "Você é capaz",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
        emblemaRankingSemanalId: null,
        emblemaRankingGeralId: null,
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/desafios");
  });


  it("[notificação] cria o desafio com os campos informados", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue(null);
    mockCreate.mockResolvedValue({});

    await criarDesafio(
      buildFormData({
        titulo: "Glow Up",
        fraseMotivacional: "Você é capaz",
        dataInicio: "2026-09-01",
        dataFim: "2026-09-30",
      }),
    );

    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        titulo: "Glow Up",
        fraseMotivacional: "Você é capaz",
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
        emblemaRankingSemanalId: null,
        emblemaRankingGeralId: null,
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/desafios");

    await executarTarefasAgendadas();
    expect(mockNotificarClientesAtivas).toHaveBeenCalledWith({ tipo: "NOVO_DESAFIO", link: "/cliente/desafios" });
  });
  it("cria o desafio com fraseMotivacional nula se não informada", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue(null);
    mockCreate.mockResolvedValue({});

    await criarDesafio(
      buildFormData({ titulo: "Glow Up", dataInicio: "2026-09-01", dataFim: "2026-09-30" }),
    );

    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        titulo: "Glow Up",
        fraseMotivacional: null,
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
        emblemaRankingSemanalId: null,
        emblemaRankingGeralId: null,
      },
    });
  });

  it("cria o desafio com os emblemas de ranking selecionados", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue(null);
    mockCreate.mockResolvedValue({});

    await criarDesafio(
      buildFormData({
        titulo: "Glow Up",
        dataInicio: "2026-09-01",
        dataFim: "2026-09-30",
        emblemaRankingSemanalId: "e-semanal",
        emblemaRankingGeralId: "e-geral",
      }),
    );

    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        titulo: "Glow Up",
        fraseMotivacional: null,
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        ativo: true,
        emblemaRankingSemanalId: "e-semanal",
        emblemaRankingGeralId: "e-geral",
      },
    });
  });
});

describe("encerrarDesafio", () => {
  beforeEach(() => {
    mockRequererAcessoPainel.mockReset();
    mockUpdate.mockReset();
    mockVerificarConquistaRankingGeral.mockReset();
    mockVerificarConquistasRankingSemanal.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("exige acesso ao painel", async () => {
    mockRequererAcessoPainel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(encerrarDesafio("d1")).rejects.toThrow("Acesso negado");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("marca o desafio como inativo e verifica as conquistas de ranking semanal e geral", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockUpdate.mockResolvedValue({});

    await encerrarDesafio("d1");

    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "d1" },
      data: { ativo: false },
    });
    expect(mockVerificarConquistasRankingSemanal).toHaveBeenCalledWith("d1");
    expect(mockVerificarConquistaRankingGeral).toHaveBeenCalledWith("d1");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/desafios");
  });

  it("congela a classificação na mesma transação, com posição de competição em empates", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockUpdate.mockResolvedValue({});
    mockCalcularPontuacao.mockResolvedValue([
      { clienteId: "c1", pontos: 10 },
      { clienteId: "c2", pontos: 10 },
      { clienteId: "c3", pontos: 5 },
    ]);

    await encerrarDesafio("d1");

    expect(mockCalcularPontuacao).toHaveBeenCalledWith("d1");
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockTransaction.mock.calls[0][0]).toHaveLength(3);
    expect(mockDeleteMany).toHaveBeenCalledWith({ where: { desafioId: "d1" } });
    expect(mockCreateMany).toHaveBeenCalledWith({
      data: [
        { desafioId: "d1", clienteId: "c1", pontos: 10, posicao: 1 },
        { desafioId: "d1", clienteId: "c2", pontos: 10, posicao: 1 },
        { desafioId: "d1", clienteId: "c3", pontos: 5, posicao: 3 },
      ],
    });
  });

  it("grava lista vazia quando ninguém pontuou", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockUpdate.mockResolvedValue({});

    await encerrarDesafio("d1");

    expect(mockCreateMany).toHaveBeenCalledWith({ data: [] });
  });

  it("apaga o resultado anterior antes de gravar (encerrar de novo é idempotente)", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockUpdate.mockResolvedValue({});
    mockCalcularPontuacao.mockResolvedValue([{ clienteId: "c1", pontos: 3 }]);

    await encerrarDesafio("d1");

    expect(mockDeleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      mockCreateMany.mock.invocationCallOrder[0],
    );
  });

  it("não encerra nem concede emblemas se o cálculo da pontuação falhar", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockCalcularPontuacao.mockRejectedValue(new Error("falha no banco"));

    await encerrarDesafio("d1").catch(() => {});

    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockVerificarConquistasRankingSemanal).not.toHaveBeenCalled();
    expect(mockVerificarConquistaRankingGeral).not.toHaveBeenCalled();
  });
});

describe("reabrirDesafio", () => {
  beforeEach(() => {
    mockRequererAcessoPainel.mockReset();
    mockFindFirst.mockReset();
    mockUpdate.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("exige acesso ao painel", async () => {
    mockRequererAcessoPainel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(reabrirDesafio("d1")).rejects.toThrow("Acesso negado");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("rejeita se já existir outro desafio ativo", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue({ id: "d2", titulo: "Outra edição" });

    await expect(reabrirDesafio("d1")).rejects.toThrow("Já existe um desafio ativo (Outra edição)");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("permite reabrir se o ativo encontrado for o próprio desafio", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue({ id: "d1", titulo: "Este mesmo" });
    mockUpdate.mockResolvedValue({});

    await reabrirDesafio("d1");

    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "d1" },
      data: { ativo: true },
    });
  });

  it("marca o desafio como ativo quando não há nenhum outro ativo", async () => {
    mockRequererAcessoPainel.mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockResolvedValue(null);
    mockUpdate.mockResolvedValue({});

    await reabrirDesafio("d1");

    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: "d1" },
      data: { ativo: true },
    });
  });
});

describe("reabrirDesafio — resultado congelado", () => {
  beforeEach(() => {
    mockRequererAcessoPainel.mockReset().mockResolvedValue({ user: { id: "patty-1" } });
    mockFindFirst.mockReset();
    mockUpdate.mockReset().mockResolvedValue({});
  });

  it("apaga o resultado e zera o aviso de encerramento na mesma transação que reativa o desafio", async () => {
    mockFindFirst.mockResolvedValue(null);

    await reabrirDesafio("d1");

    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockTransaction.mock.calls[0][0]).toHaveLength(3);
    expect(mockDeleteMany).toHaveBeenCalledWith({ where: { desafioId: "d1" } });
    expect(mockJornadaUpdateMany).toHaveBeenCalledWith({
      where: { desafioId: "d1" },
      data: { avisoEncerramentoVisto: false },
    });
  });

  it("não mexe no resultado quando a reabertura é bloqueada", async () => {
    mockFindFirst.mockResolvedValue({ id: "d2", titulo: "Outra edição" });

    await expect(reabrirDesafio("d1")).rejects.toThrow("Já existe um desafio ativo");

    expect(mockTransaction).not.toHaveBeenCalled();
    expect(mockDeleteMany).not.toHaveBeenCalled();
    expect(mockJornadaUpdateMany).not.toHaveBeenCalled();
  });
});

describe("encerrarDesafio — notificação", () => {
  beforeEach(() => {
    mockRequererAcessoPainel.mockReset().mockResolvedValue({ user: { id: "patty-1" } });
    mockUpdate.mockReset().mockResolvedValue({});
  });

  it("avisa as clientes ativas, depois da resposta, quando o desafio sai de ativo para encerrado", async () => {
    await encerrarDesafio("d1");

    expect(mockNotificarClientesAtivasPorChave).not.toHaveBeenCalled();
    await executarTarefasAgendadas();
    expect(mockNotificarClientesAtivasPorChave).toHaveBeenCalledWith({
      tipo: "DESAFIO_ENCERRADO",
      link: "/cliente/desafios",
      chaveAgrupamento: "desafio-encerrado:d1",
    });
  });

  it("não avisa de novo ao encerrar um desafio que já estava encerrado", async () => {
    mockFindUnique.mockResolvedValue({ ativo: false });

    await encerrarDesafio("d1");
    await executarTarefasAgendadas();

    expect(mockNotificarClientesAtivasPorChave).not.toHaveBeenCalled();
  });

  it("não avisa quando o encerramento falha", async () => {
    mockCalcularPontuacao.mockRejectedValue(new Error("falha no banco"));

    await encerrarDesafio("d1").catch(() => {});
    await executarTarefasAgendadas();

    expect(mockNotificarClientesAtivasPorChave).not.toHaveBeenCalled();
  });
});
