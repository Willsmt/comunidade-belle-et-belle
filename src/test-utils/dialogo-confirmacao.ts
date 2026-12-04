import { expect } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";

// Helpers para o DialogoConfirmacao (AlertDialog que substituiu o window.confirm).
// Esperam o diálogo abrir, conferem a mensagem quando informada e clicam no botão.

async function abrirDialogo(mensagem?: string | RegExp) {
  const dialogo = await screen.findByRole("alertdialog");
  if (mensagem !== undefined) {
    expect(dialogo).toHaveAccessibleDescription(mensagem);
  }
  return dialogo;
}

export async function confirmarDialogo(mensagem?: string | RegExp) {
  const dialogo = await abrirDialogo(mensagem);
  fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar" }));
}

export async function cancelarDialogo(mensagem?: string | RegExp) {
  const dialogo = await abrirDialogo(mensagem);
  fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
}
