import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/actions/executar-action";

const {
  mockRequererPapel,
  mockItemFindUniqueOrThrow,
  mockMarcacaoFindUnique,
  mockMarcacaoCreate,
  mockMarcacaoDelete,
  mockSurpresaFindUniqueOrThrow,
  mockParticipacaoFindUnique,
  mockParticipacaoCreate,
  mockUploadComprovante,
  mockUploadComprovanteItem,
  mockDesafioFindFirst,
  mockJornadaFindUnique,
  mockJornadaUpsert,
  mockUploadFotoJornada,
  mockApagarObjeto,
  mockVerificarConquistasBonus,
  mockVerificarConquistasRankingSemanal,
  mockRevalidatePath,
} = vi.hoisted(() => ({
  mockRequererPapel: vi.fn(),
  mockItemFindUniqueOrThrow: vi.fn(),
  mockMarcacaoFindUnique: vi.fn(),
  mockMarcacaoCreate: vi.fn(),
  mockMarcacaoDelete: vi.fn(),
  mockSurpresaFindUniqueOrThrow: vi.fn(),
  mockParticipacaoFindUnique: vi.fn(),
  mockParticipacaoCreate: vi.fn(),
  mockUploadComprovante: vi.fn(),
  mockUploadComprovanteItem: vi.fn(),
  mockDesafioFindFirst: vi.fn(),
  mockJornadaFindUnique: vi.fn(),
  mockJornadaUpsert: vi.fn(),
  mockUploadFotoJornada: vi.fn(),
  mockApagarObjeto: vi.fn(),
  mockVerificarConquistasBonus: vi.fn(),
  mockVerificarConquistasRankingSemanal: vi.fn(),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererPapel: mockRequererPapel,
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
    itemDesafio: { findUniqueOrThrow: mockItemFindUniqueOrThrow },
    marcacaoItem: {
      findUnique: mockMarcacaoFindUnique,
      create: mockMarcacaoCreate,
      delete: mockMarcacaoDelete,
    },
    desafioSurpresa: { findUniqueOrThrow: mockSurpresaFindUniqueOrThrow },
    participacaoSurpresa: {
      findUnique: mockParticipacaoFindUnique,
      create: mockParticipacaoCreate,
    },
    desafio: { findFirst: mockDesafioFindFirst },
    jornadaDesafio: { findUnique: mockJornadaFindUnique, upsert: mockJornadaUpsert },
  },
}));
vi.mock("@/lib/storage/comprovantes-surpresa", () => ({
  uploadComprovante: mockUploadComprovante,
}));
vi.mock("@/lib/storage/comprovantes-item-desafio", () => ({
  uploadComprovanteItem: mockUploadComprovanteItem,
}));
vi.mock("@/lib/storage/jornada-desafio", () => ({
  uploadFotoJornada: mockUploadFotoJornada,
}));
vi.mock("@/lib/storage/objetos", () => ({
  apagarObjetoEmMelhorEsforco: mockApagarObjeto,
}));
vi.mock("@/lib/desafios/conquistas", () => ({
  verificarConquistasBonus: mockVerificarConquistasBonus,
  verificarConquistasRankingSemanal: mockVerificarConquistasRankingSemanal,
}));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));

import {
  alternarMarcacao,
  marcarItemComFoto,
  participarDesafioSurpresa,
  enviarFotoAntes,
  enviarFotoDepois,
  marcarAvisoEncerramentoVisto,
  salvarReflexao,
} from "./actions";

beforeEach(() => {
  mockApagarObjeto.mockReset().mockResolvedValue(undefined);
});

