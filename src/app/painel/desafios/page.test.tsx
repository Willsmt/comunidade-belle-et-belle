// @vitest-environment jsdom
vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererAcessoPainelOuRedirecionar: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { cancelarDialogo } from "@/test-utils/dialogo-confirmacao";
import DesafiosPage from "./page";
import { listarDesafios } from "./queries";
import { listarEmblemas } from "./emblemas/queries";
import { criarDesafio, reabrirDesafio } from "./actions";

vi.mock("./queries", () => ({
  listarDesafios: vi.fn(),
}));

vi.mock("./emblemas/queries", () => ({
  listarEmblemas: vi.fn(),
}));

vi.mock("./actions", () => ({
  criarDesafio: vi.fn(),
  encerrarDesafio: vi.fn(),
  reabrirDesafio: vi.fn(),
}));

describe("DesafiosPage", () => {
  beforeEach(() => {
    vi.mocked(listarEmblemas).mockResolvedValue([]);
  });

  it("renderiza o formulário de criação e a mensagem de lista vazia", async () => {
    vi.mocked(listarDesafios).mockResolvedValue([]);

    render(await DesafiosPage());

    expect(
      screen.getByRole("form", { name: /criar desafio/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/nenhum desafio criado ainda/i)).toBeInTheDocument();
  });

  it("lista o catálogo de emblemas nos seletores de ranking do formulário", async () => {
    vi.mocked(listarDesafios).mockResolvedValue([]);
    vi.mocked(listarEmblemas).mockResolvedValue([
      { id: "e1", nome: "Disciplina" },
    ] as never);

    render(await DesafiosPage());

    expect(screen.getAllByRole("option", { name: "Disciplina" })).toHaveLength(2);
  });

  it("mostra desafio ativo com botão de encerrar", async () => {
    vi.mocked(listarDesafios).mockResolvedValue([
      {
        id: "d1",
        titulo: "Glow Up",
        ativo: true,
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        _count: { categorias: 0 },
      },
    ] as never);

    render(await DesafiosPage());

    expect(screen.getByText("Ativo")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /encerrar/i }),
    ).toBeInTheDocument();
  });

  it("mostra desafio encerrado com botão de reabrir", async () => {
    vi.mocked(listarDesafios).mockResolvedValue([
      {
        id: "d1",
        titulo: "Glow Up",
        ativo: false,
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        _count: { categorias: 0 },
      },
    ] as never);

    render(await DesafiosPage());

    expect(screen.getByText("Encerrado")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /reabrir/i }),
    ).toBeInTheDocument();
  });

  it("mostra a mensagem de erro original quando criar desafio falha", async () => {
    vi.mocked(listarDesafios).mockResolvedValue([]);
    vi.mocked(criarDesafio).mockRejectedValue(
      new Error("Já existe um desafio ativo (Glow Up). Encerre-o antes de criar um novo."),
    );

    render(await DesafiosPage());

    fireEvent.submit(screen.getByRole("form", { name: /criar desafio/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Já existe um desafio ativo (Glow Up)",
      ),
    );
  });

  it("mostra a mensagem de erro original quando reabrir falha", async () => {
    vi.mocked(listarDesafios).mockResolvedValue([
      {
        id: "d1",
        titulo: "Glow Up",
        ativo: false,
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        _count: { categorias: 0 },
      },
    ] as never);
    vi.mocked(reabrirDesafio).mockRejectedValue(new Error("Acesso negado"));

    render(await DesafiosPage());

    fireEvent.click(screen.getByRole("button", { name: /reabrir/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Acesso negado"),
    );
  });

  it.each([
    [0, /^Encerrar o desafio "Glow Up"\? Ele deixa de ser a edição ativa\.$/],
    [1, /Há 1 comprovação pendente neste desafio; depois de encerrar, só reabrindo o desafio para aprovar\./],
    [3, /Há 3 comprovações pendentes neste desafio; depois de encerrar, só reabrindo o desafio para aprovar\./],
  ])("a confirmação do Encerrar mostra %i comprovação(ões) pendente(s)", async (pendentes, mensagem) => {
    vi.mocked(listarDesafios).mockResolvedValue([
      {
        id: "d1",
        titulo: "Glow Up",
        ativo: true,
        dataInicio: new Date("2026-09-01"),
        dataFim: new Date("2026-09-30"),
        _count: { categorias: 0 },
        comprovacoesPendentes: pendentes,
      },
    ] as never);

    render(await DesafiosPage());
    fireEvent.click(screen.getByRole("button", { name: /encerrar/i }));

    await cancelarDialogo(mensagem);
  });
});
