import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockFindManyPost,
  mockFindUniquePost,
  mockFindFirstPost,
  mockFindManyFoto,
  mockFindFirstDesafio,
  mockGerarUrlAssinada,
  mockGerarUrlAssinadaPerfil,
  mockGerarUrlAssinadaCacheavel,
  mockAuth,
} = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockFindManyPost: vi.fn(),
  mockFindUniquePost: vi.fn(),
  mockFindFirstPost: vi.fn(),
  mockFindManyFoto: vi.fn(),
  mockFindFirstDesafio: vi.fn(),
  mockGerarUrlAssinada: vi.fn(),
  mockGerarUrlAssinadaPerfil: vi.fn(),
  mockGerarUrlAssinadaCacheavel: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    post: {
      findMany: mockFindManyPost,
      findUnique: mockFindUniquePost,
      findFirst: mockFindFirstPost,
    },
    fotoEvolucao: { findMany: mockFindManyFoto },
    desafio: { findFirst: mockFindFirstDesafio },
  },
}));
vi.mock("@/lib/storage/objetos", () => ({
  gerarUrlAssinada: mockGerarUrlAssinada,
  gerarUrlAssinadaCacheavel: mockGerarUrlAssinadaCacheavel,
}));
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`NEXT_REDIRECT:${destino}`);
  },
}));
vi.mock("@/lib/storage/perfil", () => ({
  gerarUrlAssinadaCacheavel: mockGerarUrlAssinadaPerfil,
}));

import {
  listarPosts,
  obterPost,
  obterPostDestaque,
  obterPostParaExibicao,
  listarFotosEvolucaoDoUsuario,
  obterTeaserDesafioAtivo,
} from "./queries";

function buildPost(id: string) {
  return {
    id,
    autorId: "autor-1",
    texto: "texto",
    imagemChave: null,
    fotoEvolucaoId: null,
    destaque: false,
    criadoEm: new Date(),
    atualizadoEm: new Date(),
    autor: { id: "autor-1", name: "Autor" },
    likes: [],
    comentarios: [],
    _count: { likes: 0 },
  };
}

beforeEach(() => {
  mockAuth.mockReset();
  mockFindManyPost.mockReset();
  mockFindUniquePost.mockReset();
  mockFindFirstPost.mockReset();
  mockFindManyFoto.mockReset();
  mockFindFirstDesafio.mockReset();
  mockGerarUrlAssinada.mockReset();
  mockGerarUrlAssinadaPerfil.mockReset();
  mockGerarUrlAssinadaCacheavel.mockReset();
});