describe("alternarMarcacao", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset();
    mockItemFindUniqueOrThrow.mockReset();
    mockMarcacaoFindUnique.mockReset();
    mockMarcacaoCreate.mockReset();
    mockMarcacaoDelete.mockReset();
    mockVerificarConquistasBonus.mockReset();
    mockVerificarConquistasRankingSemanal.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("exige papel CLIENTE", async () => {
    mockRequererPapel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(alternarMarcacao("i1")).rejects.toThrow("Acesso negado");
    expect(mockItemFindUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("cria a marcação e verifica conquistas de bônus e semanal quando ainda não existe pra hoje", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: false,
      categoria: { desafioId: "d1" },
    });
    mockMarcacaoFindUnique.mockResolvedValue(null);
    mockMarcacaoCreate.mockResolvedValue({});

    await alternarMarcacao("i1");

    expect(mockMarcacaoCreate).toHaveBeenCalledWith({
      data: { itemId: "i1", clienteId: "cliente-1", data: expect.any(Date) },
    });
    expect(mockMarcacaoDelete).not.toHaveBeenCalled();
    expect(mockVerificarConquistasBonus).toHaveBeenCalledWith(
      "cliente-1",
      "d1",
      expect.any(Date),
    );
    expect(mockVerificarConquistasRankingSemanal).toHaveBeenCalledWith(
      "d1",
      expect.any(Date),
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");
  });

  it("remove a marcação e NÃO verifica conquistas de bônus quando já existe pra hoje", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: false,
      categoria: { desafioId: "d1" },
    });
    mockMarcacaoFindUnique.mockResolvedValue({ id: "m1" });
    mockMarcacaoDelete.mockResolvedValue({});

    await alternarMarcacao("i1");

    expect(mockMarcacaoDelete).toHaveBeenCalledWith({ where: { id: "m1" } });
    expect(mockMarcacaoCreate).not.toHaveBeenCalled();
    expect(mockVerificarConquistasBonus).not.toHaveBeenCalled();
    expect(mockVerificarConquistasRankingSemanal).toHaveBeenCalledWith(
      "d1",
      expect.any(Date),
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");
  });

  it("propaga erro se o item não existir", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockRejectedValue(new Error("Registro não encontrado"));

    await expect(alternarMarcacao("i-inexistente")).rejects.toThrow();
    expect(mockMarcacaoFindUnique).not.toHaveBeenCalled();
  });

  it("rejeita item que exige foto, orientando a usar o outro formulário", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: true,
      categoria: { desafioId: "d1" },
    });

    await expect(alternarMarcacao("i1")).rejects.toThrow(
      "Esse item exige comprovação por foto — use o formulário de envio de foto",
    );
    expect(mockMarcacaoFindUnique).not.toHaveBeenCalled();
    expect(mockMarcacaoCreate).not.toHaveBeenCalled();
  });
});

function buildFormDataComArquivo(campo: string, arquivo?: File) {
  const formData = new FormData();
  if (arquivo) {
    formData.set(campo, arquivo);
  }
  return formData;
}

