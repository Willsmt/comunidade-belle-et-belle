import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/actions/executar-action";

const {
  mockRequererAcesso,
  mockUpdateMany,
  mockDeleteMany,
  mockUserFindUnique,
  mockUpsert,
  mockTransaction,
  mockMarcacaoFindUniqueOrThrow,
  mockMarcacaoUpdateMany,
  mockMarcacaoFindUnique,
  mockMarcacaoDelete,
  mockApagarObjeto,
  mockVerificarConquistasBonus,
  mockVerificarConquistasRankingSemanal,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockRequererAcesso: vi.fn(),
  mockUpdateMany: vi.fn(),
  mockDeleteMany: vi.fn(),
  mockUserFindUnique: vi.fn(),
  mockUpsert: vi.fn(),
  mockTransaction: vi.fn(),
  mockMarcacaoFindUniqueOrThrow: vi.fn(),
  mockMarcacaoUpdateMany: vi.fn(),
  mockMarcacaoFindUnique: vi.fn(),
  mockMarcacaoDelete: vi.fn(),
  mockApagarObjeto: vi.fn(),
  mockVerificarConquistasBonus: vi.fn(),
  mockVerificarConquistasRankingSemanal: vi.fn(),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererAcessoPainel: mockRequererAcesso,
}));
const {
  tarefasAgendadas,
  mockNotificar,
  mockNotificarClientesAtivas,
  mockNotificarGestao,
} = vi.hoisted(() => ({
  tarefasAgendadas: [] as Array<() => Promise<unknown>>,
  mockNotificar: vi.fn(),
  mockNotificarClientesAtivas: vi.fn(),
  mockNotificarGestao: vi.fn(),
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
  mockNotificarGestao.mockReset().mockResolvedValue(undefined);
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { updateMany: mockUpdateMany, deleteMany: mockDeleteMany, findUnique: mockUserFindUnique },
    usuarioPapel: { upsert: mockUpsert },
    marcacaoItem: {
      findUniqueOrThrow: mockMarcacaoFindUniqueOrThrow,
      findUnique: mockMarcacaoFindUnique,
      updateMany: mockMarcacaoUpdateMany,
      delete: mockMarcacaoDelete,
    },
    $transaction: mockTransaction,
  },
}));
vi.mock("@/lib/storage/objetos", () => ({
  apagarObjetoEmMelhorEsforco: mockApagarObjeto,
}));
vi.mock("@/lib/desafios/conquistas", () => ({
  verificarConquistasBonus: mockVerificarConquistasBonus,
  verificarConquistasRankingSemanal: mockVerificarConquistasRankingSemanal,
}));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));

import { aprovarConta, rejeitarConta, aprovarMarcacaoItem, rejeitarMarcacaoItem } from "./actions";

const CONDICAO_DA_FILA = { status: "PENDENTE", consentimento: { isNot: null } };

// $transaction interativa: o callback recebe o próprio mock do prisma como tx.
async function transacaoComMocks(callback: (tx: unknown) => Promise<unknown>) {
  const { prisma } = await import("@/lib/prisma");
  return callback(prisma);
}

beforeEach(() => {
  mockRequererAcesso.mockReset().mockResolvedValue({ user: { id: "patty-1" } });
  mockUserFindUnique.mockReset();
  mockUpdateMany.mockReset().mockResolvedValue({ count: 1 });
  mockDeleteMany.mockReset().mockResolvedValue({ count: 1 });
  mockUpsert.mockReset().mockResolvedValue({});
  mockTransaction.mockReset().mockImplementation(transacaoComMocks);
  mockRevalidatePath.mockReset();
});

