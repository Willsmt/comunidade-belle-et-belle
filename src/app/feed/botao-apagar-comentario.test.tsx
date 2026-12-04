// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { cancelarDialogo, confirmarDialogo } from "@/test-utils/dialogo-confirmacao";

vi.mock("./actions", () => ({
  apagarComentario: vi.fn(),
}));

import { BotaoApagarComentario } from "./botao-apagar-comentario";
import { apagarComentario } from "./actions";

describe("BotaoApagarComentario", () => {
  beforeEach(() => {
    vi.mocked(apagarComentario).mockReset().mockResolvedValue(undefined);
  });

  it("cancelar a confirmação não apaga o comentário", async () => {
    render(<BotaoApagarComentario comentarioId="c1" />);

    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await cancelarDialogo("Apagar esse comentário? Essa ação não pode ser desfeita.");

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(apagarComentario).not.toHaveBeenCalled();
  });

  it("confirmar apaga o comentário com o id", async () => {
    render(<BotaoApagarComentario comentarioId="c1" />);

    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await confirmarDialogo();

    await waitFor(() => expect(apagarComentario).toHaveBeenCalledTimes(1));
    const formData = vi.mocked(apagarComentario).mock.calls[0][0] as FormData;
    expect(formData.get("comentarioId")).toBe("c1");
  });
});
