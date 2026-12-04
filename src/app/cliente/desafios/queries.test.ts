import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockAuth,
  mockFindFirst,
  mockFindMany,
  mockUserFindMany,
  mockCalcularPontuacao,
  mockJornadaFindUnique,
  mockGerarUrlAssinada,
  mockGerarUrlAssinadaPerfil,
} = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockFindFirst: vi.fn(),
  mockFindMany: vi.fn(),
  mockUserFindMany: vi.fn(),
  mockCalcularPontuacao: vi.fn(),
  mockJornadaFindUnique: vi.fn(),
  mockGerarUrlAssinada: vi.fn(),
  mockGerarUrlAssinadaPerfil: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    desafio: { findFirst: mockFindFirst },
    marcacaoItem: { findMany: mockFindMany },
    user: { findMany: mockUserFindMany },
    jornadaDesafio: { findUnique: mockJornadaFindUnique },
  },
}));
vi.mock("@/lib/desafios/pontuacao", () => ({
  calcularPontuacao: mockCalcularPontuacao,
}));
vi.mock("@/lib/storage/jornada-desafio", () => ({
  gerarUrlAssinada: mockGerarUrlAssinada,
}));
vi.mock("@/lib/storage/perfil", () => ({
  gerarUrlAssinadaCacheavel: mockGerarUrlAssinadaPerfil,
}));

import { obterDesafioAtivoParaCliente, obterFluxoEncerramento } from "./queries";

