// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("./actions", () => ({
  apagarPost: vi.fn(),
  alternarCurtida: vi.fn(),
  comentar: vi.fn(),
  apagarComentario: vi.fn(),
  alternarDestaque: vi.fn(),
}));

// A imagem nunca carrega no jsdom: o avatar real cairia nas iniciais. Aqui o
// que importa é o cartão passar nome e foto do autor certos pro avatar.
vi.mock("@/components/avatar-pessoa", () => ({
  AvatarPessoa: ({ nome, fotoUrl }: { nome: string | null; fotoUrl: string | null }) => (
    <span data-testid="avatar" data-nome={nome ?? ""} data-foto={fotoUrl ?? ""} />
  ),
}));

import { CartaoPost } from "./cartao-post";

const URL_ORIGINAL = "https://bucket.conta.r2.cloudflarestorage.com/foto.webp?X-Amz-Signature=abc";

function buildPost(overrides: Record<string, unknown> = {}) {
  return {
    id: "post-1",
    autorId: "cliente-1",
    texto: null,
    imagemChave: "fotos-evolucao/cliente-1/x.webp",
    urlImagem: URL_ORIGINAL,
    fotoEvolucaoId: null,
    criadoEm: new Date("2026-02-01"),
    atualizadoEm: new Date("2026-02-01"),
    autor: { id: "cliente-1", name: "Cliente 1", fotoUrl: null },
    curtidoPeloUsuario: false,
    totalCurtidas: 0,
    comentarios: [],
    destaque: false,
    ...overrides,
  };
}

function renderizar(post: ReturnType<typeof buildPost>) {
  render(
    <CartaoPost
      post={post as never}
      usuarioId="outra-pessoa"
      podeModerar={false}
    />,
  );
  // O zoom (<img> do FotoComZoom) só existe com o diálogo aberto; a imagem
  // do cartão é a única <img> com este alt.
  return screen.getByAltText("Imagem do post");
}

describe("CartaoPost", () => {
  it("renderiza com ImagemSensivel (URL direta, sem otimizador) quando o post tem fotoEvolucaoId", () => {
    const imagem = renderizar(buildPost({ fotoEvolucaoId: "foto-1" }));

    expect(imagem).toHaveAttribute("src", URL_ORIGINAL);
  });

  it("mantém o next/image otimizado quando o post não tem fotoEvolucaoId", () => {
    const imagem = renderizar(buildPost({ fotoEvolucaoId: null }));

    expect(imagem.getAttribute("src")).toContain("/_next/image");
  });

  it("mostra o avatar do autor no cabeçalho, antes dos avatares dos comentários", () => {
    renderizar(
      buildPost({
        autor: { id: "cliente-1", name: "Cliente 1", fotoUrl: "https://cdn/autor.webp" },
        comentarios: [
          {
            id: "c1",
            texto: "oi",
            autorId: "cliente-2",
            autor: { id: "cliente-2", name: "Cliente 2", fotoUrl: null },
          },
        ],
      }),
    );

    const [doAutor, doComentario] = screen.getAllByTestId("avatar");
    expect(doAutor).toHaveAttribute("data-nome", "Cliente 1");
    expect(doAutor).toHaveAttribute("data-foto", "https://cdn/autor.webp");
    expect(doComentario).toHaveAttribute("data-nome", "Cliente 2");
  });
});
