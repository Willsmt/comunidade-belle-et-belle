import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/actions/executar-action";

const {
  mockRequererPapel,
  mockFindUniqueVinculo,
  mockCreate,
  mockRevalidatePath,
  mockUploadPlano,
  mockApagarObjeto,
  mockGarantirCotaPlanos,
} = vi.hoisted(() => ({
  mockRequererPapel: vi.fn(),
  mockFindUniqueVinculo: vi.fn(),
  mockCreate: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockUploadPlano: vi.fn(),
  mockApagarObjeto: vi.fn(),
  mockGarantirCotaPlanos: vi.fn(),
}));

vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererPapel: mockRequererPapel,
}));
const { tarefasAgendadas, mockNotificar } = vi.hoisted(() => ({
  tarefasAgendadas: [] as Array<() => Promise<unknown>>,
  mockNotificar: vi.fn(),
}));

vi.mock("@/lib/notificacoes/agendar", () => ({
  agendarNotificacao: (tarefa: () => Promise<unknown>) => {
    tarefasAgendadas.push(tarefa);
  },
}));
vi.mock("@/lib/notificacoes/notificar", () => ({ notificar: mockNotificar }));

// Simula o "depois da resposta": roda o que a action agendou.
async function executarTarefasAgendadas() {
  for (const tarefa of tarefasAgendadas.splice(0)) await tarefa();
}

beforeEach(() => {
  tarefasAgendadas.length = 0;
  mockNotificar.mockReset().mockResolvedValue(undefined);
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    vinculoParceria: { findUnique: mockFindUniqueVinculo },
    planoRecebido: { create: mockCreate },
  },
}));
vi.mock("@/lib/storage/cotas", () => ({
  garantirCotaPlanos: mockGarantirCotaPlanos,
}));
vi.mock("next/cache", () => ({ revalidatePath: mockRevalidatePath }));
vi.mock("@/lib/storage/planos", () => ({ uploadPlano: mockUploadPlano }));
vi.mock("@/lib/storage/objetos", () => ({
  apagarObjetoEmMelhorEsforco: mockApagarObjeto,
}));

import { enviarPlano } from "./actions";

function buildArquivo() {
  return new File(["conteudo"], "plano.pdf", { type: "application/pdf" });
}

function buildFormData(campos: Record<string, string>, arquivo?: File) {
  const formData = new FormData();
  for (const [chave, valor] of Object.entries(campos)) {
    formData.set(chave, valor);
  }
  if (arquivo) {
    formData.set("arquivo", arquivo);
  }
  return formData;
}