describe("listarPosts", () => {
  it("exclui o post em destaque da lista cronológica", async () => {
    mockFindManyPost.mockResolvedValue([]);

    await listarPosts("usuario-1");

    const chamada = mockFindManyPost.mock.calls[0][0];
    expect(chamada.where).toEqual({ destaque: false });
  });

  it("busca sem cursor quando não informado", async () => {
    mockFindManyPost.mockResolvedValue([]);

    await listarPosts("usuario-1");

    const chamada = mockFindManyPost.mock.calls[0][0];
    expect(chamada.take).toBe(11);
    expect(chamada.cursor).toBeUndefined();
    expect(chamada.skip).toBeUndefined();
  });

  it("busca com cursor e skip quando informado", async () => {
    mockFindManyPost.mockResolvedValue([]);

    await listarPosts("usuario-1", "post-5");

    const chamada = mockFindManyPost.mock.calls[0][0];
    expect(chamada.cursor).toEqual({ id: "post-5" });
    expect(chamada.skip).toBe(1);
  });

  it("filtra likes pelo usuário logado", async () => {
    mockFindManyPost.mockResolvedValue([]);

    await listarPosts("usuario-1");

    const chamada = mockFindManyPost.mock.calls[0][0];
    expect(chamada.include.likes.where).toEqual({ usuarioId: "usuario-1" });
  });

  it("retorna proximoCursor null quando não há mais páginas", async () => {
    mockFindManyPost.mockResolvedValue([buildPost("post-1")]);

    const resultado = await listarPosts("usuario-1");

    expect(resultado.posts).toHaveLength(1);
    expect(resultado.proximoCursor).toBeNull();
  });

  it("retorna proximoCursor com o id do último post da página quando há mais que o tamanho da página", async () => {
    const posts = Array.from({ length: 11 }, (_, i) => buildPost(`post-${i}`));
    mockFindManyPost.mockResolvedValue(posts);

    const resultado = await listarPosts("usuario-1");

    expect(resultado.posts).toHaveLength(10);
    expect(resultado.proximoCursor).toBe("post-9");
  });

  it("marca curtidoPeloUsuario true e usa o _count quando há like do usuário", async () => {
    mockFindManyPost.mockResolvedValue([
      { ...buildPost("post-1"), likes: [{ id: "like-1" }], _count: { likes: 3 } },
    ]);

    const resultado = await listarPosts("usuario-1");

    expect(resultado.posts[0].curtidoPeloUsuario).toBe(true);
    expect(resultado.posts[0].totalCurtidas).toBe(3);
  });

  it("marca curtidoPeloUsuario false quando não há like do usuário", async () => {
    mockFindManyPost.mockResolvedValue([
      { ...buildPost("post-1"), likes: [], _count: { likes: 0 } },
    ]);

    const resultado = await listarPosts("usuario-1");

    expect(resultado.posts[0].curtidoPeloUsuario).toBe(false);
  });

  it("gera signed URL só quando o post tem imagemChave", async () => {
    mockFindManyPost.mockResolvedValue([
      { ...buildPost("post-1"), imagemChave: "posts/x.webp" },
      { ...buildPost("post-2"), imagemChave: null },
    ]);
    mockGerarUrlAssinadaCacheavel.mockResolvedValue("https://url-assinada.exemplo");

    const resultado = await listarPosts("usuario-1");

    expect(resultado.posts[0].urlImagem).toBe("https://url-assinada.exemplo");
    expect(resultado.posts[1].urlImagem).toBeNull();
    expect(mockGerarUrlAssinadaCacheavel).toHaveBeenCalledTimes(1);
  });

  it("post sem fotoEvolucaoId usa a URL cacheável; com fotoEvolucaoId usa a efêmera", async () => {
    mockFindManyPost.mockResolvedValue([
      { ...buildPost("post-1"), imagemChave: "posts/x.webp", fotoEvolucaoId: null },
      {
        ...buildPost("post-2"),
        imagemChave: "fotos-evolucao/y.webp",
        fotoEvolucaoId: "foto-1",
      },
    ]);
    mockGerarUrlAssinadaCacheavel.mockResolvedValue("https://cacheavel.exemplo");
    mockGerarUrlAssinada.mockResolvedValue("https://efemera.exemplo");

    const resultado = await listarPosts("usuario-1");

    expect(resultado.posts[0].urlImagem).toBe("https://cacheavel.exemplo");
    expect(resultado.posts[1].urlImagem).toBe("https://efemera.exemplo");
    expect(mockGerarUrlAssinadaCacheavel).toHaveBeenCalledWith("posts/x.webp");
    expect(mockGerarUrlAssinada).toHaveBeenCalledWith("fotos-evolucao/y.webp");
  });

  it("resolve a foto do autor do comentário: usa a foto própria quando o Perfil tem fotoChave", async () => {
    mockFindManyPost.mockResolvedValue([
      {
        ...buildPost("post-1"),
        comentarios: [
          {
            id: "comentario-1",
            autorId: "autor-2",
            texto: "oi",
            criadoEm: new Date(),
            autor: {
              id: "autor-2",
              name: "Autor 2",
              image: "https://google.exemplo/foto.jpg",
              perfil: { fotoChave: "perfis-cliente/autor-2/foto.webp" },
            },
          },
        ],
      },
    ]);
    mockGerarUrlAssinadaPerfil.mockResolvedValue("https://url-assinada-propria.exemplo");

    const resultado = await listarPosts("usuario-1");

    expect(mockGerarUrlAssinadaPerfil).toHaveBeenCalledWith(
      "perfis-cliente/autor-2/foto.webp",
    );
    expect(resultado.posts[0].comentarios[0].autor).toEqual({
      id: "autor-2",
      name: "Autor 2",
      fotoUrl: "https://url-assinada-propria.exemplo",
    });
  });

  it("resolve a foto do autor do comentário: cai pro image do Google quando não há foto própria", async () => {
    mockFindManyPost.mockResolvedValue([
      {
        ...buildPost("post-1"),
        comentarios: [
          {
            id: "comentario-1",
            autorId: "autor-2",
            texto: "oi",
            criadoEm: new Date(),
            autor: {
              id: "autor-2",
              name: "Autor 2",
              image: "https://google.exemplo/foto.jpg",
              perfil: null,
            },
          },
        ],
      },
    ]);

    const resultado = await listarPosts("usuario-1");

    expect(mockGerarUrlAssinadaPerfil).not.toHaveBeenCalled();
    expect(resultado.posts[0].comentarios[0].autor.fotoUrl).toBe(
      "https://google.exemplo/foto.jpg",
    );
  });

  it("resolve a foto do autor do comentário: null quando não há foto própria nem do Google", async () => {
    mockFindManyPost.mockResolvedValue([
      {
        ...buildPost("post-1"),
        comentarios: [
          {
            id: "comentario-1",
            autorId: "autor-2",
            texto: "oi",
            criadoEm: new Date(),
            autor: { id: "autor-2", name: "Autor 2", image: null, perfil: null },
          },
        ],
      },
    ]);

    const resultado = await listarPosts("usuario-1");

    expect(resultado.posts[0].comentarios[0].autor.fotoUrl).toBeNull();
  });
});