describe("participarDesafioSurpresa", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset();
    mockSurpresaFindUniqueOrThrow.mockReset();
    mockParticipacaoFindUnique.mockReset();
    mockParticipacaoCreate.mockReset();
    mockUploadComprovante.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("exige papel CLIENTE", async () => {
    mockRequererPapel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(
      participarDesafioSurpresa("s1", buildFormDataComArquivo("comprovacao")),
    ).rejects.toThrow("Acesso negado");
    expect(mockSurpresaFindUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("rejeita se já participou", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({
      id: "s1",
      exigeComprovacao: false,
    });
    mockParticipacaoFindUnique.mockResolvedValue({ id: "p1" });

    await expect(
      participarDesafioSurpresa("s1", buildFormDataComArquivo("comprovacao")),
    ).rejects.toThrow("Você já participou desse desafio surpresa");
    expect(mockParticipacaoCreate).not.toHaveBeenCalled();
  });

  it("rejeita sem arquivo quando exige comprovação", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({
      id: "s1",
      exigeComprovacao: true,
    });
    mockParticipacaoFindUnique.mockResolvedValue(null);

    await expect(
      participarDesafioSurpresa("s1", buildFormDataComArquivo("comprovacao")),
    ).rejects.toThrow("Envie a foto de comprovação");
    expect(mockUploadComprovante).not.toHaveBeenCalled();
    expect(mockParticipacaoCreate).not.toHaveBeenCalled();
  });

  it("sem comprovação: cria a participação sem foto, pendente, e avisa a gestão", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({
      id: "s1",
      exigeComprovacao: false,
    });
    mockParticipacaoFindUnique.mockResolvedValue(null);
    mockParticipacaoCreate.mockResolvedValue({});

    await participarDesafioSurpresa("s1", buildFormDataComArquivo("comprovacao"));

    expect(mockUploadComprovante).not.toHaveBeenCalled();
    expect(mockParticipacaoCreate).toHaveBeenCalledWith({
      data: { desafioSurpresaId: "s1", clienteId: "cliente-1", fotoChave: null },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");

    await executarTarefasAgendadas();
    expect(mockNotificarGestao).toHaveBeenCalledWith({
      tipo: "FOTO_AGUARDANDO_APROVACAO",
      link: "/painel/aprovacoes",
      atorId: "cliente-1",
    });
  });

  it("[rotação 90] faz upload da comprovação e cria a participação com a chave", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({
      id: "s1",
      exigeComprovacao: true,
    });
    mockParticipacaoFindUnique.mockResolvedValue(null);
    mockUploadComprovante.mockResolvedValue("comprovantes-surpresa/cliente-1/abc.webp");
    mockParticipacaoCreate.mockResolvedValue({});

    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });

    const formData = buildFormDataComArquivo("comprovacao", arquivo);
    formData.set("rotacao", "90");
    await participarDesafioSurpresa("s1", formData);

    expect(mockUploadComprovante).toHaveBeenCalledWith(arquivo, "cliente-1", 90);
    expect(mockParticipacaoCreate).toHaveBeenCalledWith({
      data: {
        desafioSurpresaId: "s1",
        clienteId: "cliente-1",
        fotoChave: "comprovantes-surpresa/cliente-1/abc.webp",
      },
    });
  });

  it("rejeita rotação manipulada da comprovação sem upload nem participação", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({ id: "s1", exigeComprovacao: true });
    mockParticipacaoFindUnique.mockResolvedValue(null);
    const formData = buildFormDataComArquivo(
      "comprovacao",
      new File(["x"], "foto.png", { type: "image/png" }),
    );
    formData.set("rotacao", "x");

    await expect(participarDesafioSurpresa("s1", formData)).rejects.toThrow(
      "Rotação de imagem inválida.",
    );
    expect(mockUploadComprovante).not.toHaveBeenCalled();
    expect(mockParticipacaoCreate).not.toHaveBeenCalled();
  });

  it("faz upload da comprovação e cria a participação com a chave", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({
      id: "s1",
      exigeComprovacao: true,
    });
    mockParticipacaoFindUnique.mockResolvedValue(null);
    mockUploadComprovante.mockResolvedValue("comprovantes-surpresa/cliente-1/abc.webp");
    mockParticipacaoCreate.mockResolvedValue({});

    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });

    await participarDesafioSurpresa("s1", buildFormDataComArquivo("comprovacao", arquivo));

    expect(mockUploadComprovante).toHaveBeenCalledWith(arquivo, "cliente-1", 0);
    expect(mockParticipacaoCreate).toHaveBeenCalledWith({
      data: {
        desafioSurpresaId: "s1",
        clienteId: "cliente-1",
        fotoChave: "comprovantes-surpresa/cliente-1/abc.webp",
      },
    });
  });

  it("[notificação] faz upload da comprovação e cria a participação com a chave", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({
      id: "s1",
      exigeComprovacao: true,
    });
    mockParticipacaoFindUnique.mockResolvedValue(null);
    mockUploadComprovante.mockResolvedValue("comprovantes-surpresa/cliente-1/abc.webp");
    mockParticipacaoCreate.mockResolvedValue({});

    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });

    await participarDesafioSurpresa("s1", buildFormDataComArquivo("comprovacao", arquivo));

    expect(mockUploadComprovante).toHaveBeenCalledWith(arquivo, "cliente-1", 0);
    expect(mockParticipacaoCreate).toHaveBeenCalledWith({
      data: {
        desafioSurpresaId: "s1",
        clienteId: "cliente-1",
        fotoChave: "comprovantes-surpresa/cliente-1/abc.webp",
      },
    });

    await executarTarefasAgendadas();
    expect(mockNotificarGestao).toHaveBeenCalledWith({
      tipo: "FOTO_AGUARDANDO_APROVACAO",
      link: "/painel/aprovacoes",
      atorId: "cliente-1",
    });
  });
});

describe("participarDesafioSurpresa — compensação do R2", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset().mockResolvedValue({ user: { id: "cliente-1" } });
    mockSurpresaFindUniqueOrThrow.mockReset();
    mockParticipacaoFindUnique.mockReset().mockResolvedValue(null);
    mockParticipacaoCreate.mockReset();
    mockUploadComprovante.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("se a escrita falhar (inclusive pela constraint única numa corrida), apaga o comprovante novo e relança o erro original", async () => {
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({ id: "s1", exigeComprovacao: true });
    mockUploadComprovante.mockResolvedValue("comprovantes-surpresa/cliente-1/abc.webp");
    mockParticipacaoCreate.mockRejectedValue(new Error("Unique constraint failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });

    await expect(
      participarDesafioSurpresa("s1", buildFormDataComArquivo("comprovacao", arquivo)),
    ).rejects.toThrow("Não foi possível concluir a ação.");

    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "comprovantes-surpresa/cliente-1/abc.webp",
      expect.any(String),
    );
    expect(console.error).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ message: "Unique constraint failed" }),
    );
  });

  it("sem comprovação exigida e com falha no banco, não tenta apagar nada", async () => {
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({ id: "s1", exigeComprovacao: false });
    mockParticipacaoCreate.mockRejectedValue(new Error("falha no banco"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      participarDesafioSurpresa("s1", new FormData()),
    ).rejects.toThrow();

    expect(mockApagarObjeto).not.toHaveBeenCalled();
  });

  it("no sucesso não apaga nada", async () => {
    mockSurpresaFindUniqueOrThrow.mockResolvedValue({ id: "s1", exigeComprovacao: true });
    mockUploadComprovante.mockResolvedValue("comprovantes-surpresa/cliente-1/abc.webp");
    mockParticipacaoCreate.mockResolvedValue({});
    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });

    await participarDesafioSurpresa("s1", buildFormDataComArquivo("comprovacao", arquivo));

    expect(mockApagarObjeto).not.toHaveBeenCalled();
  });
});