describe("aprovarConta", () => {
  it("nega e não escreve nada se o acesso for negado", async () => {
    mockRequererAcesso.mockRejectedValue(new AppError("Acesso negado"));

    await expect(aprovarConta("user-1")).rejects.toThrow("Acesso negado");
    expect(mockUpdateMany).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("aprova com a condição da fila no where e atribui CLIENTE, na mesma transação", async () => {
    await aprovarConta("user-1");

    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: { id: "user-1", ...CONDICAO_DA_FILA },
      data: {
        status: "ATIVO",
        aprovadoPor: "patty-1",
        aprovadoEm: expect.any(Date),
      },
    });
    expect(mockUpsert).toHaveBeenCalledWith({
      where: { userId_papel: { userId: "user-1", papel: "CLIENTE" } },
      create: { userId: "user-1", papel: "CLIENTE" },
      update: {},
    });
    expect(mockUserFindUnique).not.toHaveBeenCalled();
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/aprovacoes");
  });

  it("conta sem termo: a escrita condicional não acha ninguém, não dá papel e explica o motivo", async () => {
    mockUpdateMany.mockResolvedValue({ count: 0 });
    mockUserFindUnique.mockResolvedValue({ status: "PENDENTE", consentimento: null });

    await expect(aprovarConta("user-1")).rejects.toThrow(
      "Esta conta ainda não aceitou o termo de consentimento.",
    );
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["ATIVO", { status: "ATIVO", consentimento: { id: "c1" } }],
    ["SUSPENSO", { status: "SUSPENSO", consentimento: { id: "c1" } }],
    ["inexistente", null],
  ])("conta %s: recusa sem dar papel", async (_caso, conta) => {
    mockUpdateMany.mockResolvedValue({ count: 0 });
    mockUserFindUnique.mockResolvedValue(conta);

    await expect(aprovarConta("user-1")).rejects.toThrow(
      "Essa conta não está mais aguardando aprovação.",
    );
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});

describe("rejeitarConta", () => {
  it("nega e não apaga nada se o acesso for negado", async () => {
    mockRequererAcesso.mockRejectedValue(new AppError("Acesso negado"));

    await expect(rejeitarConta("user-1")).rejects.toThrow("Acesso negado");
    expect(mockDeleteMany).not.toHaveBeenCalled();
  });

  it("apaga com a condição da fila no where", async () => {
    await rejeitarConta("user-1");

    expect(mockDeleteMany).toHaveBeenCalledWith({
      where: { id: "user-1", ...CONDICAO_DA_FILA },
    });
    expect(mockUserFindUnique).not.toHaveBeenCalled();
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/aprovacoes");
  });

  it("conta sem termo: nada é apagado e explica o motivo", async () => {
    mockDeleteMany.mockResolvedValue({ count: 0 });
    mockUserFindUnique.mockResolvedValue({ status: "PENDENTE", consentimento: null });

    await expect(rejeitarConta("user-1")).rejects.toThrow(
      "Esta conta ainda não aceitou o termo de consentimento.",
    );
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["ATIVO", { status: "ATIVO", consentimento: { id: "c1" } }],
    ["inexistente", null],
  ])("conta %s: recusa", async (_caso, conta) => {
    mockDeleteMany.mockResolvedValue({ count: 0 });
    mockUserFindUnique.mockResolvedValue(conta);

    await expect(rejeitarConta("user-1")).rejects.toThrow(
      "Essa conta não está mais aguardando aprovação.",
    );
  });
});

describe("aprovarMarcacaoItem", () => {
  beforeEach(() => {
    mockRequererAcesso.mockReset();
    mockMarcacaoFindUniqueOrThrow.mockReset();
    mockMarcacaoUpdateMany.mockReset().mockResolvedValue({ count: 1 });
    mockMarcacaoFindUnique.mockReset();
    mockApagarObjeto.mockReset().mockResolvedValue(undefined);
    mockApagarObjeto.mockReset();
    mockVerificarConquistasBonus.mockReset();
    mockVerificarConquistasRankingSemanal.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("exige acesso ao painel", async () => {
    mockRequererAcesso.mockRejectedValue(new AppError("Acesso negado"));

    await expect(aprovarMarcacaoItem("m1")).rejects.toThrow("Acesso negado");
    expect(mockMarcacaoUpdateMany).not.toHaveBeenCalled();
  });

  it("rejeita marcação já aprovada", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      validado: true,
      clienteId: "cliente-1",
      data: new Date("2026-09-05"),
      fotoChave: null,
      item: { categoria: { desafioId: "d1", desafio: { ativo: true } } },
    });

    await expect(aprovarMarcacaoItem("m1")).rejects.toThrow(
      "Essa marcação já foi aprovada",
    );
    expect(mockMarcacaoUpdateMany).not.toHaveBeenCalled();
  });


  it("[notificação] rejeita marcação já aprovada", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      validado: true,
      clienteId: "cliente-1",
      data: new Date("2026-09-05"),
      fotoChave: null,
      item: { categoria: { desafioId: "d1", desafio: { ativo: true } } },
    });

    await expect(aprovarMarcacaoItem("m1")).rejects.toThrow(
      "Essa marcação já foi aprovada",
    );
    expect(mockMarcacaoUpdateMany).not.toHaveBeenCalled();

    await executarTarefasAgendadas();
    expect(mockNotificar).not.toHaveBeenCalled();
    expect(mockNotificarClientesAtivas).not.toHaveBeenCalled();
  });
  it("aprova, apaga a foto do R2 e verifica conquistas com a data original da marcação", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      validado: false,
      clienteId: "cliente-1",
      data: new Date("2026-09-05"),
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafioId: "d1", desafio: { ativo: true } } },
    });
    

    await aprovarMarcacaoItem("m1");

    expect(mockMarcacaoUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "m1",
        validado: false,
        item: { categoria: { desafio: { ativo: true } } },
      },
      data: {
        validado: true,
        validadoPor: "patty-1",
        validadoEm: expect.any(Date),
        fotoChave: null,
      },
    });
    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "comprovantes-item/cliente-1/abc.webp",
      expect.any(String),
    );
    expect(mockVerificarConquistasBonus).toHaveBeenCalledWith(
      "cliente-1",
      "d1",
      new Date("2026-09-05"),
    );
    expect(mockVerificarConquistasRankingSemanal).toHaveBeenCalledWith(
      "d1",
      new Date("2026-09-05"),
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/aprovacoes");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");
  });


  it("[notificação] aprova, apaga a foto do R2 e verifica conquistas com a data original da marcação", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      validado: false,
      clienteId: "cliente-1",
      data: new Date("2026-09-05"),
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafioId: "d1", desafio: { ativo: true } } },
    });
    

    await aprovarMarcacaoItem("m1");

    expect(mockMarcacaoUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "m1",
        validado: false,
        item: { categoria: { desafio: { ativo: true } } },
      },
      data: {
        validado: true,
        validadoPor: "patty-1",
        validadoEm: expect.any(Date),
        fotoChave: null,
      },
    });
    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "comprovantes-item/cliente-1/abc.webp",
      expect.any(String),
    );
    expect(mockVerificarConquistasBonus).toHaveBeenCalledWith(
      "cliente-1",
      "d1",
      new Date("2026-09-05"),
    );
    expect(mockVerificarConquistasRankingSemanal).toHaveBeenCalledWith(
      "d1",
      new Date("2026-09-05"),
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/aprovacoes");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");

    await executarTarefasAgendadas();
    expect(mockNotificar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: "FOTO_DESAFIO_APROVADA", link: "/cliente/desafios" }),
    );
  });
  it("grava fotoChave null na escrita e só depois apaga o objeto", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      validado: false,
      clienteId: "cliente-1",
      data: new Date("2026-09-05"),
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafioId: "d1", desafio: { ativo: true } } },
    });
    const ordem: string[] = [];
    mockMarcacaoUpdateMany.mockImplementation(async () => {
      ordem.push("banco");
      return { count: 1 };
    });
    mockApagarObjeto.mockImplementation(async () => {
      ordem.push("r2");
    });

    await aprovarMarcacaoItem("m1");

    expect(mockMarcacaoUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ fotoChave: null }),
      }),
    );
    expect(ordem).toEqual(["banco", "r2"]);
  });

  it("não apaga foto quando a marcação não tinha nenhuma", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      validado: false,
      clienteId: "cliente-1",
      data: new Date("2026-09-05"),
      fotoChave: null,
      item: { categoria: { desafioId: "d1", desafio: { ativo: true } } },
    });
    

    await aprovarMarcacaoItem("m1");

    expect(mockApagarObjeto).not.toHaveBeenCalled();
  });
  it("desafio encerrado: recusa com AppError, sem escrever, apagar foto nem avisar", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      validado: false,
      clienteId: "cliente-1",
      data: new Date("2026-09-05"),
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafioId: "d1", desafio: { ativo: false } } },
    });

    await expect(aprovarMarcacaoItem("m1")).rejects.toThrow(
      "Este desafio já foi encerrado. Reabra o desafio para aprovar.",
    );
    await executarTarefasAgendadas();

    expect(mockMarcacaoUpdateMany).not.toHaveBeenCalled();
    expect(mockApagarObjeto).not.toHaveBeenCalled();
    expect(mockVerificarConquistasBonus).not.toHaveBeenCalled();
    expect(mockNotificar).not.toHaveBeenCalled();
  });

  it.each([
    [false, "Este desafio já foi encerrado. Reabra o desafio para aprovar."],
    [true, "Essa marcação já foi aprovada"],
  ])(
    "escrita condicional sem efeito (encerrado ou aprovado no meio, validado=%s): AppError, sem efeitos",
    async (validadoAgora, mensagem) => {
      mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
      mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
        id: "m1",
        validado: false,
        clienteId: "cliente-1",
        data: new Date("2026-09-05"),
        fotoChave: "comprovantes-item/cliente-1/abc.webp",
        item: { categoria: { desafioId: "d1", desafio: { ativo: true } } },
      });
      mockMarcacaoUpdateMany.mockResolvedValue({ count: 0 });
      mockMarcacaoFindUnique.mockResolvedValue({ validado: validadoAgora });

      await expect(aprovarMarcacaoItem("m1")).rejects.toThrow(mensagem);
      await executarTarefasAgendadas();

      expect(mockApagarObjeto).not.toHaveBeenCalled();
      expect(mockVerificarConquistasBonus).not.toHaveBeenCalled();
      expect(mockNotificar).not.toHaveBeenCalled();
    },
  );
});

