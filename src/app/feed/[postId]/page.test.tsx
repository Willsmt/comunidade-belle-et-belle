// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, mockObterPost, mockNotFound, propsCartao } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockObterPost: vi.fn(),
  mockNotFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  propsCartao: [] as Array<{ post: { id: string }; usuarioId: string; podeModerar: boolean }>,
}));

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("next/navigation", () => ({
  notFound: mockNotFound,
  redirect: (destino: string) => {
    throw new Error(`NEXT_REDIRECT:${destino}`);
  },
}));
vi.mock("../queries", () => ({ obterPostParaExibicao: mockObterPost }));
vi.mock("../cartao-post", () => ({
  CartaoPost: (props: { post: { id: string }; usuarioId: string; podeModerar: boolean }) => {
    propsCartao.push(props);
    return <p>post:{props.post.id}</p>;
  },
}));

import PostPage from "./page";

const params = (postId: string) => Promise.resolve({ postId });

beforeEach(() => {
  mockAuth.mockReset();
  mockObterPost.mockReset();
  mockNotFound.mockClear();
  propsCartao.length = 0;
});

describe("PostPage", () => {
  it("mostra o post com o link de volta pro feed", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1", status: "ATIVO", papeis: ["CLIENTE"] } });
    mockObterPost.mockResolvedValue({ id: "p1" });

    render(await PostPage({ params: params("p1") }));

    expect(screen.getByText("post:p1")).toBeTruthy();
    expect(screen.getByRole("link", { name: /voltar ao feed/i }).getAttribute("href")).toBe("/feed");
    expect(mockObterPost).toHaveBeenCalledWith("p1");
    expect(propsCartao[0]).toMatchObject({ usuarioId: "cliente-1", podeModerar: false });
  });

  it("gestão pode moderar o post", async () => {
    mockAuth.mockResolvedValue({ user: { id: "patty", status: "ATIVO", papeis: ["GESTORA"] } });
    mockObterPost.mockResolvedValue({ id: "p1" });

    render(await PostPage({ params: params("p1") }));

    expect(propsCartao[0]).toMatchObject({ podeModerar: true });
  });

  it("post inexistente responde not found", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1", status: "ATIVO", papeis: ["CLIENTE"] } });
    mockObterPost.mockResolvedValue(null);

    await expect(PostPage({ params: params("nao-existe") })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it.each([
    ["sem sessão", null],
    ["conta SUSPENSO", { user: { id: "cliente-1", status: "SUSPENSO", papeis: ["CLIENTE"] } }],
  ])("%s: redireciona sem buscar o post", async (_quem, sessao) => {
    mockAuth.mockResolvedValue(sessao);

    await expect(PostPage({ params: params("p1") })).rejects.toThrow("NEXT_REDIRECT:/");
    expect(mockObterPost).not.toHaveBeenCalled();
  });
});