describe("marcarItemComFoto — compensação do R2", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset().mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockReset().mockResolvedValue({
      id: "i1",
      exigeFoto: true,
      categoria: { desafioId: "d1" },
    });
    mockMarcacaoFindUnique.mockReset().mockResolvedValue(null);
    mockMarcacaoCreate.mockReset();
    mockUploadComprovanteItem.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("se a escrita falhar (inclusive pela constraint única numa corrida), apaga o comprovante novo e relança o erro original", async () => {
    mockUploadComprovanteItem.mockResolvedValue("comprovantes-item/cliente-1/abc.webp");
    mockMarcacaoCreate.mockRejectedValue(new Error("Unique constraint failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });

    await expect(
      marcarItemComFoto("i1", buildFormDataComArquivo("foto", arquivo)),
    ).rejects.toThrow("Não foi possível concluir a ação.");

    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "comprovantes-item/cliente-1/abc.webp",
      expect.any(String),
    );
    expect(console.error).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ message: "Unique constraint failed" }),
    );
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("no sucesso não apaga nada", async () => {
    mockUploadComprovanteItem.mockResolvedValue("comprovantes-item/cliente-1/abc.webp");
    mockMarcacaoCreate.mockResolvedValue({});
    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });

    await marcarItemComFoto("i1", buildFormDataComArquivo("foto", arquivo));

    expect(mockApagarObjeto).not.toHaveBeenCalled();
  });
});