describe("obterPostDestaque", () => {
  it("busca o post com destaque true, filtrando likes pelo usuário logado", async () => {
    mockFindFirstPost.mockResolvedValue(null);

    await obterPostDestaque("usuario-1");

    const chamada = mockFindFirstPost.mock.calls[0][0];
    expect(chamada.where).toEqual({ destaque: true });
    expect(chamada.include.likes.where).toEqual({ usuarioId: "usuario-1" });
  });

  it("retorna null quando nenhum post está em destaque", async () => {
    mockFindFirstPost.mockResolvedValue(null);

    const resultado = await obterPostDestaque("usuario-1");

    expect(resultado).toBeNull();
  });

  it("retorna o post mapeado (com urlImagem e contagem de curtidas) quando existe destaque", async () => {
    mockFindFirstPost.mockResolvedValue({
      ...buildPost("post-destaque"),
      destaque: true,
      imagemChave: "posts/destaque.webp",
      likes: [{ id: "like-1" }],
      _count: { likes: 5 },
    });
    mockGerarUrlAssinadaCacheavel.mockResolvedValue("https://url-assinada.exemplo/destaque");

    const resultado = await obterPostDestaque("usuario-1");

    expect(resultado?.urlImagem).toBe("https://url-assinada.exemplo/destaque");
    expect(resultado?.curtidoPeloUsuario).toBe(true);
    expect(resultado?.totalCurtidas).toBe(5);
  });
});

