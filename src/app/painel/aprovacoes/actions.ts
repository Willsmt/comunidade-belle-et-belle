"use server";

import { agendarNotificacao } from "@/lib/notificacoes/agendar";
import { notificar } from "@/lib/notificacoes/notificar";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { requererAcessoPainel } from "@/lib/auth/requerer-acesso-painel";
import { apagarObjetoEmMelhorEsforco } from "@/lib/storage/objetos";
import {
  verificarConquistasBonus,
  verificarConquistasRankingSemanal,
} from "@/lib/desafios/conquistas";
import { AppError, executarAction } from "@/lib/actions/executar-action";
import { MENSAGEM_APROVAR_DESAFIO_ENCERRADO } from "@/lib/desafios/desafio-encerrado";

// Aprovar/rejeitar só vale para quem está na fila: conta PENDENTE que já
// aceitou o termo (mesmo critério de listarPendentes). A condição vai no
// where da própria escrita, então não há janela entre checar e escrever.
const CONTA_NA_FILA = { status: "PENDENTE", consentimento: { isNot: null } } as const;

// Só escolhe a mensagem depois que a escrita condicional não achou a conta.
async function erroContaForaDaFila(db: Prisma.TransactionClient, userId: string) {
  const conta = await db.user.findUnique({
    where: { id: userId },
    select: { status: true, consentimento: { select: { id: true } } },
  });

  if (conta?.status === "PENDENTE" && !conta.consentimento) {
    return new AppError("Esta conta ainda não aceitou o termo de consentimento.");
  }
  return new AppError("Essa conta não está mais aguardando aprovação.");
}

export async function aprovarConta(userId: string) {
  return executarAction(async () => {
    const session = await requererAcessoPainel();

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: userId, ...CONTA_NA_FILA },
        data: {
          status: "ATIVO",
          aprovadoPor: session.user.id,
          aprovadoEm: new Date(),
        },
      });
      if (count !== 1) {
        throw await erroContaForaDaFila(tx, userId);
      }

      await tx.usuarioPapel.upsert({
        where: { userId_papel: { userId, papel: "CLIENTE" } },
        create: { userId, papel: "CLIENTE" },
        update: {},
      });
    });

    revalidatePath("/painel/aprovacoes");
  });
}

export async function rejeitarConta(userId: string) {
  return executarAction(async () => {
    await requererAcessoPainel();

    const { count } = await prisma.user.deleteMany({
      where: { id: userId, ...CONTA_NA_FILA },
    });
    if (count !== 1) {
      throw await erroContaForaDaFila(prisma, userId);
    }

    revalidatePath("/painel/aprovacoes");
  });
}

export async function aprovarMarcacaoItem(marcacaoId: string) {
  return executarAction(async () => {
    const session = await requererAcessoPainel();

    const marcacao = await prisma.marcacaoItem.findUniqueOrThrow({
      where: { id: marcacaoId },
      include: {
        item: { include: { categoria: { include: { desafio: { select: { ativo: true } } } } } },
      },
    });

    if (marcacao.validado) {
      throw new AppError("Essa marcação já foi aprovada");
    }
    if (!marcacao.item.categoria.desafio.ativo) {
      throw new AppError(MENSAGEM_APROVAR_DESAFIO_ENCERRADO);
    }

    // Desafio ativo e marcação pendente vão no where: encerrar no meio não
    // deixa passar uma aprovação depois do resultado congelado.
    const { count } = await prisma.marcacaoItem.updateMany({
      where: {
        id: marcacaoId,
        validado: false,
        item: { categoria: { desafio: { ativo: true } } },
      },
      data: {
        validado: true,
        validadoPor: session.user.id,
        validadoEm: new Date(),
        fotoChave: null,
      },
    });
    if (count !== 1) {
      const atual = await prisma.marcacaoItem.findUnique({
        where: { id: marcacaoId },
        select: { validado: true },
      });
      throw new AppError(
        atual?.validado ? "Essa marcação já foi aprovada" : MENSAGEM_APROVAR_DESAFIO_ENCERRADO,
      );
    }

    if (marcacao.fotoChave) {
      await apagarObjetoEmMelhorEsforco(
        marcacao.fotoChave,
        "aprovarMarcacaoItem",
      );
    }

    const desafioId = marcacao.item.categoria.desafioId;
    await verificarConquistasBonus(marcacao.clienteId, desafioId, marcacao.data);
    await verificarConquistasRankingSemanal(desafioId, marcacao.data);

    const clienteAprovadaId = marcacao.clienteId;
    agendarNotificacao(() =>
      notificar({ destinatarioId: clienteAprovadaId, tipo: "FOTO_DESAFIO_APROVADA", link: "/cliente/desafios" }),
    );

    revalidatePath("/painel/aprovacoes");
    revalidatePath("/cliente/desafios");
  });
}

export async function rejeitarMarcacaoItem(marcacaoId: string) {
  return executarAction(async () => {
    await requererAcessoPainel();

    const marcacao = await prisma.marcacaoItem.findUniqueOrThrow({
      where: { id: marcacaoId },
      include: {
        item: { select: { categoria: { select: { desafio: { select: { ativo: true } } } } } },
      },
    });

    await prisma.marcacaoItem.delete({ where: { id: marcacaoId } });

    if (marcacao.fotoChave) {
      await apagarObjetoEmMelhorEsforco(
        marcacao.fotoChave,
        "rejeitarMarcacaoItem",
      );
    }

    // Desafio encerrado: a comprovação é só descartada. O aviso de rejeição
    // convida a reenviar, o que não dá mais.
    if (marcacao.item.categoria.desafio.ativo) {
      const clienteRejeitadaId = marcacao.clienteId;
      agendarNotificacao(() =>
        notificar({ destinatarioId: clienteRejeitadaId, tipo: "FOTO_DESAFIO_REJEITADA", link: "/cliente/desafios" }),
      );
    }

    revalidatePath("/painel/aprovacoes");
    revalidatePath("/cliente/desafios");
  });
}