describe("marcarItemComFoto", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset();
    mockItemFindUniqueOrThrow.mockReset();
    mockMarcacaoFindUnique.mockReset();
    mockMarcacaoCreate.mockReset();
    mockUploadComprovanteItem.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("exige papel CLIENTE", async () => {
    mockRequererPapel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(
      marcarItemComFoto("i1", buildFormDataComArquivo("foto")),
    ).rejects.toThrow("Acesso negado");
    expect(mockItemFindUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("rejeita item que não exige foto", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: false,
      categoria: { desafioId: "d1" },
    });

    const arquivo = new File(["x"], "foto.png", { type: "image/png" });
    await expect(
      marcarItemComFoto("i1", buildFormDataComArquivo("foto", arquivo)),
    ).rejects.toThrow("Esse item não exige foto — use a marcação normal");
    expect(mockMarcacaoCreate).not.toHaveBeenCalled();
  });

  it("rejeita marcação duplicada no mesmo dia", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: true,
      categoria: { desafioId: "d1" },
    });
    mockMarcacaoFindUnique.mockResolvedValue({ id: "m1" });

    const arquivo = new File(["x"], "foto.png", { type: "image/png" });
    await expect(
      marcarItemComFoto("i1", buildFormDataComArquivo("foto", arquivo)),
    ).rejects.toThrow("Você já marcou esse item hoje");
    expect(mockUploadComprovanteItem).not.toHaveBeenCalled();
    expect(mockMarcacaoCreate).not.toHaveBeenCalled();
  });

  it("rejeita sem arquivo", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: true,
      categoria: { desafioId: "d1" },
    });
    mockMarcacaoFindUnique.mockResolvedValue(null);

    await expect(
      marcarItemComFoto("i1", buildFormDataComArquivo("foto")),
    ).rejects.toThrow("Envie uma foto");
    expect(mockUploadComprovanteItem).not.toHaveBeenCalled();
    expect(mockMarcacaoCreate).not.toHaveBeenCalled();
  });

  it("[rotação 90] faz upload da foto e cria a marcação pendente (validado: false)", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: true,
      categoria: { desafioId: "d1" },
    });
    mockMarcacaoFindUnique.mockResolvedValue(null);
    mockUploadComprovanteItem.mockResolvedValue("comprovantes-item/cliente-1/abc.webp");
    mockMarcacaoCreate.mockResolvedValue({});

    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });
    const formData = buildFormDataComArquivo("foto", arquivo);
    formData.set("rotacao", "90");
    await marcarItemComFoto("i1", formData);

    expect(mockUploadComprovanteItem).toHaveBeenCalledWith(arquivo, "cliente-1", 90);
    expect(mockMarcacaoCreate).toHaveBeenCalledWith({
      data: {
        itemId: "i1",
        clienteId: "cliente-1",
        data: expect.any(Date),
        fotoChave: "comprovantes-item/cliente-1/abc.webp",
        validado: false,
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");
  });

  it("rejeita rotação manipulada da foto do item sem upload nem marcação", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({ id: "i1", exigeFoto: true, categoria: {} });
    mockMarcacaoFindUnique.mockResolvedValue(null);
    const formData = buildFormDataComArquivo(
      "foto",
      new File(["x"], "foto.png", { type: "image/png" }),
    );
    formData.set("rotacao", "45");

    await expect(marcarItemComFoto("i1", formData)).rejects.toThrow(
      "Rotação de imagem inválida.",
    );
    expect(mockUploadComprovanteItem).not.toHaveBeenCalled();
    expect(mockMarcacaoCreate).not.toHaveBeenCalled();
  });

  it("faz upload da foto e cria a marcação pendente (validado: false)", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: true,
      categoria: { desafioId: "d1" },
    });
    mockMarcacaoFindUnique.mockResolvedValue(null);
    mockUploadComprovanteItem.mockResolvedValue("comprovantes-item/cliente-1/abc.webp");
    mockMarcacaoCreate.mockResolvedValue({});

    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });
    await marcarItemComFoto("i1", buildFormDataComArquivo("foto", arquivo));

    expect(mockUploadComprovanteItem).toHaveBeenCalledWith(arquivo, "cliente-1", 0);
    expect(mockMarcacaoCreate).toHaveBeenCalledWith({
      data: {
        itemId: "i1",
        clienteId: "cliente-1",
        data: expect.any(Date),
        fotoChave: "comprovantes-item/cliente-1/abc.webp",
        validado: false,
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");
  });

  it("[notificação] faz upload da foto e cria a marcação pendente (validado: false)", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockItemFindUniqueOrThrow.mockResolvedValue({
      id: "i1",
      exigeFoto: true,
      categoria: { desafioId: "d1" },
    });
    mockMarcacaoFindUnique.mockResolvedValue(null);
    mockUploadComprovanteItem.mockResolvedValue("comprovantes-item/cliente-1/abc.webp");
    mockMarcacaoCreate.mockResolvedValue({});

    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });
    await marcarItemComFoto("i1", buildFormDataComArquivo("foto", arquivo));

    expect(mockUploadComprovanteItem).toHaveBeenCalledWith(arquivo, "cliente-1", 0);
    expect(mockMarcacaoCreate).toHaveBeenCalledWith({
      data: {
        itemId: "i1",
        clienteId: "cliente-1",
        data: expect.any(Date),
        fotoChave: "comprovantes-item/cliente-1/abc.webp",
        validado: false,
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");

    await executarTarefasAgendadas();
    expect(mockNotificarGestao).toHaveBeenCalledWith({
      tipo: "FOTO_AGUARDANDO_APROVACAO",
      link: "/painel/aprovacoes",
      atorId: "cliente-1",
    });
  });
});