describe("obterDesafioAtivoParaCliente", () => {
  beforeEach(() => {
    mockAuth.mockReset();
    mockFindFirst.mockReset();
    mockFindMany.mockReset();
    mockUserFindMany.mockReset();
    mockUserFindMany.mockResolvedValue([]);
    mockCalcularPontuacao.mockReset();
    mockCalcularPontuacao.mockResolvedValue([]);
    mockJornadaFindUnique.mockReset();
    mockGerarUrlAssinada.mockReset();
    mockGerarUrlAssinadaPerfil.mockReset();
  });

  it("exige sessão válida", async () => {
    mockAuth.mockResolvedValue(null);

    await expect(obterDesafioAtivoParaCliente()).rejects.toThrow("Sessão inválida");
    expect(mockFindFirst).not.toHaveBeenCalled();
  });

  it("retorna null quando não há desafio ativo", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue(null);

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado).toBeNull();
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it("busca o desafio ativo com categorias/itens, desafios surpresa e a jornada do cliente", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue({
      id: "d1",
      categorias: [],
      dataInicio: new Date("2026-08-01T00:00:00.000Z"),
    });
    mockFindMany
      .mockResolvedValueOnce([{ itemId: "i1" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mockJornadaFindUnique.mockResolvedValue(null);

    const resultado = await obterDesafioAtivoParaCliente();

    expect(mockJornadaFindUnique).toHaveBeenCalledWith({
      where: { desafioId_clienteId: { desafioId: "d1", clienteId: "cliente-1" } },
    });
    expect(resultado?.fotoAntesUrl).toBeNull();
    expect(resultado?.fotoDepoisUrl).toBeNull();
    expect(mockGerarUrlAssinada).not.toHaveBeenCalled();
  });

  it("gera signed URL das fotos quando a jornada já tem chaves salvas", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue({
      id: "d1",
      categorias: [],
      dataInicio: new Date("2026-08-01T00:00:00.000Z"),
    });
    mockFindMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mockJornadaFindUnique.mockResolvedValue({
      fotoAntesChave: "jornada-desafio/cliente-1/antes.webp",
      fotoDepoisChave: "jornada-desafio/cliente-1/depois.webp",
    });
    mockGerarUrlAssinada
      .mockResolvedValueOnce("https://url-antes.exemplo")
      .mockResolvedValueOnce("https://url-depois.exemplo");

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado?.fotoAntesUrl).toBe("https://url-antes.exemplo");
    expect(resultado?.fotoDepoisUrl).toBe("https://url-depois.exemplo");
  });

  function prepararDesafioAtivo() {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue({
      id: "d1",
      categorias: [],
      dataInicio: new Date("2026-08-01T00:00:00.000Z"),
    });
    mockFindMany.mockResolvedValue([]);
    mockJornadaFindUnique.mockResolvedValue(null);
  }

  it("calcula o ranking pela fonte oficial: semanal com período, geral sem", async () => {
    prepararDesafioAtivo();

    await obterDesafioAtivoParaCliente();

    expect(mockCalcularPontuacao).toHaveBeenCalledTimes(2);
    expect(mockCalcularPontuacao).toHaveBeenCalledWith("d1", {
      inicio: expect.any(Date),
      fim: expect.any(Date),
    });
    expect(mockCalcularPontuacao).toHaveBeenCalledWith("d1", undefined);
    expect(mockUserFindMany).not.toHaveBeenCalled();
  });

  it("mantém a ordem e os pontos da fonte oficial e busca só as pessoas pontuadas", async () => {
    prepararDesafioAtivo();
    mockCalcularPontuacao.mockResolvedValue([
      { clienteId: "cliente-2", pontos: 10 },
      { clienteId: "cliente-1", pontos: 8 },
    ]);
    mockUserFindMany.mockResolvedValue([
      { id: "cliente-1", name: "Você", image: null, perfil: null },
      { id: "cliente-2", name: "Marina", image: null, perfil: null },
    ]);

    const resultado = await obterDesafioAtivoParaCliente();

    expect(mockUserFindMany).toHaveBeenCalledWith({
      where: { id: { in: ["cliente-2", "cliente-1"] } },
      select: { id: true, name: true, image: true, perfil: { select: { fotoChave: true } } },
    });
    expect(resultado?.rankingGeral).toEqual([
      { clienteId: "cliente-2", nome: "Marina", pontos: 10, fotoUrl: null },
      { clienteId: "cliente-1", nome: "Você", pontos: 8, fotoUrl: null },
    ]);
  });

  it("descarta do ranking quem pontuou mas não voltou na busca de pessoas (conta apagada no meio)", async () => {
    prepararDesafioAtivo();
    mockCalcularPontuacao.mockResolvedValue([
      { clienteId: "cliente-apagada", pontos: 30 },
      { clienteId: "cliente-1", pontos: 8 },
    ]);
    mockUserFindMany.mockResolvedValue([
      { id: "cliente-1", name: "Você", image: null, perfil: null },
    ]);

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado?.rankingGeral).toEqual([
      { clienteId: "cliente-1", nome: "Você", pontos: 8, fotoUrl: null },
    ]);
    expect(resultado?.rankingSemanal).toEqual(resultado?.rankingGeral);
  });

  it("no ranking, usa a foto de perfil própria quando o cliente tem fotoChave", async () => {
    prepararDesafioAtivo();
    mockCalcularPontuacao.mockResolvedValue([{ clienteId: "cliente-2", pontos: 10 }]);
    mockUserFindMany.mockResolvedValue([
      {
        id: "cliente-2",
        name: "Marina",
        image: "https://google.exemplo/foto.jpg",
        perfil: { fotoChave: "perfis-cliente/cliente-2/foto.webp" },
      },
    ]);
    mockGerarUrlAssinadaPerfil.mockResolvedValue("https://url-assinada-propria.exemplo");

    const resultado = await obterDesafioAtivoParaCliente();

    expect(mockGerarUrlAssinadaPerfil).toHaveBeenCalledWith(
      "perfis-cliente/cliente-2/foto.webp",
    );
    expect(resultado?.rankingSemanal[0]?.fotoUrl).toBe(
      "https://url-assinada-propria.exemplo",
    );
  });

  it("no ranking, cai pro image do Google quando o cliente não tem fotoChave", async () => {
    prepararDesafioAtivo();
    mockCalcularPontuacao.mockResolvedValue([{ clienteId: "cliente-2", pontos: 10 }]);
    mockUserFindMany.mockResolvedValue([
      {
        id: "cliente-2",
        name: "Marina",
        image: "https://google.exemplo/foto.jpg",
        perfil: null,
      },
    ]);

    const resultado = await obterDesafioAtivoParaCliente();

    expect(mockGerarUrlAssinadaPerfil).not.toHaveBeenCalled();
    expect(resultado?.rankingSemanal[0]?.fotoUrl).toBe("https://google.exemplo/foto.jpg");
  });

  it("no ranking, usa 'Membra da comunidade' e nunca o email quando a cliente não tem name", async () => {
    prepararDesafioAtivo();
    mockCalcularPontuacao.mockResolvedValue([{ clienteId: "cliente-2", pontos: 10 }]);
    mockUserFindMany.mockResolvedValue([
      { id: "cliente-2", name: null, image: null, perfil: null },
    ]);

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado?.rankingSemanal[0]?.nome).toBe("Membra da comunidade");
    expect(JSON.stringify(resultado)).not.toContain("@");
  });

  it("itensMarcadosHoje traz o validado de cada marcação (pendente e aprovada)", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue({
      id: "d1",
      categorias: [],
      dataInicio: new Date("2026-08-01T00:00:00.000Z"),
    });
    mockFindMany
      .mockResolvedValueOnce([
        { itemId: "i1", validado: false },
        { itemId: "i2", validado: true },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mockJornadaFindUnique.mockResolvedValue(null);

    const resultado = await obterDesafioAtivoParaCliente();

    expect(resultado?.itensMarcadosHoje.get("i1")).toEqual({ validado: false });
    expect(resultado?.itensMarcadosHoje.get("i2")).toEqual({ validado: true });
  });
});

