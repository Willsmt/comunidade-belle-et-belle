// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import DesafiosClientePage from "./page";
import { redirect } from "next/navigation";
import {
  contarDesafiosAnteriores,
  listarDesafiosAnteriores,
  obterDesafioAtivoParaCliente,
  obterFluxoEncerramento,
} from "./queries";
import { alternarMarcacao } from "./actions";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

vi.mock("@/auth", () => ({ auth: mockAuth }));

vi.mock("./queries", () => ({
  obterDesafioAtivoParaCliente: vi.fn(),
  obterFluxoEncerramento: vi.fn(),
  listarDesafiosAnteriores: vi.fn(),
  contarDesafiosAnteriores: vi.fn(),
}));

vi.mock("./actions", () => ({
  alternarMarcacao: vi.fn(),
  marcarItemComFoto: vi.fn(),
  participarDesafioSurpresa: vi.fn(),
  enviarFotoAntes: vi.fn(),
  enviarFotoDepois: vi.fn(),
  marcarAvisoEncerramentoVisto: vi.fn(),
  salvarReflexao: vi.fn(),
}));

describe("DesafiosClientePage", () => {
  beforeEach(() => {
    mockAuth.mockReset();
    mockAuth.mockResolvedValue({ user: { papeis: ["CLIENTE"] } });
    vi.mocked(obterDesafioAtivoParaCliente).mockReset();
    vi.mocked(obterFluxoEncerramento).mockReset();
    vi.mocked(listarDesafiosAnteriores).mockReset().mockResolvedValue([]);
    vi.mocked(contarDesafiosAnteriores).mockReset().mockResolvedValue(0);
  });

  it("redireciona quem não tem CLIENTE nem GESTORA/ADMIN, sem buscar dados do desafio", async () => {
    mockAuth.mockResolvedValue({ user: { papeis: ["PARCERIA"] } });

    await expect(DesafiosClientePage()).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith("/");
    expect(obterDesafioAtivoParaCliente).not.toHaveBeenCalled();
  });

  it("mostra mensagem quando não há desafio ativo nem encerrado", async () => {
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue(null);
    vi.mocked(obterFluxoEncerramento).mockResolvedValue(null);

    render(await DesafiosClientePage());

    expect(screen.getByText(/nenhum desafio ativo/i)).toBeInTheDocument();
  });

  it("renderiza o desafio ativo com categorias, itens, ranking e a seção de fotos", async () => {
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue({
      desafio: {
        id: "d1",
        titulo: "Glow Up",
        fraseMotivacional: "Você é capaz",
        categorias: [
          {
            id: "c1",
            nome: "Pele",
            cor: "#f5c",
            itens: [
              { id: "i1", descricao: "Hidratar", pontos: 5 },
              { id: "i2", descricao: "Protetor solar", pontos: 3 },
            ],
          },
        ],
        desafiosSurpresa: [],
      },
      itensMarcadosHoje: new Map([["i1", { validado: true }]]),
      rankingSemanal: [{ clienteId: "cliente-1", nome: "Você", pontos: 8, posicao: 1, fotoUrl: null }],
      rankingGeral: [{ clienteId: "cliente-1", nome: "Você", pontos: 20, posicao: 1, fotoUrl: null }],
      clienteId: "cliente-1",
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
    } as never);

    render(await DesafiosClientePage());

    expect(screen.getByText("Glow Up")).toBeInTheDocument();
    expect(screen.getByText("Hidratar")).toBeInTheDocument();
    expect(screen.getAllByText(/nenhuma foto enviada ainda/i)).toHaveLength(2);
  });

  it("item com exigeFoto sem marcação mostra o formulário de envio de foto, não o botão normal", async () => {
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue({
      desafio: {
        id: "d1",
        titulo: "Glow Up",
        fraseMotivacional: null,
        categorias: [
          {
            id: "c1",
            nome: "Pele",
            cor: "#f5c",
            itens: [{ id: "i1", descricao: "Ida à academia", pontos: 10, exigeFoto: true }],
          },
        ],
        desafiosSurpresa: [],
      },
      itensMarcadosHoje: new Map(),
      rankingSemanal: [],
      rankingGeral: [],
      clienteId: "cliente-1",
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
    } as never);

    render(await DesafiosClientePage());

    expect(
      screen.getByRole("form", { name: /marcar ida à academia com foto/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^marcar$/i })).not.toBeInTheDocument();
  });

  it("item com exigeFoto já marcado mostra o status (pendente ou aprovado), não o formulário", async () => {
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue({
      desafio: {
        id: "d1",
        titulo: "Glow Up",
        fraseMotivacional: null,
        categorias: [
          {
            id: "c1",
            nome: "Pele",
            cor: "#f5c",
            itens: [
              { id: "i1", descricao: "Ida à academia", pontos: 10, exigeFoto: true },
              { id: "i2", descricao: "Corrida", pontos: 10, exigeFoto: true },
            ],
          },
        ],
        desafiosSurpresa: [],
      },
      itensMarcadosHoje: new Map([
        ["i1", { validado: false }],
        ["i2", { validado: true }],
      ]),
      rankingSemanal: [],
      rankingGeral: [],
      clienteId: "cliente-1",
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
    } as never);

    render(await DesafiosClientePage());

    expect(screen.getByText(/aguardando aprovação da patty/i)).toBeInTheDocument();
    expect(screen.getByText(/marcado ✓/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /marcar ida à academia com foto/i }),
    ).not.toBeInTheDocument();
  });

  it("US4 (não regressão): item sem exigeFoto soma ponto na hora, independente do estado do item com exigeFoto ao lado", async () => {
    vi.mocked(alternarMarcacao).mockResolvedValue(undefined);
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue({
      desafio: {
        id: "d1",
        titulo: "Glow Up",
        fraseMotivacional: null,
        categorias: [
          {
            id: "c1",
            nome: "Pele",
            cor: "#f5c",
            itens: [
              { id: "i1", descricao: "Ida à academia", pontos: 10, exigeFoto: true },
              { id: "i2", descricao: "Beber água", pontos: 3, exigeFoto: false },
            ],
          },
        ],
        desafiosSurpresa: [],
      },
      itensMarcadosHoje: new Map([["i1", { validado: false }]]),
      rankingSemanal: [],
      rankingGeral: [],
      clienteId: "cliente-1",
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
    } as never);

    render(await DesafiosClientePage());

    expect(screen.getByText(/aguardando aprovação da patty/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /marcar ida à academia com foto/i }),
    ).not.toBeInTheDocument();

    const botaoMarcar = screen.getByRole("button", { name: /^marcar$/i });
    fireEvent.click(botaoMarcar);

    await waitFor(() => expect(alternarMarcacao).toHaveBeenCalledWith("i2"));
  });

  it("mostra o aviso de encerramento com o ranking final quando ainda não foi visto", async () => {
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue(null);
    vi.mocked(obterFluxoEncerramento).mockResolvedValue({
      desafio: { id: "d1", titulo: "Glow Up" },
      clienteId: "cliente-1",
      avisoVisto: false,
      reflexaoMudou: null,
      reflexaoOrgulho: null,
      reflexaoContinuar: null,
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
      rankingGeral: [{ clienteId: "cliente-2", nome: "Marina", pontos: 100, posicao: 1, fotoUrl: null }],
    } as never);

    render(await DesafiosClientePage());

    expect(screen.getByText(/o desafio terminou/i)).toBeInTheDocument();
    expect(screen.getByText("Marina")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continuar/i })).toBeInTheDocument();
  });

  it("mostra a foto ou as iniciais de cada linha do ranking final", async () => {
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue(null);
    vi.mocked(obterFluxoEncerramento).mockResolvedValue({
      desafio: { id: "d1", titulo: "Glow Up" },
      clienteId: "cliente-1",
      avisoVisto: true,
      reflexaoMudou: null,
      reflexaoOrgulho: null,
      reflexaoContinuar: null,
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
      rankingGeral: [
        {
          clienteId: "cliente-2",
          nome: "Marina",
          pontos: 100,
          posicao: 1,
          fotoUrl: "https://exemplo/marina.jpg",
        },
        { clienteId: "cliente-3", nome: "Bia", pontos: 90, posicao: 2, fotoUrl: null },
      ],
    } as never);

    render(await DesafiosClientePage());

    expect(screen.getByAltText("Foto de perfil de Marina")).toHaveAttribute(
      "src",
      "https://exemplo/marina.jpg",
    );
    expect(screen.getByText("B")).toBeInTheDocument();
  });

  it("no ranking final, empate divide a posição (1º, 1º, 3º)", async () => {
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue(null);
    vi.mocked(obterFluxoEncerramento).mockResolvedValue({
      desafio: { id: "d1", titulo: "Glow Up" },
      clienteId: "cliente-1",
      avisoVisto: true,
      reflexaoMudou: null,
      reflexaoOrgulho: null,
      reflexaoContinuar: null,
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
      rankingGeral: [
        { clienteId: "cliente-2", nome: "Marina", pontos: 100, posicao: 1, fotoUrl: null },
        { clienteId: "cliente-3", nome: "Bia", pontos: 100, posicao: 1, fotoUrl: null },
        { clienteId: "cliente-1", nome: "Você", pontos: 90, posicao: 3, fotoUrl: null },
      ],
    } as never);

    render(await DesafiosClientePage());

    const secao = screen.getByLabelText("Ranking final");
    const posicoes = within(secao)
      .getAllByRole("listitem")
      .map((linha) => linha.textContent?.match(/^(\d+)º/)?.[1]);
    expect(posicoes).toEqual(["1", "1", "3"]);
  });

  it("não mostra o aviso quando já foi visto, mas mostra fotos e reflexão salvas", async () => {
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue(null);
    vi.mocked(obterFluxoEncerramento).mockResolvedValue({
      desafio: { id: "d1", titulo: "Glow Up" },
      clienteId: "cliente-1",
      avisoVisto: true,
      reflexaoMudou: "Minha disciplina",
      reflexaoOrgulho: null,
      reflexaoContinuar: null,
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
      rankingGeral: [],
    } as never);

    render(await DesafiosClientePage());

    expect(screen.queryByText(/o desafio terminou/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole("form", { name: /salvar reflexão final/i }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue("Minha disciplina")).toBeInTheDocument();
  });

  it("GESTORA/ADMIN veem o desafio ativo em modo leitura, sem botão de marcar item nem participar", async () => {
    mockAuth.mockResolvedValue({ user: { papeis: ["GESTORA"] } });
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue({
      desafio: {
        id: "d1",
        titulo: "Glow Up",
        fraseMotivacional: "Você é capaz",
        categorias: [
          {
            id: "c1",
            nome: "Pele",
            cor: "#f5c",
            itens: [{ id: "i1", descricao: "Hidratar", pontos: 5 }],
          },
        ],
        desafiosSurpresa: [
          {
            id: "s1",
            titulo: "Desafio bônus",
            descricao: "Poste uma foto",
            pontos: 10,
            exigeComprovacao: false,
            participacoes: [],
          },
        ],
      },
      itensMarcadosHoje: new Map(),
      rankingSemanal: [{ clienteId: "cliente-1", nome: "Marina", pontos: 8, posicao: 1, fotoUrl: null }],
      rankingGeral: [{ clienteId: "cliente-1", nome: "Marina", pontos: 20, posicao: 1, fotoUrl: null }],
      clienteId: "gestora-1",
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
    } as never);

    render(await DesafiosClientePage());

    expect(screen.getByText("Glow Up")).toBeInTheDocument();
    expect(screen.getByText("Hidratar")).toBeInTheDocument();
    expect(screen.getByText("Marina")).toBeInTheDocument();
    expect(screen.getByText("Desafio bônus")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^marcar$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /participar de desafio bônus/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: /minhas fotos do desafio/i }),
    ).not.toBeInTheDocument();
  });

  it("GESTORA/ADMIN veem só o ranking final no encerramento, sem aviso, reflexão ou download", async () => {
    mockAuth.mockResolvedValue({ user: { papeis: ["ADMIN"] } });
    vi.mocked(obterDesafioAtivoParaCliente).mockResolvedValue(null);
    vi.mocked(obterFluxoEncerramento).mockResolvedValue({
      desafio: { id: "d1", titulo: "Glow Up" },
      clienteId: "admin-1",
      avisoVisto: false,
      reflexaoMudou: null,
      reflexaoOrgulho: null,
      reflexaoContinuar: null,
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
      rankingGeral: [{ clienteId: "cliente-2", nome: "Marina", pontos: 100, posicao: 1, fotoUrl: null }],
    } as never);

    render(await DesafiosClientePage());

    expect(screen.getByText("Marina")).toBeInTheDocument();
    expect(screen.queryByText(/o desafio terminou/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /salvar reflexão final/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /baixar minha imagem/i }),
    ).not.toBeInTheDocument();
  });
});

