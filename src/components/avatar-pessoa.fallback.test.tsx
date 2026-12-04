// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AvatarPessoa } from "./avatar-pessoa";

describe("AvatarPessoa — foto que não carrega", () => {
  it("troca pela inicial quando a imagem falha", () => {
    render(<AvatarPessoa nome="Ana Souza" fotoUrl="https://exemplo/quebrada.jpg" />);

    fireEvent.error(screen.getByAltText("Foto de perfil de Ana Souza"));

    expect(screen.queryByAltText("Foto de perfil de Ana Souza")).not.toBeInTheDocument();
    expect(screen.getByText("AS")).toBeInTheDocument();
  });

  it("tenta de novo quando a foto muda depois de uma falha", () => {
    const { rerender } = render(
      <AvatarPessoa nome="Ana Souza" fotoUrl="https://exemplo/quebrada.jpg" />,
    );
    fireEvent.error(screen.getByAltText("Foto de perfil de Ana Souza"));

    rerender(<AvatarPessoa nome="Ana Souza" fotoUrl="https://exemplo/nova.jpg" />);

    expect(screen.getByAltText("Foto de perfil de Ana Souza")).toHaveAttribute(
      "src",
      "https://exemplo/nova.jpg",
    );
  });
});
