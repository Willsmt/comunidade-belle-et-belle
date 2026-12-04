// @vitest-environment jsdom
vi.mock("@/lib/auth/requerer-acesso-painel", () => ({
  requererAcessoPainelOuRedirecionar: vi.fn(),
}));

import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ResultadoDesafioPage from "./page";
import { obterResultadoDesafio } from "./queries";

vi.mock("./queries", () => ({
  obterResultadoDesafio: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

const params = Promise.resolve({ desafioId: "d1" });

const base = {
  id: "d1",
  titulo: "Corpo dos sonhos",
  dataInicio: new Date(2026, 8, 1),
  dataFim: new Date(2026, 8, 30),
  ativo: false,
  resultados: [],
  conquistas: [],
  marcacoesValidadas: 0,
  participacoesSurpresaValidadas: 0,
};

describe("ResultadoDesafioPage", () => {
  it("chama notFound quando o desafio não existe", async () => {
    vi.mocked(obterResultadoDesafio).mockResolvedValue(null);

    await expect(ResultadoDesafioPage({ params })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("não mostra ranking parcial de desafio ainda ativo", async () => {
    vi.mocked(obterResultadoDesafio).mockResolvedValue({ ...base, ativo: true } as never);

    render(await ResultadoDesafioPage({ params }));

    expect(screen.getByText(/ainda está em andamento/i)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /classificação final/i })).not.toBeInTheDocument();
  });

  it("mostra resumo, classificação com empate e link pro perfil", async () => {
    vi.mocked(obterResultadoDesafio).mockResolvedValue({
      ...base,
      marcacoesValidadas: 42,
      participacoesSurpresaValidadas: 2,
      resultados: [
        { posicao: 1, pontos: 30, cliente: { id: "c1", name: "Juliana", email: "j@x.com" } },
        { posicao: 1, pontos: 30, cliente: { id: "c2", name: null, email: "b@x.com" } },
        { posicao: 3, pontos: 10, cliente: { id: "c3", name: "Carla", email: "c@x.com" } },
      ],
    } as never);

    render(await ResultadoDesafioPage({ params }));

    const resumo = (rotulo: string) => screen.getByText(rotulo).closest("li") as HTMLElement;
    expect(within(resumo("Participantes")).getByText("3")).toBeInTheDocument();
    expect(within(resumo("Marcações validadas")).getByText("42")).toBeInTheDocument();
    expect(within(resumo("Surpresas validadas")).getByText("2")).toBeInTheDocument();

    const itens = within(screen.getByRole("list", { name: /classificação final/i })).getAllByRole(
      "listitem",
    );
    expect(itens.map((li) => li.textContent)).toEqual([
      "1ºJuliana30 pts",
      "1ºb@x.com30 pts",
      "3ºCarla10 pts",
    ]);
    expect(screen.getByRole("link", { name: "Juliana" })).toHaveAttribute("href", "/perfil/c1");
  });

  it("lista os emblemas concedidos com o tipo", async () => {
    vi.mocked(obterResultadoDesafio).mockResolvedValue({
      ...base,
      conquistas: [
        {
          id: "q1",
          tipo: "RANKING_GERAL",
          detalhe: null,
          emblema: { nome: "Coroa" },
          cliente: { id: "c1", name: "Juliana", email: "j@x.com" },
        },
      ],
    } as never);

    render(await ResultadoDesafioPage({ params }));

    const lista = screen.getByRole("list", { name: /emblemas concedidos/i });
    expect(within(lista).getByText("Coroa")).toBeInTheDocument();
    expect(within(lista).getByText("Campeã geral")).toBeInTheDocument();
  });

  it("mostra estados vazios quando ninguém pontuou", async () => {
    vi.mocked(obterResultadoDesafio).mockResolvedValue(base as never);

    render(await ResultadoDesafioPage({ params }));

    expect(screen.getByText(/ninguém pontuou neste desafio/i)).toBeInTheDocument();
    expect(screen.getByText(/nenhum emblema concedido/i)).toBeInTheDocument();
  });

  it("o badge de bônus mostra a descrição da regra, ou só o tipo quando não há", async () => {
    vi.mocked(obterResultadoDesafio).mockResolvedValue({
      ...base,
      conquistas: [
        {
          id: "q1",
          tipo: "BONUS",
          detalhe: "Combo (Hidratar + Protetor)",
          emblema: { nome: "Estrela" },
          cliente: { id: "c1", name: "Juliana", email: "j@x.com" },
        },
        {
          id: "q2",
          tipo: "BONUS",
          detalhe: null,
          emblema: { nome: "Lua" },
          cliente: { id: "c2", name: "Bia", email: "b@x.com" },
        },
      ],
    } as never);

    render(await ResultadoDesafioPage({ params }));

    const lista = screen.getByRole("list", { name: /emblemas concedidos/i });
    expect(within(lista).getByText("Bônus · Combo (Hidratar + Protetor)")).toBeInTheDocument();
    expect(within(lista).getByText("Bônus")).toBeInTheDocument();
  });

  it("o badge do ranking semanal mostra a semana, ou só o tipo quando não há detalhe", async () => {
    vi.mocked(obterResultadoDesafio).mockResolvedValue({
      ...base,
      conquistas: [
        {
          id: "q1",
          tipo: "RANKING_SEMANAL",
          detalhe: "Semana 1",
          emblema: { nome: "Raio" },
          cliente: { id: "c1", name: "Juliana", email: "j@x.com" },
        },
        {
          id: "q2",
          tipo: "RANKING_SEMANAL",
          detalhe: null,
          emblema: { nome: "Sol" },
          cliente: { id: "c2", name: "Bia", email: "b@x.com" },
        },
      ],
    } as never);

    render(await ResultadoDesafioPage({ params }));

    const lista = screen.getByRole("list", { name: /emblemas concedidos/i });
    expect(within(lista).getByText("Ranking semanal · Semana 1")).toBeInTheDocument();
    expect(within(lista).getByText("Ranking semanal")).toBeInTheDocument();
  });
});