describe("enviarFotoAntes", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset();
    mockDesafioFindFirst.mockReset();
    mockJornadaFindUnique.mockReset();
    mockJornadaUpsert.mockReset();
    mockUploadFotoJornada.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("repassa a rotação escolhida no preview pro upload", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValueOnce({ id: "d1" });
    mockJornadaFindUnique.mockResolvedValue(null);
    mockUploadFotoJornada.mockResolvedValue("jornada-desafio/cliente-1/nova.webp");
    mockJornadaUpsert.mockResolvedValue({});
    const formData = buildFormDataComArquivo(
      "foto",
      new File(["x"], "foto.png", { type: "image/png" }),
    );
    formData.set("rotacao", "90");

    await enviarFotoAntes(formData);

    expect(mockUploadFotoJornada).toHaveBeenCalledWith(expect.anything(), "cliente-1", 90);
  });

  it("rejeita rotação manipulada antes de buscar o desafio e sem upload", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    const formData = buildFormDataComArquivo(
      "foto",
      new File(["x"], "foto.png", { type: "image/png" }),
    );
    formData.set("rotacao", "x");

    await expect(enviarFotoAntes(formData)).rejects.toThrow("Rotação de imagem inválida.");
    expect(mockDesafioFindFirst).not.toHaveBeenCalled();
    expect(mockUploadFotoJornada).not.toHaveBeenCalled();
  });

  it("exige papel CLIENTE", async () => {
    mockRequererPapel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(enviarFotoAntes(buildFormDataComArquivo("foto"))).rejects.toThrow(
      "Acesso negado",
    );
    expect(mockDesafioFindFirst).not.toHaveBeenCalled();
  });

  it("rejeita se não houver nenhum desafio (nem ativo, nem encerrado)", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

    const arquivo = new File(["x"], "foto.png", { type: "image/png" });
    await expect(
      enviarFotoAntes(buildFormDataComArquivo("foto", arquivo)),
    ).rejects.toThrow("Nenhum desafio disponível no momento");
    expect(mockUploadFotoJornada).not.toHaveBeenCalled();
  });

  it("rejeita sem arquivo", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValueOnce({ id: "d1" });

    await expect(enviarFotoAntes(buildFormDataComArquivo("foto"))).rejects.toThrow(
      "Envie uma foto",
    );
    expect(mockUploadFotoJornada).not.toHaveBeenCalled();
  });

  it("usa o desafio ativo quando existe, sem checar o encerrado", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValueOnce({ id: "d1" });
    mockJornadaFindUnique.mockResolvedValue(null);
    mockUploadFotoJornada.mockResolvedValue("jornada-desafio/cliente-1/nova.webp");
    mockJornadaUpsert.mockResolvedValue({});

    const arquivo = new File(["x"], "foto.png", { type: "image/png" });
    await enviarFotoAntes(buildFormDataComArquivo("foto", arquivo));

    expect(mockDesafioFindFirst).toHaveBeenCalledTimes(1);
    expect(mockJornadaUpsert).toHaveBeenCalledWith({
      where: { desafioId_clienteId: { desafioId: "d1", clienteId: "cliente-1" } },
      create: {
        desafioId: "d1",
        clienteId: "cliente-1",
        fotoAntesChave: "jornada-desafio/cliente-1/nova.webp",
      },
      update: { fotoAntesChave: "jornada-desafio/cliente-1/nova.webp" },
    });
  });

  it("cai pro desafio encerrado mais recente quando não há nenhum ativo", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "d-antigo" });
    mockJornadaFindUnique.mockResolvedValue(null);
    mockUploadFotoJornada.mockResolvedValue("jornada-desafio/cliente-1/nova.webp");
    mockJornadaUpsert.mockResolvedValue({});

    const arquivo = new File(["x"], "foto.png", { type: "image/png" });
    await enviarFotoAntes(buildFormDataComArquivo("foto", arquivo));

    expect(mockDesafioFindFirst).toHaveBeenNthCalledWith(2, {
      where: { ativo: false },
      orderBy: { criadoEm: "desc" },
    });
    expect(mockJornadaUpsert).toHaveBeenCalledWith({
      where: { desafioId_clienteId: { desafioId: "d-antigo", clienteId: "cliente-1" } },
      create: {
        desafioId: "d-antigo",
        clienteId: "cliente-1",
        fotoAntesChave: "jornada-desafio/cliente-1/nova.webp",
      },
      update: { fotoAntesChave: "jornada-desafio/cliente-1/nova.webp" },
    });
  });

  it("apaga a foto antiga ao trocar por uma nova", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValueOnce({ id: "d1" });
    mockJornadaFindUnique.mockResolvedValue({
      fotoAntesChave: "jornada-desafio/cliente-1/antiga.webp",
    });
    mockUploadFotoJornada.mockResolvedValue("jornada-desafio/cliente-1/nova.webp");
    mockJornadaUpsert.mockResolvedValue({});

    const arquivo = new File(["x"], "foto.png", { type: "image/png" });
    await enviarFotoAntes(buildFormDataComArquivo("foto", arquivo));

    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "jornada-desafio/cliente-1/antiga.webp",
      expect.any(String),
    );
  });
});

