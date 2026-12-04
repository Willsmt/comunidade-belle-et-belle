// @vitest-environment jsdom
vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererAcessoPainelOuRedirecionar: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import AprovacoesPage from "./page";
import {
  contarCadastrosSemTermo,
  listarPendentes,
  listarComprovacoesPendentes,
} from "./queries";
import { aprovarConta, rejeitarConta, aprovarMarcacaoItem, rejeitarMarcacaoItem } from "./actions";
import { aprovarParticipacao, rejeitarParticipacao } from "../desafios/[desafioId]/actions";
import { confirmarDialogo } from "@/test-utils/dialogo-confirmacao";

vi.mock("./queries", () => ({
  contarCadastrosSemTermo: vi.fn(),
  listarPendentes: vi.fn(),
  listarComprovacoesPendentes: vi.fn(),
}));

vi.mock("./actions", () => ({
  aprovarConta: vi.fn(),
  rejeitarConta: vi.fn(),
  aprovarMarcacaoItem: vi.fn(),
  rejeitarMarcacaoItem: vi.fn(),
}));

vi.mock("../desafios/[desafioId]/actions", () => ({
  aprovarParticipacao: vi.fn(),
  rejeitarParticipacao: vi.fn(),
}));

const SEM_PENDENCIAS = { itens: [], participacoesSurpresa: [] };

