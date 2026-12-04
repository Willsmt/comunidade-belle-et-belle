// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { redirect } from "next/navigation";
import DesafiosAnterioresPage from "./page";
import { contarDesafiosAnteriores, listarDesafiosAnteriores } from "../queries";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("../queries", () => ({
  DESAFIOS_POR_PAGINA: 10,
  listarDesafiosAnteriores: vi.fn(),
  contarDesafiosAnteriores: vi.fn(),
}));

const desafio = {
  id: "d1",
  titulo: "Corpo dos sonhos",
  dataInicio: new Date(2026, 8, 1),
  dataFim: new Date(2026, 8, 30),
  participantes: 1,
  minhaPosicao: null,
  podio: [{ clienteId: "c1", nome: "Juliana", fotoUrl: null, posicao: 1, pontos: 30, voce: false }],
};

function pagina(params: Record<string, string | string[]> = {}) {
  return DesafiosAnterioresPage({ searchParams: Promise.resolve(params) });
}

describe("DesafiosAnterioresPage", () => {
  beforeEach(() => {
    mockAuth.mockReset().mockResolvedValue({ user: { papeis: ["CLIENTE"] } });
    vi.mocked(listarDesafiosAnteriores).mockReset().mockResolvedValue([desafio]);
    vi.mocked(contarDesafiosAnteriores).mockReset().mockResolvedValue(1);
  });

  it("redireciona quem não pode ver desafios, sem buscar nada", async () => {
    mockAuth.mockResolvedValue({ user: { papeis: ["PARCERIA"] } });

    await expect(pagina()).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith("/");
    expect(contarDesafiosAnteriores).not.toHaveBeenCalled();
  });

  it("mostra estado vazio sem histórico", async () => {
    vi.mocked(contarDesafiosAnteriores).mockResolvedValue(0);

    render(await pagina());

    expect(screen.getByText(/nenhum desafio encerrado ainda/i)).toBeInTheDocument();
    expect(listarDesafiosAnteriores).not.toHaveBeenCalled();
  });

  it("lista os desafios sem paginação quando cabem numa página", async () => {
    render(await pagina());

    expect(screen.getByRole("link", { name: "Juliana" })).toHaveAttribute("href", "/perfil/c1");
    expect(screen.queryByRole("navigation", { name: /paginação/i })).not.toBeInTheDocument();
  });

  it("pagina com links para as páginas vizinhas", async () => {
    vi.mocked(contarDesafiosAnteriores).mockResolvedValue(25);

    render(await pagina({ pagina: "2" }));

    expect(listarDesafiosAnteriores).toHaveBeenCalledWith(undefined, { pagina: 2 });
    expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /mais recentes/i })).toHaveAttribute(
      "href",
      "/cliente/desafios/anteriores?pagina=1",
    );
    expect(screen.getByRole("link", { name: /mais antigos/i })).toHaveAttribute(
      "href",
      "/cliente/desafios/anteriores?pagina=3",
    );
  });

  it.each([["abc"], ["0"], ["-3"], ["1.5"], [["2", "3"]]])(
    "trata ?pagina=%j inválida como página 1",
    async (valor) => {
      vi.mocked(contarDesafiosAnteriores).mockResolvedValue(25);

      render(await pagina({ pagina: valor }));

      expect(listarDesafiosAnteriores).toHaveBeenCalledWith(undefined, { pagina: 1 });
    },
  );

  it("limita página além do fim à última página", async () => {
    vi.mocked(contarDesafiosAnteriores).mockResolvedValue(25);

    render(await pagina({ pagina: "999999" }));

    expect(listarDesafiosAnteriores).toHaveBeenCalledWith(undefined, { pagina: 3 });
  });
});