describe("enviarFotoDepois", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset();
    mockDesafioFindFirst.mockReset();
    mockJornadaFindUnique.mockReset();
    mockJornadaUpsert.mockReset();
    mockUploadFotoJornada.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("rejeita rotação manipulada antes de buscar o desafio e sem upload", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    const formData = buildFormDataComArquivo(
      "foto",
      new File(["x"], "foto.png", { type: "image/png" }),
    );
    formData.set("rotacao", "45");

    await expect(enviarFotoDepois(formData)).rejects.toThrow("Rotação de imagem inválida.");
    expect(mockDesafioFindFirst).not.toHaveBeenCalled();
    expect(mockUploadFotoJornada).not.toHaveBeenCalled();
  });

  it("usa o desafio encerrado mais recente quando não há nenhum ativo", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "d-antigo" });
    mockJornadaFindUnique.mockResolvedValue(null);
    mockUploadFotoJornada.mockResolvedValue("jornada-desafio/cliente-1/nova.webp");
    mockJornadaUpsert.mockResolvedValue({});

    const arquivo = new File(["x"], "foto.png", { type: "image/png" });
    await enviarFotoDepois(buildFormDataComArquivo("foto", arquivo));

    expect(mockJornadaUpsert).toHaveBeenCalledWith({
      where: { desafioId_clienteId: { desafioId: "d-antigo", clienteId: "cliente-1" } },
      create: {
        desafioId: "d-antigo",
        clienteId: "cliente-1",
        fotoDepoisChave: "jornada-desafio/cliente-1/nova.webp",
      },
      update: { fotoDepoisChave: "jornada-desafio/cliente-1/nova.webp" },
    });
  });

  it("apaga a foto antiga ao trocar por uma nova", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValueOnce({ id: "d1" });
    mockJornadaFindUnique.mockResolvedValue({
      fotoDepoisChave: "jornada-desafio/cliente-1/antiga.webp",
    });
    mockUploadFotoJornada.mockResolvedValue("jornada-desafio/cliente-1/nova.webp");
    mockJornadaUpsert.mockResolvedValue({});

    const arquivo = new File(["x"], "foto.png", { type: "image/png" });
    await enviarFotoDepois(buildFormDataComArquivo("foto", arquivo));

    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "jornada-desafio/cliente-1/antiga.webp",
      expect.any(String),
    );
  });
});

describe.each([
  ["enviarFotoAntes", enviarFotoAntes, "fotoAntesChave"],
  ["enviarFotoDepois", enviarFotoDepois, "fotoDepoisChave"],
] as const)("%s — consistência banco/R2", (_nome, acao, campo) => {
  beforeEach(() => {
    mockRequererPapel.mockReset().mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockReset().mockResolvedValue({ id: "d1" });
    mockJornadaFindUnique.mockReset().mockResolvedValue({
      [campo]: "jornada-desafio/cliente-1/antiga.webp",
    });
    mockJornadaUpsert.mockReset();
    mockUploadFotoJornada
      .mockReset()
      .mockResolvedValue("jornada-desafio/cliente-1/nova.webp");
    mockRevalidatePath.mockReset();
  });

  const arquivo = () => new File(["x"], "foto.png", { type: "image/png" });

  it("faz upload, atualiza o banco e só então apaga a foto antiga", async () => {
    const ordem: string[] = [];
    mockUploadFotoJornada.mockImplementation(async () => {
      ordem.push("upload");
      return "jornada-desafio/cliente-1/nova.webp";
    });
    mockJornadaUpsert.mockImplementation(async () => {
      ordem.push("banco");
    });
    mockApagarObjeto.mockImplementation(async () => {
      ordem.push("apagar-antiga");
    });

    await acao(buildFormDataComArquivo("foto", arquivo()));

    expect(ordem).toEqual(["upload", "banco", "apagar-antiga"]);
  });

  it("se o banco falhar, apaga a foto NOVA, mantém a antiga e relança o erro original", async () => {
    mockJornadaUpsert.mockRejectedValue(new Error("falha no banco"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      acao(buildFormDataComArquivo("foto", arquivo())),
    ).rejects.toThrow("Não foi possível concluir a ação.");

    expect(mockApagarObjeto).toHaveBeenCalledTimes(1);
    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "jornada-desafio/cliente-1/nova.webp",
      expect.any(String),
    );
    expect(console.error).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ message: "falha no banco" }),
    );
  });

  it("primeira foto (sem antiga) e falha no banco: apaga só a nova", async () => {
    mockJornadaFindUnique.mockResolvedValue(null);
    mockJornadaUpsert.mockRejectedValue(new Error("falha no banco"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      acao(buildFormDataComArquivo("foto", arquivo())),
    ).rejects.toThrow();

    expect(mockApagarObjeto).toHaveBeenCalledTimes(1);
    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "jornada-desafio/cliente-1/nova.webp",
      expect.any(String),
    );
  });
});

