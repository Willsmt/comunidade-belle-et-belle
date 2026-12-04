"use server";

import { agendarNotificacao } from "@/lib/notificacoes/agendar";
import {
  notificar,
  notificarAgrupado,
  notificarClientesAtivas,
} from "@/lib/notificacoes/notificar";
import { lerRotacao } from "@/lib/storage/comprimir-imagem";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Papel } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requererAcessoPainel, requererSessao } from "@/lib/auth/requerer-acesso-painel";
import { temAlgumPapel } from "@/lib/auth/pode-acessar-painel";
import { uploadImagemPost } from "@/lib/storage/posts";
import { apagarObjetoEmMelhorEsforco } from "@/lib/storage/objetos";
import { garantirCotaPostsComImagem } from "@/lib/storage/cotas";
import { AppError, executarAction } from "@/lib/actions/executar-action";

const PAPEIS_MODERACAO: readonly Papel[] = ["GESTORA", "ADMIN"];

export async function criarPost(formData: FormData) {
  return executarAction(async () => {
    const session = await requererSessao();

    const texto = formData.get("texto");
    const arquivo = formData.get("arquivo");
    const fotoEvolucaoId = formData.get("fotoEvolucaoId");
    const destacarSolicitado = formData.get("destaque") === "on";
    // Validada antes de qualquer upload: valor manipulado falha sem gastar CPU/R2.
    const rotacao = lerRotacao(formData.get("rotacao"));

    const textoValido =
      typeof texto === "string" && texto.trim() !== "" ? texto.trim() : null;

    let imagemChave: string | null = null;
    let fotoEvolucaoIdValido: string | null = null;
    let uploadProprio = false;

    if (arquivo instanceof File && arquivo.size > 0) {
      await garantirCotaPostsComImagem(session.user.id);
      imagemChave = await uploadImagemPost(arquivo, session.user.id, rotacao);
      uploadProprio = true;
    } else if (typeof fotoEvolucaoId === "string" && fotoEvolucaoId !== "") {
      const foto = await prisma.fotoEvolucao.findUnique({
        where: { id: fotoEvolucaoId },
      });
      if (!foto || foto.clienteId !== session.user.id) {
        throw new AppError("Foto de evolução inválida");
      }
      if (!foto.publica) {
        throw new AppError(
          "Só fotos de evolução públicas podem ser anexadas a um post",
        );
      }
      imagemChave = foto.chave;
      fotoEvolucaoIdValido = foto.id;
    }

    try {
      if (!textoValido && !imagemChave) {
        throw new AppError("O post precisa de um texto ou uma imagem");
      }

      if (destacarSolicitado) {
        await requererAcessoPainel();

        await prisma.$transaction([
          prisma.post.updateMany({
            where: { destaque: true },
            data: { destaque: false },
          }),
          prisma.post.create({
            data: {
              autorId: session.user.id,
              texto: textoValido,
              imagemChave,
              fotoEvolucaoId: fotoEvolucaoIdValido,
              destaque: true,
            },
          }),
        ]);
      } else {
        await prisma.post.create({
          data: {
            autorId: session.user.id,
            texto: textoValido,
            imagemChave,
            fotoEvolucaoId: fotoEvolucaoIdValido,
          },
        });
      }
    } catch (erro) {
      // Só o upload próprio é compensado: a chave de uma foto de evolução
      // pertence à FotoEvolucao e nunca pode ser apagada aqui.
      if (uploadProprio && imagemChave) {
        await apagarObjetoEmMelhorEsforco(imagemChave, "criarPost: falha ao gravar no banco");
      }
      throw erro;
    }

    if (destacarSolicitado) {
      const autoraId = session.user.id;
      agendarNotificacao(() =>
        notificarClientesAtivas({ tipo: "POST_EM_DESTAQUE", link: "/feed", atorId: autoraId }),
      );
    }

    revalidatePath("/feed");
    redirect("/feed");
  });
}

export async function alternarDestaque(postId: string) {
  return executarAction(async () => {
    await requererAcessoPainel();

    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (!post) {
      throw new AppError("Post não encontrado");
    }

    if (post.destaque) {
      await prisma.post.update({
        where: { id: postId },
        data: { destaque: false },
      });
    } else {
      await prisma.$transaction([
        prisma.post.updateMany({
          where: { destaque: true },
          data: { destaque: false },
        }),
        prisma.post.update({
          where: { id: postId },
          data: { destaque: true },
        }),
      ]);
      const autoraId = post.autorId;
      agendarNotificacao(() =>
        notificarClientesAtivas({ tipo: "POST_EM_DESTAQUE", link: "/feed", atorId: autoraId }),
      );
    }

    revalidatePath("/feed");
  });
}

async function obterPostAutorizado(
  postId: string,
  session: Awaited<ReturnType<typeof requererSessao>>,
) {
  const post = await prisma.post.findUnique({ where: { id: postId } });

  if (!post) {
    throw new AppError("Post não encontrado");
  }

  const podeModerar = temAlgumPapel(session.user.papeis, [
    ...PAPEIS_MODERACAO,
  ]);

  if (post.autorId !== session.user.id && !podeModerar) {
    throw new AppError("Acesso negado");
  }

  return post;
}