describe("obterPostParaExibicao", () => {
  it("filtra as curtidas pela usuária da sessão, não por um id de quem chama", async () => {
    mockAuth.mockResolvedValue({ user: { id: "usuario-1", status: "ATIVO", papeis: ["CLIENTE"] } });
    mockFindUniquePost.mockResolvedValue({ ...buildPost("post-1"), likes: [{ id: "like-1" }] });

    const resultado = await obterPostParaExibicao("post-1");

    const chamada = mockFindUniquePost.mock.calls[0][0];
    expect(chamada.where).toEqual({ id: "post-1" });
    expect(chamada.include.likes.where).toEqual({ usuarioId: "usuario-1" });
    expect(resultado?.curtidoPeloUsuario).toBe(true);
  });

  it.each([
    ["sem sessão", null],
    ["conta SUSPENSO", { user: { id: "usuario-1", status: "SUSPENSO", papeis: ["CLIENTE"] } }],
  ])("%s: redireciona antes de consultar o banco", async (_quem, sessao) => {
    mockAuth.mockResolvedValue(sessao);

    await expect(obterPostParaExibicao("post-1")).rejects.toThrow("NEXT_REDIRECT:/");
    expect(mockFindUniquePost).not.toHaveBeenCalled();
  });
});

describe("obterPost", () => {
  it("busca o post pelo id", async () => {
    mockFindUniquePost.mockResolvedValue({ id: "post-1" });

    const resultado = await obterPost("post-1");

    expect(mockFindUniquePost).toHaveBeenCalledWith({ where: { id: "post-1" } });
    expect(resultado).toEqual({ id: "post-1" });
  });
});

describe("listarFotosEvolucaoDoUsuario", () => {
  it("busca só as fotos públicas do usuário, mais recentes primeiro, com signed URL cada uma", async () => {
    mockFindManyFoto.mockResolvedValue([{ id: "foto-1", chave: "chave-1" }]);
    mockGerarUrlAssinada.mockResolvedValue("https://url-assinada.exemplo");

    const resultado = await listarFotosEvolucaoDoUsuario("usuario-1");

    expect(mockFindManyFoto).toHaveBeenCalledWith({
      where: { clienteId: "usuario-1", publica: true },
      orderBy: { data: "desc" },
    });
    expect(resultado[0].urlAssinada).toBe("https://url-assinada.exemplo");
  });
});

describe("obterTeaserDesafioAtivo", () => {
  it("busca o desafio ativo só com id, titulo e dataFim", async () => {
    mockFindFirstDesafio.mockResolvedValue({
      id: "desafio-1",
      titulo: "Glow Up",
      dataFim: new Date(),
    });

    const resultado = await obterTeaserDesafioAtivo();

    expect(mockFindFirstDesafio).toHaveBeenCalledWith({
      where: { ativo: true },
      select: { id: true, titulo: true, dataFim: true },
    });
    expect(resultado?.titulo).toBe("Glow Up");
  });
});

describe("foto do autor do post", () => {
  it("seleciona a foto do autor do post no include", async () => {
    mockFindManyPost.mockResolvedValue([]);

    await listarPosts("usuario-1");

    expect(mockFindManyPost.mock.calls[0][0].include.autor).toEqual({
      select: { id: true, name: true, image: true, perfil: { select: { fotoChave: true } } },
    });
  });

  it("usa a foto do perfil assinada e, sem perfil, cai no image da conta", async () => {
    mockFindManyPost.mockResolvedValue([
      {
        ...buildPost("p1"),
        autor: { id: "autor-1", name: "Autor", image: null, perfil: { fotoChave: "perfil/a1.webp" } },
      },
      {
        ...buildPost("p2"),
        autor: { id: "autor-2", name: "Autor 2", image: "https://google/foto", perfil: null },
      },
    ]);
    mockGerarUrlAssinadaPerfil.mockResolvedValue("https://assinada/a1");

    const { posts } = await listarPosts("usuario-1");

    expect(mockGerarUrlAssinadaPerfil).toHaveBeenCalledWith("perfil/a1.webp");
    expect(posts.map((post) => post.autor)).toEqual([
      { id: "autor-1", name: "Autor", fotoUrl: "https://assinada/a1" },
      { id: "autor-2", name: "Autor 2", fotoUrl: "https://google/foto" },
    ]);
  });
});
