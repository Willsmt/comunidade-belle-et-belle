// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { RankingToggle } from "./ranking-toggle";

const rankingSemanal = [
  { clienteId: "c2", nome: "Marina", pontos: 10, posicao: 1, fotoUrl: "https://exemplo/marina.jpg" },
  { clienteId: "c1", nome: "Você", pontos: 8, posicao: 2, fotoUrl: null },
];
const rankingGeral = [
  { clienteId: "c2", nome: "Marina", pontos: 100, posicao: 1, fotoUrl: null },
  { clienteId: "c1", nome: "Você", pontos: 90, posicao: 2, fotoUrl: null },
];

describe("RankingToggle", () => {
  it("mostra o ranking semanal por padrão, com 'Você' na linha do cliente logado", () => {
    render(
      <RankingToggle rankingSemanal={rankingSemanal} rankingGeral={rankingGeral} clienteId="c1" />,
    );

    expect(screen.getByText("Você")).toBeInTheDocument();
    expect(screen.getByText("8 pts")).toBeInTheDocument();
    expect(screen.queryByText("100 pts")).not.toBeInTheDocument();
  });

  it("troca pro ranking geral ao clicar no botão", () => {
    render(
      <RankingToggle rankingSemanal={rankingSemanal} rankingGeral={rankingGeral} clienteId="c1" />,
    );

    fireEvent.click(screen.getByRole("button", { name: /ranking geral/i }));

    expect(screen.getByText("100 pts")).toBeInTheDocument();
    expect(screen.queryByText("8 pts")).not.toBeInTheDocument();
  });

  it("mostra mensagem quando o ranking está vazio", () => {
    render(<RankingToggle rankingSemanal={[]} rankingGeral={[]} clienteId="c1" />);

    expect(screen.getByText(/ninguém pontuou ainda/i)).toBeInTheDocument();
  });

  it("mostra a foto de quem tem fotoUrl e as iniciais de quem não tem", () => {
    render(
      <RankingToggle rankingSemanal={rankingSemanal} rankingGeral={rankingGeral} clienteId="c1" />,
    );

    expect(screen.getByAltText("Foto de perfil de Marina")).toHaveAttribute(
      "src",
      "https://exemplo/marina.jpg",
    );
    expect(screen.getByText("V")).toBeInTheDocument();
  });

  it("mostra a posição de competição recebida: empate divide a posição (1º, 1º, 3º)", () => {
    const empate = [
      { clienteId: "c2", nome: "Marina", pontos: 10, posicao: 1, fotoUrl: null },
      { clienteId: "c3", nome: "Bia", pontos: 10, posicao: 1, fotoUrl: null },
      { clienteId: "c1", nome: "Você", pontos: 5, posicao: 3, fotoUrl: null },
    ];
    render(<RankingToggle rankingSemanal={empate} rankingGeral={[]} clienteId="c1" />);

    const posicoes = screen
      .getAllByRole("listitem")
      .map((linha) => linha.textContent?.match(/^(\d+)º/)?.[1]);
    expect(posicoes).toEqual(["1", "1", "3"]);
  });
});