export async function editarPost(formData: FormData) {
  return executarAction(async () => {
    const session = await requererSessao();

    const postId = formData.get("postId");
    if (typeof postId !== "string") {
      throw new AppError("Post inválido");
    }

    const post = await obterPostAutorizado(postId, session);

    if (post.autorId !== session.user.id) {
      throw new AppError("Só o autor pode editar o post");
    }

    const texto = formData.get("texto");
    const arquivo = formData.get("arquivo");
    const rotacao = lerRotacao(formData.get("rotacao"));

    const textoValido =
      typeof texto === "string" && texto.trim() !== "" ? texto.trim() : null;

    const novoArquivo =
      arquivo instanceof File && arquivo.size > 0 ? arquivo : null;

    if (!textoValido && !novoArquivo && !post.imagemChave) {
      throw new AppError("O post precisa de um texto ou uma imagem");
    }

    let imagemChave = post.imagemChave;
    let fotoEvolucaoId = post.fotoEvolucaoId;
    let novaChave: string | null = null;

    if (novoArquivo) {
      novaChave = await uploadImagemPost(novoArquivo, session.user.id, rotacao);
      imagemChave = novaChave;
      fotoEvolucaoId = null;
    }

    try {
      await prisma.post.update({
        where: { id: postId },
        data: { texto: textoValido, imagemChave, fotoEvolucaoId },
      });
    } catch (erro) {
      if (novaChave) {
        await apagarObjetoEmMelhorEsforco(novaChave, "editarPost: falha ao gravar no banco");
      }
      throw erro;
    }

    // Só depois do update: a chave antiga de uma foto de evolução pertence à
    // FotoEvolucao e não é apagada.
    if (novaChave && post.imagemChave && !post.fotoEvolucaoId) {
      await apagarObjetoEmMelhorEsforco(post.imagemChave, "editarPost: imagem substituída");
    }

    revalidatePath("/feed");
  });
}

export async function apagarPost(formData: FormData) {
  return executarAction(async () => {
    const session = await requererSessao();

    const postId = formData.get("postId");
    if (typeof postId !== "string") {
      throw new AppError("Post inválido");
    }

    const post = await obterPostAutorizado(postId, session);

    await prisma.post.delete({ where: { id: postId } });

    if (post.imagemChave && !post.fotoEvolucaoId) {
      await apagarObjetoEmMelhorEsforco(post.imagemChave, "apagarPost");
    }

    revalidatePath("/feed");
  });
}

export async function alternarCurtida(formData: FormData) {
  return executarAction(async () => {
    const session = await requererSessao();

    const postId = formData.get("postId");
    if (typeof postId !== "string") {
      throw new AppError("Post inválido");
    }

    const existente = await prisma.like.findUnique({
      where: { postId_usuarioId: { postId, usuarioId: session.user.id } },
    });

    if (existente) {
      await prisma.like.delete({ where: { id: existente.id } });
    } else {
      await prisma.like.create({
        data: { postId, usuarioId: session.user.id },
      });
      const postCurtidoId: string = postId;
      const atorId = session.user.id;
      agendarNotificacao(async () => {
        const post = await prisma.post.findUnique({
          where: { id: postCurtidoId },
          select: { autorId: true },
        });
        if (!post) return;
        await notificarAgrupado({
          destinatarioId: post.autorId,
          tipo: "CURTIDA_NO_POST",
          link: `/feed#post-${postCurtidoId}`,
          atorId,
          chaveAgrupamento: `curtida:${postCurtidoId}`,
        });
      });
    }

    // Sem revalidatePath: o botão reconcilia com este retorno, evitando
    // re-renderizar o feed inteiro (e re-assinar as URLs) a cada curtida.
    const total = await prisma.like.count({ where: { postId } });
    return { curtiu: !existente, total };
  });
}

export async function comentar(formData: FormData) {
  return executarAction(async () => {
    const session = await requererSessao();

    const postId = formData.get("postId");
    const texto = formData.get("texto");

    if (typeof postId !== "string") {
      throw new AppError("Post inválido");
    }
    if (typeof texto !== "string" || texto.trim() === "") {
      throw new AppError("Escreva um comentário");
    }

    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (!post) {
      throw new AppError("Post não encontrado");
    }

    await prisma.comentario.create({
      data: { postId, autorId: session.user.id, texto: texto.trim() },
    });

    const autoraDoPostId = post.autorId;
    const atorId = session.user.id;
    agendarNotificacao(() =>
      notificar({
        destinatarioId: autoraDoPostId,
        tipo: "COMENTARIO_NO_POST",
        link: `/feed#post-${post.id}`,
        atorId,
      }),
    );

    revalidatePath("/feed");
  });
}

export async function apagarComentario(formData: FormData) {
  return executarAction(async () => {
    const session = await requererSessao();

    const comentarioId = formData.get("comentarioId");
    if (typeof comentarioId !== "string") {
      throw new AppError("Comentário inválido");
    }

    const comentario = await prisma.comentario.findUnique({
      where: { id: comentarioId },
    });
    if (!comentario) {
      throw new AppError("Comentário não encontrado");
    }

    const podeModerar = temAlgumPapel(session.user.papeis, [
      ...PAPEIS_MODERACAO,
    ]);

    if (comentario.autorId !== session.user.id && !podeModerar) {
      throw new AppError("Acesso negado");
    }

    await prisma.comentario.delete({ where: { id: comentarioId } });

    revalidatePath("/feed");
  });
}