describe("rejeitarMarcacaoItem", () => {
  beforeEach(() => {
    mockRequererAcesso.mockReset();
    mockMarcacaoFindUniqueOrThrow.mockReset();
    mockMarcacaoDelete.mockReset();
    mockApagarObjeto.mockReset().mockResolvedValue(undefined);
    mockRevalidatePath.mockReset();
  });

  it("exige acesso ao painel", async () => {
    mockRequererAcesso.mockRejectedValue(new AppError("Acesso negado"));

    await expect(rejeitarMarcacaoItem("m1")).rejects.toThrow("Acesso negado");
    expect(mockMarcacaoDelete).not.toHaveBeenCalled();
  });

  it("remove a marcação e depois apaga a foto do R2, revalidando as duas rotas", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafio: { ativo: true } } },
    });
    mockMarcacaoDelete.mockResolvedValue({});

    await rejeitarMarcacaoItem("m1");

    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "comprovantes-item/cliente-1/abc.webp",
      expect.any(String),
    );
    expect(mockMarcacaoDelete).toHaveBeenCalledWith({ where: { id: "m1" } });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/aprovacoes");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");
  });


  it("[notificação] remove a marcação e depois apaga a foto do R2, revalidando as duas rotas", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafio: { ativo: true } } },
    });
    mockMarcacaoDelete.mockResolvedValue({});

    await rejeitarMarcacaoItem("m1");

    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "comprovantes-item/cliente-1/abc.webp",
      expect.any(String),
    );
    expect(mockMarcacaoDelete).toHaveBeenCalledWith({ where: { id: "m1" } });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/painel/aprovacoes");
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");

    await executarTarefasAgendadas();
    expect(mockNotificar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: "FOTO_DESAFIO_REJEITADA", link: "/cliente/desafios" }),
    );
  });
  it("apaga no banco antes do R2", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafio: { ativo: true } } },
    });
    const ordem: string[] = [];
    mockMarcacaoDelete.mockImplementation(async () => {
      ordem.push("banco");
    });
    mockApagarObjeto.mockImplementation(async () => {
      ordem.push("r2");
    });

    await rejeitarMarcacaoItem("m1");

    expect(ordem).toEqual(["banco", "r2"]);
  });

  it("se o delete no banco falhar, não apaga o objeto", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafio: { ativo: true } } },
    });
    mockMarcacaoDelete.mockRejectedValue(new Error("falha no banco"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(rejeitarMarcacaoItem("m1")).rejects.toThrow();

    expect(mockApagarObjeto).not.toHaveBeenCalled();
  });

  it("não apaga foto quando a marcação não tinha nenhuma", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      fotoChave: null,
      item: { categoria: { desafio: { ativo: true } } },
    });
    mockMarcacaoDelete.mockResolvedValue({});

    await rejeitarMarcacaoItem("m1");

    expect(mockApagarObjeto).not.toHaveBeenCalled();
  });

  it("desafio encerrado: descarta (apaga a marcação e a foto) sem avisar a cliente", async () => {
    mockRequererAcesso.mockResolvedValue({ user: { id: "patty-1" } });
    mockMarcacaoFindUniqueOrThrow.mockResolvedValue({
      id: "m1",
      clienteId: "cliente-1",
      fotoChave: "comprovantes-item/cliente-1/abc.webp",
      item: { categoria: { desafio: { ativo: false } } },
    });
    mockMarcacaoDelete.mockResolvedValue({});

    await rejeitarMarcacaoItem("m1");
    await executarTarefasAgendadas();

    expect(mockMarcacaoDelete).toHaveBeenCalledWith({ where: { id: "m1" } });
    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "comprovantes-item/cliente-1/abc.webp",
      expect.any(String),
    );
    expect(mockNotificar).not.toHaveBeenCalled();
  });
});
