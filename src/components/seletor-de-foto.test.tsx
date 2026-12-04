// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SeletorDeFoto } from "./seletor-de-foto";

const foto = () => new File(["x"], "foto.jpg", { type: "image/jpeg" });

function renderizar() {
  const { container } = render(
    <form>
      <SeletorDeFoto rotulo="Imagem" name="arquivo" />
    </form>,
  );
  const inputArquivo = screen.getByLabelText("Imagem") as HTMLInputElement;
  const rotacao = () =>
    (container.querySelector('input[name="rotacao"]') as HTMLInputElement).value;
  const selecionar = () => fireEvent.change(inputArquivo, { target: { files: [foto()] } });
  return { inputArquivo, rotacao, selecionar };
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:previa");
  URL.revokeObjectURL = vi.fn();
});

describe("SeletorDeFoto", () => {
  it("sem foto não mostra prévia e manda rotação 0", () => {
    const { rotacao } = renderizar();
    expect(screen.queryByAltText("Prévia da foto selecionada")).toBeNull();
    expect(rotacao()).toBe("0");
  });

  it("mostra a prévia ao escolher a foto", () => {
    const { selecionar } = renderizar();
    selecionar();
    expect(screen.getByAltText("Prévia da foto selecionada").getAttribute("src")).toBe("blob:previa");
  });

  it("girar cicla 90 → 180 → 270 → 0 e reflete na prévia", () => {
    const { selecionar, rotacao } = renderizar();
    selecionar();
    const girar = screen.getByRole("button", { name: /girar/i });
    for (const esperado of ["90", "180", "270", "0"]) {
      fireEvent.click(girar);
      expect(rotacao()).toBe(esperado);
      expect(screen.getByAltText("Prévia da foto selecionada").style.transform).toBe(
        `rotate(${esperado}deg)`,
      );
    }
  });

  it("remover limpa a prévia e zera a rotação", () => {
    const { selecionar, rotacao } = renderizar();
    selecionar();
    fireEvent.click(screen.getByRole("button", { name: /girar/i }));
    fireEvent.click(screen.getByRole("button", { name: /remover foto/i }));
    expect(screen.queryByAltText("Prévia da foto selecionada")).toBeNull();
    expect(rotacao()).toBe("0");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:previa");
  });

  it("limpa a prévia e zera a rotação quando o form é resetado", () => {
    const { selecionar, rotacao, inputArquivo } = renderizar();
    selecionar();
    fireEvent.click(screen.getByRole("button", { name: /girar/i }));
    act(() => inputArquivo.form!.reset());
    expect(screen.queryByAltText("Prévia da foto selecionada")).toBeNull();
    expect(rotacao()).toBe("0");
  });

  it("trocar de foto zera a rotação", () => {
    const { selecionar, rotacao } = renderizar();
    selecionar();
    fireEvent.click(screen.getByRole("button", { name: /girar/i }));
    selecionar();
    expect(rotacao()).toBe("0");
  });
});