describe("obterFluxoEncerramento", () => {
  beforeEach(() => {
    mockAuth.mockReset();
    mockFindFirst.mockReset();
    mockFindMany.mockReset();
    mockUserFindMany.mockReset();
    mockUserFindMany.mockResolvedValue([]);
    mockCalcularPontuacao.mockReset();
    mockCalcularPontuacao.mockResolvedValue([]);
    mockJornadaFindUnique.mockReset();
    mockGerarUrlAssinada.mockReset();
    mockGerarUrlAssinadaPerfil.mockReset();
  });

  it("exige sessão válida", async () => {
    mockAuth.mockResolvedValue(null);

    await expect(obterFluxoEncerramento()).rejects.toThrow("Sessão inválida");
  });

  it("retorna null quando não há nenhum desafio encerrado", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue(null);

    const resultado = await obterFluxoEncerramento();

    expect(resultado).toBeNull();
  });

  it("busca o desafio encerrado mais recente com o ranking geral e a jornada do cliente", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue({ id: "d1", titulo: "Glow Up" });
    mockFindMany.mockResolvedValue([]);
    mockJornadaFindUnique.mockResolvedValue(null);

    const resultado = await obterFluxoEncerramento();

    expect(mockFindFirst).toHaveBeenCalledWith({
      where: { ativo: false },
      orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
    });
    expect(mockJornadaFindUnique).toHaveBeenCalledWith({
      where: { desafioId_clienteId: { desafioId: "d1", clienteId: "cliente-1" } },
    });
    expect(resultado?.avisoVisto).toBe(false);
    expect(resultado?.fotoAntesUrl).toBeNull();
    expect(resultado?.fotoDepoisUrl).toBeNull();
  });

  it("retorna os dados salvos da jornada quando já existem", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue({ id: "d1", titulo: "Glow Up" });
    mockFindMany.mockResolvedValue([]);
    mockJornadaFindUnique.mockResolvedValue({
      avisoEncerramentoVisto: true,
      reflexaoMudou: "Tudo",
      reflexaoOrgulho: "Disciplina",
      reflexaoContinuar: "Água",
      fotoAntesChave: "jornada-desafio/cliente-1/antes.webp",
      fotoDepoisChave: "jornada-desafio/cliente-1/depois.webp",
    });
    mockGerarUrlAssinada
      .mockResolvedValueOnce("https://url-antes.exemplo")
      .mockResolvedValueOnce("https://url-depois.exemplo");

    const resultado = await obterFluxoEncerramento();

    expect(resultado?.avisoVisto).toBe(true);
    expect(resultado?.reflexaoMudou).toBe("Tudo");
    expect(resultado?.fotoAntesUrl).toBe("https://url-antes.exemplo");
    expect(resultado?.fotoDepoisUrl).toBe("https://url-depois.exemplo");
  });

  it("usa a fonte oficial (geral, sem período) no ranking final", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    mockFindFirst.mockResolvedValue({ id: "d1", titulo: "Glow Up" });
    mockJornadaFindUnique.mockResolvedValue(null);
    mockCalcularPontuacao.mockResolvedValue([{ clienteId: "cliente-1", pontos: 50 }]);
    mockUserFindMany.mockResolvedValue([
      { id: "cliente-1", name: "Você", image: null, perfil: null },
    ]);

    const resultado = await obterFluxoEncerramento();

    expect(mockCalcularPontuacao).toHaveBeenCalledWith("d1", undefined);
    expect(resultado?.rankingGeral).toEqual([
      { clienteId: "cliente-1", nome: "Você", pontos: 50, fotoUrl: null },
    ]);
  });
});
