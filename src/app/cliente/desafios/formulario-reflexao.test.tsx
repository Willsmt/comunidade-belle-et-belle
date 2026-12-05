// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FormularioReflexao } from "./formulario-reflexao";

vi.mock("./actions", () => ({ salvarReflexao: vi.fn() }));

const MENSAGEM_LIMITE = /passou do limite de 280 caracteres/;

describe("FormularioReflexao", () => {
  it("limita cada resposta a 280 caracteres e mostra o contador", () => {
    render(
      <FormularioReflexao reflexaoMudou="Tudo" reflexaoOrgulho={null} reflexaoContinuar={null} />,
    );

    const campo = screen.getByLabelText("O que mais mudou em mim nesses 30 dias?");
    expect(campo).toHaveAttribute("maxLength", "280");
    expect(campo).toHaveAccessibleDescription("4/280");
    expect(screen.getAllByText("0/280")).toHaveLength(2);
    expect(screen.queryByText(MENSAGEM_LIMITE)).not.toBeInTheDocument();
  });

  it("atualiza o contador ao digitar", () => {
    render(
      <FormularioReflexao reflexaoMudou={null} reflexaoOrgulho={null} reflexaoContinuar={null} />,
    );

    const campo = screen.getByLabelText("Do que mais me orgulho?");
    fireEvent.change(campo, { target: { value: "a".repeat(142) } });

    expect(campo).toHaveAccessibleDescription("142/280");
  });

  it("reflexão antiga acima do limite aparece inteira, com contador em vermelho e explicação", () => {
    const antiga = "a".repeat(300);
    render(
      <FormularioReflexao
        reflexaoMudou={null}
        reflexaoOrgulho={null}
        reflexaoContinuar={antiga}
      />,
    );

    const campo = screen.getByLabelText("O que vou continuar fazendo?");
    expect(campo).toHaveValue(antiga);
    expect(campo).toHaveAttribute("aria-invalid", "true");
    const descricao = document.getElementById("reflexaoContinuar-contador");
    expect(descricao).toHaveClass("text-destructive");
    expect(descricao).toHaveTextContent("300/280");
    expect(descricao).toHaveTextContent(MENSAGEM_LIMITE);
    expect(descricao).toHaveTextContent(/para salvar de novo é preciso encurtar/);

    fireEvent.change(campo, { target: { value: "a".repeat(280) } });

    expect(campo).not.toHaveAttribute("aria-invalid");
    expect(descricao).not.toHaveClass("text-destructive");
    expect(screen.queryByText(MENSAGEM_LIMITE)).not.toBeInTheDocument();
  });
});