describe("DesafiosClientePage — desafios anteriores", () => {
  beforeEach(() => {
    mockAuth.mockReset().mockResolvedValue({ user: { papeis: ["CLIENTE"] } });
    vi.mocked(obterDesafioAtivoParaCliente).mockReset().mockResolvedValue(null);
    vi.mocked(obterFluxoEncerramento).mockReset().mockResolvedValue(null);
    vi.mocked(listarDesafiosAnteriores).mockReset().mockResolvedValue([]);
    vi.mocked(contarDesafiosAnteriores).mockReset().mockResolvedValue(0);
  });

  it("mostra o pódio com link pro perfil, a própria cliente como Você e a posição dela", async () => {
    vi.mocked(listarDesafiosAnteriores).mockResolvedValue([
      {
        id: "d1",
        titulo: "Corpo dos sonhos",
        dataInicio: new Date(2026, 8, 1),
        dataFim: new Date(2026, 8, 30),
        participantes: 6,
        minhaPosicao: { posicao: 2, pontos: 20 },
        podio: [
          { clienteId: "c1", nome: "Juliana", fotoUrl: null, posicao: 1, pontos: 30, voce: false },
          { clienteId: "eu", nome: "Ana", fotoUrl: null, posicao: 2, pontos: 20, voce: true },
        ],
      },
    ]);

    render(await DesafiosClientePage());

    const secao = screen.getByRole("region", { name: /desafios anteriores/i });
    expect(within(secao).getByRole("link", { name: "Juliana" })).toHaveAttribute(
      "href",
      "/perfil/c1",
    );
    expect(within(secao).getByText("Você")).toBeInTheDocument();
    expect(within(secao).getByText(/você ficou em 2º de 6/i)).toBeInTheDocument();
  });

  it("não mostra a seção quando não há histórico", async () => {
    render(await DesafiosClientePage());

    expect(screen.queryByRole("region", { name: /desafios anteriores/i })).not.toBeInTheDocument();
  });

  it("no fluxo de encerramento, tira do histórico o desafio que já está na tela", async () => {
    mockAuth.mockResolvedValue({ user: { papeis: ["GESTORA"] } });
    vi.mocked(obterFluxoEncerramento).mockResolvedValue({
      desafio: { id: "d9", titulo: "Atual" },
      clienteId: "g1",
      avisoVisto: true,
      reflexaoMudou: null,
      reflexaoOrgulho: null,
      reflexaoContinuar: null,
      fotoAntesUrl: null,
      fotoDepoisUrl: null,
      rankingGeral: [],
    } as never);

    render(await DesafiosClientePage());

    expect(listarDesafiosAnteriores).toHaveBeenCalledWith("d9", { limite: 1 });
    expect(contarDesafiosAnteriores).toHaveBeenCalledWith("d9");
  });
});

