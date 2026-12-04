// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("./actions", () => ({
  alternarVisibilidadeFoto: vi.fn(),
  excluirFoto: vi.fn(),
}));

import { cancelarDialogo, confirmarDialogo } from "@/test-utils/dialogo-confirmacao";
import { ItemFoto } from "./item-foto";
import { alternarVisibilidadeFoto, excluirFoto } from "./actions";

function renderizar(publica: boolean, totalPosts: number) {
  render(
    <ul>
      <ItemFoto
        fotoId="foto-1"
        urlAssinada="https://exemplo/foto-1"
        data="01/02/2026"
        publica={publica}
        totalPosts={totalPosts}
      />
    </ul>,
  );
}

describe("ItemFoto", () => {
  beforeEach(() => {
    vi.mocked(alternarVisibilidadeFoto).mockReset().mockResolvedValue(undefined);
    vi.mocked(excluirFoto).mockReset().mockResolvedValue(undefined);
    vi.restoreAllMocks();
  });

  describe("tornar privada", () => {
    it("sem posts: não pede confirmação", async () => {
      renderizar(true, 0);

      fireEvent.click(screen.getByRole("button", { name: "Tornar privada" }));

      await waitFor(() => expect(alternarVisibilidadeFoto).toHaveBeenCalledTimes(1));
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    it("com 1 post: confirmação no singular", async () => {
      renderizar(true, 1);

      fireEvent.click(screen.getByRole("button", { name: "Tornar privada" }));

      await confirmarDialogo(
        "Esta foto está em 1 post no feed. Ao torná-la privada, esse post será apagado. Deseja continuar?",
      );
      await waitFor(() => expect(alternarVisibilidadeFoto).toHaveBeenCalledTimes(1));
    });

    it("com N posts: confirmação no plural", async () => {
      renderizar(true, 3);

      fireEvent.click(screen.getByRole("button", { name: "Tornar privada" }));

      await confirmarDialogo(
        "Esta foto está em 3 posts no feed. Ao torná-la privada, esses posts serão apagados. Deseja continuar?",
      );
    });

    it("cancelar a confirmação não chama a action", async () => {
      renderizar(true, 2);

      fireEvent.click(screen.getByRole("button", { name: "Tornar privada" }));
      await cancelarDialogo();

      expect(alternarVisibilidadeFoto).not.toHaveBeenCalled();
    });
  });

  it("tornar pública nunca pede confirmação", async () => {
    renderizar(false, 0);

    fireEvent.click(screen.getByRole("button", { name: "Tornar pública" }));

    await waitFor(() => expect(alternarVisibilidadeFoto).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  describe("excluir", () => {
    it("sem posts: mantém a confirmação atual", async () => {
      renderizar(true, 0);

      fireEvent.click(screen.getByRole("button", { name: "Excluir" }));

      await confirmarDialogo(
        "Excluir essa foto de evolução? Essa ação não pode ser desfeita.",
      );
    });

    it("com 1 post: confirmação no singular", async () => {
      renderizar(true, 1);

      fireEvent.click(screen.getByRole("button", { name: "Excluir" }));

      await confirmarDialogo(
        "Esta foto está em 1 post no feed, que também será apagado. Deseja excluir?",
      );
    });

    it("com N posts: confirmação no plural", async () => {
      renderizar(true, 2);

      fireEvent.click(screen.getByRole("button", { name: "Excluir" }));

      await confirmarDialogo(
        "Esta foto está em 2 posts no feed, que também serão apagados. Deseja excluir?",
      );
    });
  });
});
