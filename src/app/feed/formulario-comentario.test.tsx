// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockComentar } = vi.hoisted(() => ({ mockComentar: vi.fn() }));
vi.mock("./actions", () => ({ comentar: mockComentar }));

import { FormularioComentario } from "./formulario-comentario";

beforeEach(() => {
  mockComentar.mockReset();
});

function enviar(texto: string) {
  const campo = screen.getByRole("textbox", { name: "Comentar" }) as HTMLInputElement;
  fireEvent.change(campo, { target: { value: texto } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
  return campo;
}

describe("FormularioComentario", () => {
  it("envia o comentário e limpa o campo quando dá certo", async () => {
    mockComentar.mockResolvedValue(undefined);
    render(<FormularioComentario postId="p1" />);

    const campo = enviar("Que lindo!");

    await waitFor(() => expect(mockComentar).toHaveBeenCalledTimes(1));
    const formData = mockComentar.mock.calls[0][0] as FormData;
    expect(formData.get("postId")).toBe("p1");
    expect(formData.get("texto")).toBe("Que lindo!");
    await waitFor(() => expect(campo.value).toBe(""));
  });

  it("mantém o texto e mostra o erro quando falha", async () => {
    mockComentar.mockRejectedValue(new Error("Escreva um comentário"));
    render(<FormularioComentario postId="p1" />);

    const campo = enviar("rascunho");

    expect(await screen.findByRole("alert")).toHaveTextContent("Escreva um comentário");
    expect(campo.value).toBe("rascunho");
  });
});
