// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import PerfilPublicoPage from "./page";
import { obterPerfilPublico } from "./queries";

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }));

vi.mock("./queries", () => ({
  obterPerfilPublico: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mockAuth }));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

type Perfil = NonNullable<Awaited<ReturnType<typeof obterPerfilPublico>>>;

function perfil(sobrescrever: Partial<Perfil> = {}): Perfil {
  return {
    nome: "Cliente 1",
    fotoUrl: null,
    bio: null,
    emblemasPublicos: true,
    conquistas: [],
    ultimaMedida: null,
    fotos: [],
    posts: [],
    ...sobrescrever,
  };
}

async function renderizar(clienteId: string, aba?: string) {
  render(
    await PerfilPublicoPage({
      params: Promise.resolve({ clienteId }),
      searchParams: Promise.resolve(aba ? { aba } : {}),
    }),
  );
}

const foto = { id: "foto-1", data: new Date(), urlAssinada: "https://exemplo/foto-1" };

describe("PerfilPublicoPage", () => {
  beforeEach(() => {
    mockAuth.mockReset();
    mockAuth.mockResolvedValue({ user: { id: "outra-pessoa-vendo" } });
  });

  it("chama notFound quando o perfil não existe", async () => {
    vi.mocked(obterPerfilPublico).mockResolvedValue(null);

    await expect(
      PerfilPublicoPage({ params: Promise.resolve({ clienteId: "nao-existe" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("funciona sem searchParams (cai na aba de posts)", async () => {
    vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

    render(await PerfilPublicoPage({ params: Promise.resolve({ clienteId: "cliente-1" }) }));

    expect(screen.getByRole("link", { name: "Posts" })).toHaveAttribute("aria-current", "page");
  });

  it("renderiza nome, bio, números e medida no cabeçalho", async () => {
    vi.mocked(obterPerfilPublico).mockResolvedValue(
      perfil({
        bio: "Oi, sou eu",
        ultimaMedida: { peso: { toString: () => "60" } } as never,
        fotos: [foto],
        posts: [
          { id: "p1", texto: "a", criadoEm: new Date(), fotoEvolucaoId: null, urlImagem: null },
        ],
      }),
    );

    await renderizar("cliente-1");

    expect(screen.getByRole("heading", { name: "Cliente 1" })).toBeInTheDocument();
    expect(screen.getByText("Oi, sou eu")).toBeInTheDocument();
    expect(screen.getByText(/Peso: 60 kg/)).toBeInTheDocument();
    const numeros = screen.getByRole("list", { name: "Números do perfil" });
    expect(numeros).toHaveTextContent("1 post");
    expect(numeros).toHaveTextContent("0 emblemas");
    expect(numeros).toHaveTextContent("1 foto de evolução");
  });

  describe("emblemas", () => {
    it("lista os emblemas públicos com ícone e descrição", async () => {
      vi.mocked(obterPerfilPublico).mockResolvedValue(
        perfil({
          conquistas: [
            { id: "c1", nome: "Campeã da Semana", icone: "Trophy", descricao: "Venceu a semana" },
          ],
        }),
      );

      await renderizar("cliente-1");

      expect(screen.getByRole("heading", { name: "Emblemas" })).toBeInTheDocument();
      expect(screen.getByText("Campeã da Semana")).toBeInTheDocument();
      expect(screen.getByLabelText("Trophy")).toBeInTheDocument();
      expect(screen.getByText("Venceu a semana")).toBeInTheDocument();
    });

    it("quem visita não vê a seção quando não há emblemas", async () => {
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

      await renderizar("cliente-1");

      expect(screen.queryByRole("heading", { name: "Emblemas" })).not.toBeInTheDocument();
      expect(screen.queryByText(/ainda não tem emblemas/)).not.toBeInTheDocument();
    });

    it("quem visita não vê nada sobre emblemas privados", async () => {
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil({ emblemasPublicos: false }));

      await renderizar("cliente-1");

      expect(screen.queryByText(/emblemas estão privados/)).not.toBeInTheDocument();
      expect(screen.getByRole("list", { name: "Números do perfil" })).not.toHaveTextContent(
        "emblema",
      );
    });

    it("a dona sem emblemas vê o convite pros desafios", async () => {
      mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

      await renderizar("cliente-1");

      expect(screen.getByText(/ainda não tem emblemas/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Participe de um desafio" })).toHaveAttribute(
        "href",
        "/cliente/desafios",
      );
    });

    it("a dona com emblemas privados vê o aviso", async () => {
      mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil({ emblemasPublicos: false }));

      await renderizar("cliente-1");

      expect(screen.getByText(/emblemas estão privados/)).toBeInTheDocument();
    });
  });

  describe("posts", () => {
    it("mostra a grade com links pra página de cada post", async () => {
      vi.mocked(obterPerfilPublico).mockResolvedValue(
        perfil({
          posts: [
            {
              id: "post-1",
              texto: "reflexão do dia",
              criadoEm: new Date(),
              fotoEvolucaoId: null,
              urlImagem: "https://exemplo/post-1",
            },
            { id: "post-2", texto: "só texto", criadoEm: new Date(), fotoEvolucaoId: null, urlImagem: null },
          ],
        }),
      );

      await renderizar("cliente-1");

      const grade = screen.getByRole("list", { name: "Posts" });
      expect(within(grade).getByRole("link", { name: "Ver post: reflexão do dia" })).toHaveAttribute(
        "href",
        "/feed/post-1",
      );
      expect(within(grade).getByAltText("Imagem do post")).toBeInTheDocument();
      expect(within(grade).getByText("só texto")).toBeInTheDocument();
      expect(within(grade).getByRole("link", { name: "Ver post: só texto" })).toHaveAttribute(
        "href",
        "/feed/post-2",
      );
    });

    it("renderiza a imagem do post sem otimizador só quando ele usa uma foto de evolução", async () => {
      const url = "https://bucket.conta.r2.cloudflarestorage.com/x.webp?X-Amz-Signature=abc";
      vi.mocked(obterPerfilPublico).mockResolvedValue(
        perfil({
          posts: [
            { id: "p1", texto: "a", criadoEm: new Date(), fotoEvolucaoId: "foto-1", urlImagem: url },
            { id: "p2", texto: "b", criadoEm: new Date(), fotoEvolucaoId: null, urlImagem: url },
          ],
        }),
      );

      await renderizar("cliente-1");

      const [sensivel, comum] = screen.getAllByAltText("Imagem do post");
      expect(sensivel).toHaveAttribute("src", url);
      expect(comum.getAttribute("src")).toContain("/_next/image");
    });

    it("sem posts: a dona vê o atalho pra criar o primeiro", async () => {
      mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

      await renderizar("cliente-1");

      expect(screen.getByText("Nenhum post ainda.")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Criar meu primeiro post" })).toHaveAttribute(
        "href",
        "/feed/novo",
      );
    });

    it("sem posts: quem visita só vê o aviso", async () => {
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

      await renderizar("cliente-1");

      expect(screen.getByText("Nenhum post ainda.")).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Criar meu primeiro post" })).not.toBeInTheDocument();
    });
  });

  describe("aba Evolução", () => {
    it("não aparece quando não há fotos públicas", async () => {
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

      await renderizar("cliente-1");

      expect(screen.queryByRole("link", { name: "Evolução" })).not.toBeInTheDocument();
    });

    it("aparece com fotos e, ao ser escolhida, mostra as fotos no lugar dos posts", async () => {
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil({ fotos: [foto] }));

      await renderizar("cliente-1", "evolucao");

      expect(screen.getByRole("link", { name: "Evolução" })).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("link", { name: "Evolução" })).toHaveAttribute(
        "href",
        "/perfil/cliente-1?aba=evolucao",
      );
      expect(screen.getByAltText("Foto de evolução")).toBeInTheDocument();
      expect(screen.queryByText("Nenhum post ainda.")).not.toBeInTheDocument();
    });

    it("pedida sem fotos públicas, cai na aba de posts", async () => {
      vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

      await renderizar("cliente-1", "evolucao");

      expect(screen.getByRole("link", { name: "Posts" })).toHaveAttribute("aria-current", "page");
      expect(screen.queryByAltText("Foto de evolução")).not.toBeInTheDocument();
    });
  });

  it("mostra o botão de editar perfil quando é a própria pessoa vendo o próprio perfil", async () => {
    mockAuth.mockResolvedValue({ user: { id: "cliente-1" } });
    vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

    await renderizar("cliente-1");

    expect(screen.getAllByRole("link", { name: /editar perfil/i })[0]).toHaveAttribute(
      "href",
      "/cliente/perfil",
    );
  });

  it("não mostra o botão de editar perfil quando é outra pessoa vendo", async () => {
    vi.mocked(obterPerfilPublico).mockResolvedValue(perfil());

    await renderizar("cliente-1");

    expect(screen.queryByRole("link", { name: /editar perfil/i })).not.toBeInTheDocument();
  });

  it("mostra a foto de perfil quando fotoUrl está presente", async () => {
    vi.mocked(obterPerfilPublico).mockResolvedValue(
      perfil({ fotoUrl: "https://exemplo/foto-perfil.jpg" }),
    );

    await renderizar("cliente-1");

    expect(screen.getByAltText("Foto de perfil de Cliente 1")).toHaveAttribute(
      "src",
      "https://exemplo/foto-perfil.jpg",
    );
  });

  it("mostra as iniciais do nome quando não há fotoUrl", async () => {
    vi.mocked(obterPerfilPublico).mockResolvedValue(perfil({ nome: "Cliente Um" }));

    await renderizar("cliente-1");

    expect(screen.queryByAltText("Foto de perfil de Cliente Um")).not.toBeInTheDocument();
    expect(screen.getByText("CU")).toBeInTheDocument();
  });
});