describe("marcarAvisoEncerramentoVisto", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset();
    mockDesafioFindFirst.mockReset();
    mockJornadaUpsert.mockReset();
    mockRevalidatePath.mockReset();
  });

  it("exige papel CLIENTE", async () => {
    mockRequererPapel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(marcarAvisoEncerramentoVisto()).rejects.toThrow("Acesso negado");
    expect(mockDesafioFindFirst).not.toHaveBeenCalled();
  });

  it("rejeita se não houver desafio encerrado", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue(null);

    await expect(marcarAvisoEncerramentoVisto()).rejects.toThrow(
      "Nenhum desafio encerrado encontrado",
    );
    expect(mockJornadaUpsert).not.toHaveBeenCalled();
  });

  it("marca o aviso como visto pro desafio encerrado mais recente", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue({ id: "d1" });
    mockJornadaUpsert.mockResolvedValue({});

    await marcarAvisoEncerramentoVisto();

    expect(mockDesafioFindFirst).toHaveBeenCalledWith({
      where: { ativo: false },
      orderBy: { criadoEm: "desc" },
    });
    expect(mockJornadaUpsert).toHaveBeenCalledWith({
      where: { desafioId_clienteId: { desafioId: "d1", clienteId: "cliente-1" } },
      create: { desafioId: "d1", clienteId: "cliente-1", avisoEncerramentoVisto: true },
      update: { avisoEncerramentoVisto: true },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");
  });
});

describe("salvarReflexao", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset();
    mockDesafioFindFirst.mockReset();
    mockJornadaUpsert.mockReset();
    mockRevalidatePath.mockReset();
  });

  function buildFormDataReflexao(campos: Record<string, string>) {
    const formData = new FormData();
    for (const [chave, valor] of Object.entries(campos)) {
      formData.set(chave, valor);
    }
    return formData;
  }

  it("exige papel CLIENTE", async () => {
    mockRequererPapel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(salvarReflexao(buildFormDataReflexao({}))).rejects.toThrow(
      "Acesso negado",
    );
    expect(mockDesafioFindFirst).not.toHaveBeenCalled();
  });

  it("rejeita se não houver desafio encerrado", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue(null);

    await expect(salvarReflexao(buildFormDataReflexao({}))).rejects.toThrow(
      "Nenhum desafio encerrado encontrado",
    );
    expect(mockJornadaUpsert).not.toHaveBeenCalled();
  });

  it("salva as três respostas, com null nos campos deixados em branco", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue({ id: "d1" });
    mockJornadaUpsert.mockResolvedValue({});

    await salvarReflexao(
      buildFormDataReflexao({ reflexaoMudou: "Tudo", reflexaoOrgulho: "Disciplina" }),
    );

    expect(mockJornadaUpsert).toHaveBeenCalledWith({
      where: { desafioId_clienteId: { desafioId: "d1", clienteId: "cliente-1" } },
      create: {
        desafioId: "d1",
        clienteId: "cliente-1",
        reflexaoMudou: "Tudo",
        reflexaoOrgulho: "Disciplina",
        reflexaoContinuar: null,
      },
      update: {
        reflexaoMudou: "Tudo",
        reflexaoOrgulho: "Disciplina",
        reflexaoContinuar: null,
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/cliente/desafios");
  });

  it("aceita resposta com exatamente 280 caracteres", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue({ id: "d1" });
    mockJornadaUpsert.mockResolvedValue({});
    const texto = "a".repeat(280);

    await salvarReflexao(buildFormDataReflexao({ reflexaoMudou: texto }));

    expect(mockJornadaUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ reflexaoMudou: texto }) }),
    );
  });

  it("rejeita resposta acima de 280 caracteres com AppError e não grava nada", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue({ id: "d1" });

    await expect(
      salvarReflexao(
        buildFormDataReflexao({ reflexaoMudou: "ok", reflexaoOrgulho: "a".repeat(281) }),
      ),
    ).rejects.toThrow(
      'A resposta "Do que mais me orgulho?" passou de 280 caracteres. Encurte para salvar.',
    );
    expect(mockJornadaUpsert).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("conta quebra de linha \\r\\n como 1 caractere, igual ao contador do formulário, e grava com \\n", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "cliente-1" } });
    mockDesafioFindFirst.mockResolvedValue({ id: "d1" });
    mockJornadaUpsert.mockResolvedValue({});
    // 271 letras + 9 quebras = 280 no navegador; 289 se o \r contasse.
    const noNavegador = Array.from({ length: 10 }, () => "a".repeat(27)).join("\n") + "b";
    expect(noNavegador.length).toBe(280);

    await salvarReflexao(
      buildFormDataReflexao({ reflexaoContinuar: noNavegador.replaceAll("\n", "\r\n") }),
    );

    expect(mockJornadaUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ reflexaoContinuar: noNavegador }),
      }),
    );
  });
});