describe("AprovacoesPage", () => {
  beforeEach(() => {
    vi.mocked(listarPendentes).mockReset();
    vi.mocked(contarCadastrosSemTermo).mockReset().mockResolvedValue(0);
    vi.mocked(listarComprovacoesPendentes).mockReset();
    vi.mocked(listarComprovacoesPendentes).mockResolvedValue(SEM_PENDENCIAS as never);
    vi.mocked(aprovarConta).mockReset();
    vi.mocked(rejeitarConta).mockReset();
    vi.mocked(aprovarMarcacaoItem).mockReset();
    vi.mocked(rejeitarMarcacaoItem).mockReset();
    vi.mocked(aprovarParticipacao).mockReset();
    vi.mocked(rejeitarParticipacao).mockReset();
  });

  it("mostra a mensagem de vazio quando não há nenhuma pendência (contas, itens ou surpresa)", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);

    render(await AprovacoesPage());

    expect(screen.getByText(/nenhum pedido pendente/i)).toBeInTheDocument();
  });

  it("aprova a conta ao clicar em Aprovar", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([
      { id: "user-1", name: "Fulana", email: "fulana@x.com" } as never,
    ]);
    vi.mocked(aprovarConta).mockResolvedValue(undefined);

    render(await AprovacoesPage());

    fireEvent.click(screen.getByRole("button", { name: /aprovar/i }));

    await waitFor(() => expect(aprovarConta).toHaveBeenCalledWith("user-1"));
  });

  it("mostra a mensagem de erro original quando aprovar falha", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([
      { id: "user-1", name: "Fulana", email: "fulana@x.com" } as never,
    ]);
    vi.mocked(aprovarConta).mockRejectedValue(new Error("Acesso negado"));

    render(await AprovacoesPage());

    fireEvent.click(screen.getByRole("button", { name: /aprovar/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Acesso negado"),
    );
  });

  it("pede confirmação e rejeita a conta ao clicar em Rejeitar", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([
      { id: "user-1", name: "Fulana", email: "fulana@x.com" } as never,
    ]);
    vi.mocked(rejeitarConta).mockResolvedValue(undefined);

    render(await AprovacoesPage());

    fireEvent.click(screen.getByRole("button", { name: /rejeitar/i }));

    await confirmarDialogo();
    await waitFor(() => expect(rejeitarConta).toHaveBeenCalledWith("user-1"));
  });

  it("renderiza comprovações de item e participações de desafio surpresa pendentes juntas", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);
    vi.mocked(listarComprovacoesPendentes).mockResolvedValue({
      itens: [
        {
          id: "m1",
          fotoUrl: "https://url-item.exemplo",
          item: {
            descricao: "Ida à academia",
            pontos: 10,
            categoria: { desafio: { titulo: "Glow Up", ativo: true } },
          },
          cliente: { id: "cliente-1", name: "Cliente 1", email: "c1@x.com" },
        },
      ],
      participacoesSurpresa: [
        {
          id: "p1",
          fotoUrl: "https://url-surpresa.exemplo",
          desafioSurpresa: { titulo: "Corrida 5km", pontos: 50, desafio: { ativo: true } },
          cliente: { id: "cliente-2", name: "Cliente 2", email: "c2@x.com" },
        },
      ],
    } as never);

    render(await AprovacoesPage());

    expect(screen.getByText("Cliente 1")).toBeInTheDocument();
    expect(screen.getByText(/ida à academia/i)).toBeInTheDocument();
    expect(screen.getByText("Cliente 2")).toBeInTheDocument();
    expect(screen.getByText(/corrida 5km/i)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^aprovar$/i })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^rejeitar$/i })).toHaveLength(2);
  });

  it("aprova a comprovação de item ao clicar em Aprovar na seção de itens", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);
    vi.mocked(listarComprovacoesPendentes).mockResolvedValue({
      itens: [
        {
          id: "m1",
          fotoUrl: null,
          item: {
            descricao: "Ida à academia",
            pontos: 10,
            categoria: { desafio: { titulo: "Glow Up", ativo: true } },
          },
          cliente: { id: "cliente-1", name: "Cliente 1", email: "c1@x.com" },
        },
      ],
      participacoesSurpresa: [],
    } as never);
    vi.mocked(aprovarMarcacaoItem).mockResolvedValue(undefined);

    render(await AprovacoesPage());

    fireEvent.click(screen.getByRole("button", { name: /^aprovar$/i }));

    await waitFor(() => expect(aprovarMarcacaoItem).toHaveBeenCalledWith("m1"));
  });

  it("rejeita a comprovação de item ao clicar em Rejeitar na seção de itens", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);
    vi.mocked(listarComprovacoesPendentes).mockResolvedValue({
      itens: [
        {
          id: "m1",
          fotoUrl: null,
          item: {
            descricao: "Ida à academia",
            pontos: 10,
            categoria: { desafio: { titulo: "Glow Up", ativo: true } },
          },
          cliente: { id: "cliente-1", name: "Cliente 1", email: "c1@x.com" },
        },
      ],
      participacoesSurpresa: [],
    } as never);
    vi.mocked(rejeitarMarcacaoItem).mockResolvedValue(undefined);

    render(await AprovacoesPage());

    fireEvent.click(screen.getByRole("button", { name: /^rejeitar$/i }));

    await confirmarDialogo();
    await waitFor(() => expect(rejeitarMarcacaoItem).toHaveBeenCalledWith("m1"));
  });

  it("aprova/rejeita a participação de desafio surpresa a partir desta tela", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);
    vi.mocked(listarComprovacoesPendentes).mockResolvedValue({
      itens: [],
      participacoesSurpresa: [
        {
          id: "p1",
          fotoUrl: null,
          desafioSurpresa: { titulo: "Corrida 5km", pontos: 50, desafio: { ativo: true } },
          cliente: { id: "cliente-2", name: "Cliente 2", email: "c2@x.com" },
        },
      ],
    } as never);
    vi.mocked(aprovarParticipacao).mockResolvedValue(undefined);

    render(await AprovacoesPage());

    fireEvent.click(screen.getByRole("button", { name: /^aprovar$/i }));

    await waitFor(() => expect(aprovarParticipacao).toHaveBeenCalledWith("p1"));
  });

  it("mostra só a contagem de cadastros sem termo aceito, sem dados pessoais nem botão de aprovar", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);
    vi.mocked(contarCadastrosSemTermo).mockResolvedValue(2);

    render(await AprovacoesPage());

    const secao = screen.getByRole("region", { name: /cadastros sem termo aceito/i });
    expect(secao).toHaveTextContent("2 cadastros ainda não aceitaram o termo.");
    expect(within(secao).queryByRole("button")).not.toBeInTheDocument();
    expect(within(secao).queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(/nenhum pedido pendente/i)).toBeInTheDocument();
  });

  it("usa o singular com 1 cadastro e mostra a contagem junto da fila de contas", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([
      { id: "user-1", name: "Fulana", email: "fulana@x.com" } as never,
    ]);
    vi.mocked(contarCadastrosSemTermo).mockResolvedValue(1);

    render(await AprovacoesPage());

    expect(screen.getByText("Fulana")).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: /cadastros sem termo aceito/i }),
    ).toHaveTextContent("1 cadastro ainda não aceitou o termo.");
  });

  it("não mostra a seção quando todo cadastro pendente já aceitou o termo", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);

    render(await AprovacoesPage());

    expect(
      screen.queryByRole("region", { name: /cadastros sem termo aceito/i }),
    ).not.toBeInTheDocument();
  });

  it("comprovação de desafio encerrado: badge, sem Aprovar e com Descartar", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);
    vi.mocked(listarComprovacoesPendentes).mockResolvedValue({
      itens: [
        {
          id: "m1",
          cliente: { id: "c1", name: "Ana", email: "ana@x.com" },
          item: {
            descricao: "Ida à academia",
            pontos: 10,
            categoria: { desafio: { titulo: "Glow Up", ativo: false } },
          },
          fotoUrl: null,
        },
      ],
      participacoesSurpresa: [
        {
          id: "p1",
          cliente: { id: "c2", name: "Bia", email: "bia@x.com" },
          desafioSurpresa: { titulo: "Corrida 5km", pontos: 50, desafio: { ativo: false } },
          fotoUrl: null,
        },
      ],
    } as never);
    vi.mocked(rejeitarMarcacaoItem).mockResolvedValue(undefined);
    vi.mocked(rejeitarParticipacao).mockResolvedValue(undefined);

    render(await AprovacoesPage());

    expect(screen.getAllByText("Desafio encerrado")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /aprovar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /rejeitar/i })).not.toBeInTheDocument();

    const [descartarItem, descartarSurpresa] = screen.getAllByRole("button", { name: "Descartar" });
    fireEvent.click(descartarItem);
    await confirmarDialogo(/O desafio já foi encerrado/);
    await waitFor(() => expect(rejeitarMarcacaoItem).toHaveBeenCalledWith("m1"));

    fireEvent.click(descartarSurpresa);
    await confirmarDialogo(/a cliente não é avisada/);
    await waitFor(() => expect(rejeitarParticipacao).toHaveBeenCalledWith("p1"));
  });

  it("comprovação de desafio ativo continua com Aprovar e Rejeitar, sem badge", async () => {
    vi.mocked(listarPendentes).mockResolvedValue([]);
    vi.mocked(listarComprovacoesPendentes).mockResolvedValue({
      itens: [
        {
          id: "m1",
          cliente: { id: "c1", name: "Ana", email: "ana@x.com" },
          item: {
            descricao: "Ida à academia",
            pontos: 10,
            categoria: { desafio: { titulo: "Glow Up", ativo: true } },
          },
          fotoUrl: null,
        },
      ],
      participacoesSurpresa: [],
    } as never);

    render(await AprovacoesPage());

    expect(screen.queryByText("Desafio encerrado")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /aprovar/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rejeitar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Descartar" })).not.toBeInTheDocument();
  });

  it.each([
    [null, null, true],
    ["comprovantes-surpresa/c2/a.webp", "https://r2/comprovante", false],
  ])(
    "participação de surpresa (fotoChave=%s): aviso de sem foto só quando não há foto, sempre com Aprovar e Rejeitar",
    async (fotoChave, fotoUrl, mostraAviso) => {
      vi.mocked(listarPendentes).mockResolvedValue([]);
      vi.mocked(listarComprovacoesPendentes).mockResolvedValue({
        itens: [],
        participacoesSurpresa: [
          {
            id: "p1",
            cliente: { id: "c2", name: "Bia", email: "bia@x.com" },
            desafioSurpresa: { titulo: "Beber água", pontos: 15, desafio: { ativo: true } },
            fotoChave,
            fotoUrl,
          },
        ],
      } as never);

      render(await AprovacoesPage());

      const aviso = screen.queryByText("Sem foto — participação declarada pela cliente");
      if (mostraAviso) {
        expect(aviso).toBeInTheDocument();
        expect(screen.queryByAltText("Comprovação enviada pela cliente")).not.toBeInTheDocument();
      } else {
        expect(aviso).not.toBeInTheDocument();
        expect(screen.getByAltText("Comprovação enviada pela cliente")).toBeInTheDocument();
      }
      expect(screen.getByRole("button", { name: /aprovar/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Rejeitar" })).toBeInTheDocument();
    },
  );
});
