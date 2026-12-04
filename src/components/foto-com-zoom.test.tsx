// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FotoComZoom } from "./foto-com-zoom";

const URL_ASSINADA = "https://bucket.conta.r2.cloudflarestorage.com/foto.webp?X-Amz-Signature=abc";

describe("FotoComZoom", () => {
  it("amplia a foto direto da URL assinada, sem passar pelo otimizador", async () => {
    render(
      <FotoComZoom src={URL_ASSINADA} alt="Foto de antes">
        <span>miniatura</span>
      </FotoComZoom>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Ampliar foto: Foto de antes" }));

    const ampliada = await screen.findByAltText("Foto de antes");
    expect(ampliada).toHaveAttribute("src", URL_ASSINADA);
    expect(ampliada.getAttribute("srcset")).toBeNull();
  });
});