describe("DesafiosClientePage — só o último anterior + link pra todos", () => {
  const ultimo = {
    id: "d1",
    titulo: "Corpo dos sonhos",
    dataInicio: new Date(2026, 8, 1),
    dataFim: new Date(2026, 8, 30),
    participantes: 1,
    minhaPosicao: null,
    podio: [{ clienteId: "c1", nome: "Juliana", fotoUrl: null, posicao: 1, pontos: 30, voce: false }],
  };

  beforeEach(() => {
    mockAuth.mockReset().mockResolvedValue({ user: { papeis: ["CLIENTE"] } });
    vi.mocked(obterDesafioAtivoParaCliente).mockReset().mockResolvedValue(null);
    vi.mocked(obterFluxoEncerramento).mockReset().mockResolvedValue(null);
    vi.mocked(listarDesafiosAnteriores).mockReset().mockResolvedValue([ultimo]);
    vi.mocked(contarDesafiosAnteriores).mockReset().mockResolvedValue(0);
  });

  it("busca só o último e mostra o link quando há mais de um", async () => {
    vi.mocked(contarDesafiosAnteriores).mockResolvedValue(3);

    render(await DesafiosClientePage());

    expect(listarDesafiosAnteriores).toHaveBeenCalledWith(undefined, { limite: 1 });
    expect(
      screen.getByRole("link", { name: /ver todos os desafios anteriores/i }),
    ).toHaveAttribute("href", "/cliente/desafios/anteriores");
  });

  it("não mostra o link quando só existe um desafio anterior", async () => {
    vi.mocked(contarDesafiosAnteriores).mockResolvedValue(1);

    render(await DesafiosClientePage());

    expect(
      screen.queryByRole("link", { name: /ver todos os desafios anteriores/i }),
    ).not.toBeInTheDocument();
  });
});