describe("enviarPlano", () => {
  beforeEach(() => {
    mockRequererPapel.mockReset();
    mockFindUniqueVinculo.mockReset();
    mockCreate.mockReset();
    mockRevalidatePath.mockReset();
    mockUploadPlano.mockReset();
    mockApagarObjeto.mockReset().mockResolvedValue(undefined);
    mockGarantirCotaPlanos.mockReset().mockResolvedValue(undefined);
  });

  it("exige o papel PARCERIA", async () => {
    mockRequererPapel.mockRejectedValue(new AppError("Acesso negado"));

    await expect(
      enviarPlano(
        buildFormData({ clienteId: "c1", tipo: "TREINO" }, buildArquivo()),
      ),
    ).rejects.toThrow("Acesso negado");
    expect(mockUploadPlano).not.toHaveBeenCalled();
  });

  it("rejeita sem clienteId", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });

    await expect(
      enviarPlano(buildFormData({ tipo: "TREINO" }, buildArquivo())),
    ).rejects.toThrow("Selecione a cliente");
  });

  it("rejeita tipo inválido", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });

    await expect(
      enviarPlano(
        buildFormData({ clienteId: "c1", tipo: "INVALIDO" }, buildArquivo()),
      ),
    ).rejects.toThrow("Selecione o tipo do plano");
  });

  it("rejeita sem arquivo", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });

    await expect(
      enviarPlano(buildFormData({ clienteId: "c1", tipo: "TREINO" })),
    ).rejects.toThrow("Selecione um arquivo PDF");
  });

  it("rejeita se a cliente não está vinculada a essa parceria", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });
    mockFindUniqueVinculo.mockResolvedValue(null);

    await expect(
      enviarPlano(
        buildFormData({ clienteId: "c1", tipo: "TREINO" }, buildArquivo()),
      ),
    ).rejects.toThrow("Cliente não vinculada a você");
    expect(mockUploadPlano).not.toHaveBeenCalled();
  });

  it("rejeita se o vínculo existe mas está inativo", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });
    mockFindUniqueVinculo.mockResolvedValue({ ativo: false });

    await expect(
      enviarPlano(
        buildFormData({ clienteId: "c1", tipo: "TREINO" }, buildArquivo()),
      ),
    ).rejects.toThrow("Cliente não vinculada a você");
    expect(mockUploadPlano).not.toHaveBeenCalled();
  });

  it("rejeita sem chamar upload nem criar registro quando a cota estoura", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });
    mockFindUniqueVinculo.mockResolvedValue({ ativo: true });
    mockGarantirCotaPlanos.mockRejectedValue(
      new AppError("Você atingiu o limite de 5 planos enviados nas últimas 24 horas. Tente novamente mais tarde."),
    );

    await expect(
      enviarPlano(
        buildFormData({ clienteId: "c1", tipo: "TREINO" }, buildArquivo()),
      ),
    ).rejects.toThrow("Você atingiu o limite de 5 planos");

    expect(mockGarantirCotaPlanos).toHaveBeenCalledWith("parceria-1");
    expect(mockUploadPlano).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("envia e cria o registro com parceriaId da sessão e título null quando vazio", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });
    mockFindUniqueVinculo.mockResolvedValue({ ativo: true });
    mockUploadPlano.mockResolvedValue("planos/c1/abc.pdf");
    mockCreate.mockResolvedValue({});

    await enviarPlano(
      buildFormData({ clienteId: "c1", tipo: "DIETA" }, buildArquivo()),
    );

    expect(mockFindUniqueVinculo).toHaveBeenCalledWith({
      where: {
        clienteId_parceriaId: { clienteId: "c1", parceriaId: "parceria-1" },
      },
    });
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        clienteId: "c1",
        parceriaId: "parceria-1",
        tipo: "DIETA",
        titulo: null,
        arquivoChave: "planos/c1/abc.pdf",
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/parceria/planos");
    expect(mockApagarObjeto).not.toHaveBeenCalled();
  });


  it("[notificação] envia e cria o registro com parceriaId da sessão e título null quando vazio", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });
    mockFindUniqueVinculo.mockResolvedValue({ ativo: true });
    mockUploadPlano.mockResolvedValue("planos/c1/abc.pdf");
    mockCreate.mockResolvedValue({});

    await enviarPlano(
      buildFormData({ clienteId: "c1", tipo: "DIETA" }, buildArquivo()),
    );

    expect(mockFindUniqueVinculo).toHaveBeenCalledWith({
      where: {
        clienteId_parceriaId: { clienteId: "c1", parceriaId: "parceria-1" },
      },
    });
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        clienteId: "c1",
        parceriaId: "parceria-1",
        tipo: "DIETA",
        titulo: null,
        arquivoChave: "planos/c1/abc.pdf",
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/parceria/planos");
    expect(mockApagarObjeto).not.toHaveBeenCalled();

    await executarTarefasAgendadas();
    expect(mockNotificar).toHaveBeenCalledWith(
      expect.objectContaining({
        destinatarioId: expect.any(String),
        tipo: "PLANO_RECEBIDO",
        link: "/cliente/planos",
      }),
    );
  });
  it("se a escrita no banco falhar, apaga o PDF recém-enviado e relança o erro original", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });
    mockFindUniqueVinculo.mockResolvedValue({ ativo: true });
    mockUploadPlano.mockResolvedValue("planos/c1/abc.pdf");
    mockCreate.mockRejectedValue(new Error("falha no banco"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      enviarPlano(
        buildFormData({ clienteId: "c1", tipo: "DIETA" }, buildArquivo()),
      ),
    ).rejects.toThrow("Não foi possível concluir a ação.");

    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "planos/c1/abc.pdf",
      expect.any(String),
    );
    expect(console.error).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ message: "falha no banco" }),
    );
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });


  it("[notificação] se a escrita no banco falhar, apaga o PDF recém-enviado e relança o erro original", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });
    mockFindUniqueVinculo.mockResolvedValue({ ativo: true });
    mockUploadPlano.mockResolvedValue("planos/c1/abc.pdf");
    mockCreate.mockRejectedValue(new Error("falha no banco"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      enviarPlano(
        buildFormData({ clienteId: "c1", tipo: "DIETA" }, buildArquivo()),
      ),
    ).rejects.toThrow("Não foi possível concluir a ação.");

    expect(mockApagarObjeto).toHaveBeenCalledWith(
      "planos/c1/abc.pdf",
      expect.any(String),
    );
    expect(console.error).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ message: "falha no banco" }),
    );
    expect(mockRevalidatePath).not.toHaveBeenCalled();

    await executarTarefasAgendadas();
    expect(mockNotificar).not.toHaveBeenCalled();
  });
  it("salva o título quando preenchido", async () => {
    mockRequererPapel.mockResolvedValue({ user: { id: "parceria-1" } });
    mockFindUniqueVinculo.mockResolvedValue({ ativo: true });
    mockUploadPlano.mockResolvedValue("planos/c1/abc.pdf");
    mockCreate.mockResolvedValue({});

    await enviarPlano(
      buildFormData(
        { clienteId: "c1", tipo: "TREINO", titulo: "  Fase 2  " },
        buildArquivo(),
      ),
    );

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ titulo: "Fase 2" }) }),
    );
  });
});
