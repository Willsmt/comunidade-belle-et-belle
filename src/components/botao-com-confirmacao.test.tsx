// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BotaoComConfirmacao } from "./botao-com-confirmacao";

describe("BotaoComConfirmacao", () => {
  const mockAction = vi.fn();
  let confirmSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mockAction.mockReset();
    confirmSpy = vi.spyOn(window, "confirm");
  });

  it("abre um alertdialog acessível com a mensagem, sem usar window.confirm", async () => {
    render(
      <BotaoComConfirmacao label="Rejeitar" mensagemConfirmacao="Tem certeza?" action={mockAction} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Rejeitar" }));

    const dialogo = await screen.findByRole("alertdialog");
    expect(dialogo).toHaveAccessibleName("Tem certeza?");
    expect(dialogo).toHaveAccessibleDescription("Tem certeza?");
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(mockAction).not.toHaveBeenCalled();
  });

  it("não chama a action se o usuário cancelar a confirmação", async () => {
    render(
      <BotaoComConfirmacao
        label="Rejeitar"
        mensagemConfirmacao="Rejeitar esta conta?"
        action={mockAction}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Rejeitar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(mockAction).not.toHaveBeenCalled();
  });

  it("chama a action se o usuário confirmar", async () => {
    mockAction.mockResolvedValue(undefined);
    render(
      <BotaoComConfirmacao
        label="Rejeitar"
        mensagemConfirmacao="Rejeitar esta conta?"
        action={mockAction}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Rejeitar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));

    await waitFor(() => expect(mockAction).toHaveBeenCalledTimes(1));
  });

  it("não abre a confirmação quando desabilitado", () => {
    render(
      <BotaoComConfirmacao
        label="Renovar pacote"
        mensagemConfirmacao="Renovar?"
        action={mockAction}
        disabled
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Renovar pacote" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("mostra a mensagem de erro da action em vez de falhar em silêncio", async () => {
    mockAction.mockRejectedValue(new Error("Você não pode deletar a própria conta."));
    render(
      <BotaoComConfirmacao label="Deletar" mensagemConfirmacao="Tem certeza?" action={mockAction} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Deletar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Você não pode deletar a própria conta.",
      ),
    );
  });
});
